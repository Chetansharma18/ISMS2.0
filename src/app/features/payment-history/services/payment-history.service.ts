<<<<<<< Updated upstream
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { toPaginated, unwrapData } from '../../../core/http/response-adapter';
import { INITIAL_PAYMENT_TRANSACTIONS } from '../../../core/mock/data/payments.mock';
import { isMockEnabled } from '../../../core/mock/mock.config';
import {
  PaymentRefundSummaryItem,
  PaymentTransaction,
  PaymentTransactionStatus,
  RppReportResponse
} from '../../../core/models/payment-transaction.model';
import { TableAccessService } from '../../../core/permissions/table-access.service';
import { formatInr } from '../../../shared';

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

const STATUS_BY_CODE: Record<number, PaymentTransactionStatus> = {
  0: 'Initiated',
  1: 'Pending',
  2: 'Success',
  3: 'Failed',
  4: 'Cancelled',
  5: 'Refunded',
  6: 'PartiallyRefunded',
  7: 'NotAvailable'
};

type Raw = Record<string, unknown>;

function text(val: unknown): string {
  return typeof val === 'string' ? val.trim() : val == null ? '' : String(val).trim();
}

function normalizeStatus(raw: Raw): PaymentTransactionStatus {
  const statusText = text(raw['statusText']);
  const candidate = statusText || raw['status'];
  if (typeof candidate === 'number' && candidate in STATUS_BY_CODE) {
    return STATUS_BY_CODE[candidate];
  }
  const str = text(candidate);
  const asNum = Number(str);
  if (str !== '' && Number.isInteger(asNum) && asNum in STATUS_BY_CODE) {
    return STATUS_BY_CODE[asNum];
  }
  switch (str.toLowerCase()) {
    case 'initiated': return 'Initiated';
    case 'pending': return 'Pending';
    case 'success': return 'Success';
    case 'completed': return 'Completed';
    case 'failed': return 'Failed';
    case 'cancelled': return 'Cancelled';
    case 'refunded': return 'Refunded';
    case 'partiallyrefunded':
    case 'partially refunded': return 'PartiallyRefunded';
    case 'notavailable':
    case 'not available': return 'NotAvailable';
    default: return 'Pending';
  }
}

function inferCategory(purpose: string, purposeCode: string): PaymentTransaction['category'] {
  const combined = `${purpose} ${purposeCode}`.toLowerCase();
  if (combined.includes('emd')) return 'EMD Guarantee';
  if (combined.includes('psd') || combined.includes('security')) return 'PSD Security';
  if (combined.includes('proc') || combined.includes('processing') || combined.includes('tender')) return 'Processing Fee';
  if (combined.includes('portal')) return 'Portal Fee';
  return 'Other';
}

function parseTimestamp(iso: unknown, rppCompact?: unknown): { formatted: string; ms: number } {
  const isoStr = text(iso);
  if (isoStr) {
    const d = new Date(isoStr);
    if (!isNaN(d.getTime())) {
      return {
        formatted: formatDisplayDate(d),
        ms: d.getTime()
      };
    }
  }
  const compact = text(rppCompact);
  if (/^\d{14}/.test(compact)) {
    const y = Number(compact.slice(0, 4));
    const m = Number(compact.slice(4, 6)) - 1;
    const day = Number(compact.slice(6, 8));
    const hh = Number(compact.slice(8, 10));
    const mm = Number(compact.slice(10, 12));
    const ss = Number(compact.slice(12, 14));
    const d = new Date(y, m, day, hh, mm, ss);
    if (!isNaN(d.getTime())) {
      return {
        formatted: formatDisplayDate(d),
        ms: d.getTime()
      };
    }
  }
  return { formatted: isoStr || compact || '-', ms: 0 };
}

function formatDisplayDate(d: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(d);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toRefundList(raw: Raw): PaymentRefundSummaryItem[] {
  const list = Array.isArray(raw['refunds'])
    ? (raw['refunds'] as Raw[])
    : raw['refund'] && typeof raw['refund'] === 'object'
      ? [raw['refund'] as Raw]
      : [];

  return list.map(r => ({
    id: typeof r['id'] === 'number' ? (r['id'] as number) : undefined,
    prn: text(r['prn']) || undefined,
    subOrderId: text(r['subOrderId']) || '-',
    rppRefundId: text(r['rppRefundId']) || undefined,
    refundAmount: Number(r['refundAmount'] ?? r['amount'] ?? 0) || 0,
    remainingAmount: typeof r['remainingAmount'] === 'number' ? (r['remainingAmount'] as number) : null,
    statusText: text(r['statusText']) || text(r['refundStatus']) || text(r['status']) || '-',
    refundStatus: text(r['refundStatus']) || undefined,
    refundAcknowledgementNumber: text(r['refundAcknowledgementNumber']) || undefined,
    remarks: text(r['remarks']) || undefined,
    statusMessage: text(r['statusMessage']) || undefined,
    createdAt: text(r['createdAt']) ? parseTimestamp(r['createdAt']).formatted : undefined
  }));
}

export function toPaymentTransaction(input: unknown): PaymentTransaction {
  const raw = (input && typeof input === 'object' ? input : {}) as Raw;
  if (typeof raw['paymentRef'] === 'string' && typeof raw['amountFormatted'] === 'string') {
    return raw as unknown as PaymentTransaction;
  }

  const prn = text(raw['prn']) || text(raw['id']) || '-';
  const purpose = text(raw['purpose']) || text(raw['description']) || 'Fee Payment';
  const purposeCode = text(raw['purposeCode']) || text(raw['udf2']);
  const rawAmt = raw['paymentAmount'] ?? raw['paidAmount'] ?? raw['amount'] ?? 0;
  const amount = Number(rawAmt) || 0;
  const parsedDate = parseTimestamp(raw['completedAt'] ?? raw['createdAt'], raw['reqTimestamp']);

  return {
    id: prn,
    paymentRef: prn,
    rppTxnId: text(raw['rppTxnId']) || undefined,
    description: purpose,
    category: inferCategory(purpose, purposeCode),
    amount,
    amountFormatted: formatInr(amount, { fractionDigits: 2 }),
    paymentMode: text(raw['paymentMode']) || '-',
    date: parsedDate.formatted,
    sortTimestamp: parsedDate.ms,
    status: normalizeStatus(raw),
    receiptName: `Receipt_${prn}.html`,
    appRef: text(raw['udf1']) || text(raw['reference']) || undefined,
    referenceDetail: text(raw['udf3']) || text(raw['referenceDetail']) || undefined,
    purposeCode: purposeCode || undefined,
    payerName: text(raw['userName']) || undefined,
    payerMobile: text(raw['userMobile']) || undefined,
    payerEmail: text(raw['userEmail']) || undefined,
    bankReference: text(raw['paymentModeBankBid']) || text(raw['paymentModeBid']) || text(raw['bankReference']) || undefined,
    responseCode: text(raw['responseCode']) || undefined,
    responseMessage: text(raw['responseMessage']) || text(raw['message']) || undefined,
    officeCode: text(raw['officeCode']) || undefined,
    revenueHead: text(raw['revenueHead']) || undefined,
    createdAt: text(raw['createdAt']) ? parseTimestamp(raw['createdAt'], raw['reqTimestamp']).formatted : undefined,
    completedAt: text(raw['completedAt']) ? parseTimestamp(raw['completedAt']).formatted : undefined,
    lastVerifiedAt: text(raw['lastVerifiedAt']) ? parseTimestamp(raw['lastVerifiedAt']).formatted : undefined,
    refunds: toRefundList(raw)
  };
}
=======
import { Injectable, inject, computed, signal } from '@angular/core';
import { PaymentTransaction } from '../../../core/models/payment-transaction.model';
import { DataEngineService } from '../../../core/services/data-engine.service';
import { DocumentViewerService } from '../../../core/services/document-viewer.service';
import { toPaymentTransaction } from './payment-transaction.util';

/** Largest page the backend returns (PaymentsController.MaxTransactionPageSize). */
const PAGE_SIZE = 100;
>>>>>>> Stashed changes

@Injectable({
  providedIn: 'root'
})
export class PaymentHistoryService {
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);

<<<<<<< Updated upstream
  private readonly itemsSignal = signal<PaymentTransaction[]>(
    isMockEnabled('PAYMENTS') ? [...INITIAL_PAYMENT_TRANSACTIONS] : []
  );
  readonly transactions = this.itemsSignal.asReadonly();
  readonly loading = signal(false);
=======
  /** Resource `PAYMENTS` (GET /api/payments/transactions): read-only, payments are recorded by the gateway flow. */
  private readonly repo = inject(DataEngineService).for<PaymentTransaction>('PAYMENTS', {
    normalizer: item => toPaymentTransaction(item)
  });

  private readonly items = signal<PaymentTransaction[]>([]);
  readonly transactions = this.items.asReadonly();
  readonly loading = signal(false);
  /** The last load failed: the screen says so instead of "no records". */
>>>>>>> Stashed changes
  readonly loadFailed = signal(false);

  readonly totalAmount = computed(() =>
    this.transactions().reduce((sum, item) => sum + item.amount, 0)
  );

  readonly totalCount = computed(() => this.transactions().length);

  constructor() {
<<<<<<< Updated upstream
    if (!isMockEnabled('PAYMENTS')) {
      this.reload();
    }
  }

  /** Reloads transactions from the backend (admin transactions list when permitted, else user's own payments). */
  reload(): void {
    if (isMockEnabled('PAYMENTS')) {
      this.itemsSignal.set([...INITIAL_PAYMENT_TRANSACTIONS]);
      return;
    }

    const useAdminList = this.tableAccess.can('PaymentTransactions', 'GET');
    const listEndpoint = useAdminList ? API_ENDPOINTS.PAYMENTS.LIST : API_ENDPOINTS.PAYMENTS.MY_LIST;

    this.loading.set(true);
    this.loadFailed.set(false);

    this.http
      .call<unknown>(listEndpoint, { params: { page: 1, pageSize: PAGE_SIZE } })
      .pipe(
        switchMap(res => {
          const first = toPaginated(res, toPaymentTransaction);
          const extraPages = Math.min(first.totalPages, MAX_PAGES);
          if (extraPages <= 1) {
            return of(first.items);
          }
          const calls: Observable<PaymentTransaction[]>[] = [];
          for (let page = 2; page <= extraPages; page++) {
            calls.push(
              this.http
                .call<unknown>(listEndpoint, { params: { page, pageSize: PAGE_SIZE } })
                .pipe(map(r => toPaginated(r, toPaymentTransaction).items))
            );
          }
          return forkJoin(calls).pipe(map(rest => [...first.items, ...rest.flat()]));
        })
      )
      .subscribe({
        next: rows => {
          this.itemsSignal.set(rows);
          this.loading.set(false);
        },
        error: () => {
          this.loadFailed.set(true);
          this.loading.set(false);
        }
      });
  }

  /** Fetches the latest transaction details (including refunds) and updates the local list. */
  getTransactionDetail(prn: string): Observable<PaymentTransaction> {
    if (isMockEnabled('PAYMENTS')) {
      const found = this.itemsSignal().find(t => t.paymentRef === prn || t.id === prn);
      return of(found ?? toPaymentTransaction({ prn }));
    }
    const endpoint = this.tableAccess.can('PaymentTransactions', 'GET')
      ? API_ENDPOINTS.PAYMENTS.GET
      : API_ENDPOINTS.PAYMENTS.MY_GET;

    return this.http.call<unknown>(endpoint, { id: prn }).pipe(
      map(res => toPaymentTransaction(unwrapData(res))),
      tap(updated => this.upsertRow(updated))
    );
  }

  /** Calls RPP gateway verification (`GET /api/payments/verify/{prn}`) and refreshes the stored row. */
  verifyTransaction(prn: string): Observable<PaymentTransaction> {
    if (isMockEnabled('PAYMENTS')) {
      return this.getTransactionDetail(prn);
    }
    return this.http.call<unknown>(API_ENDPOINTS.PAYMENTS.VERIFY, { id: prn }).pipe(
      switchMap(() => this.getTransactionDetail(prn))
    );
  }

  /** Fetches RPP gateway reconciliation report (`POST /api/payments/reports`). */
  fetchGatewayReport(fromDate: string, toDate: string, allDetails = true): Observable<RppReportResponse> {
    return this.http.call<RppReportResponse>(API_ENDPOINTS.PAYMENTS.REPORTS, {
      body: { fromDate, toDate, allDetails }
    });
  }

  /** Initiates a full refund for a successful payment (`POST /api/payments/refunds`) and refreshes the row. */
  initiateRefund(prn: string, remarks: string): Observable<PaymentTransaction> {
    return this.http
      .call<unknown>(API_ENDPOINTS.PAYMENTS.REFUND, { body: { prn, remarks } })
      .pipe(switchMap(() => this.getTransactionDetail(prn)));
  }

  /** Adds a newly executed transaction in mock mode (or prepends locally). */
  recordTransaction(tx: Omit<PaymentTransaction, 'id'>): void {
    const newTx: PaymentTransaction = {
      ...tx,
      id: `pay-${Date.now()}`
    };
    this.itemsSignal.update(items => [newTx, ...items]);
=======
    this.reload();
  }

  /** Loads the newest transactions from the API. */
  reload(): void {
    this.loading.set(true);
    this.repo.getAll({ page: 1, pageSize: PAGE_SIZE }).subscribe({
      next: list => {
        this.items.set(list);
        this.loadFailed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      }
    });
>>>>>>> Stashed changes
  }

  /** Generates and downloads a printable HTML payment receipt. */
  viewReceipt(tx: PaymentTransaction): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const html = this.buildReceiptHtml(tx);
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tx.receiptName || `Receipt_${tx.paymentRef}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  private upsertRow(updated: PaymentTransaction): void {
    this.itemsSignal.update(list => {
      const idx = list.findIndex(t => t.paymentRef === updated.paymentRef || t.id === updated.id);
      if (idx === -1) return [updated, ...list];
      return list.map((t, i) => (i === idx ? updated : t));
    });
  }

  private buildReceiptHtml(tx: PaymentTransaction): string {
    const ref = escapeHtml(tx.paymentRef);
    const desc = escapeHtml(tx.description);
    const payer = escapeHtml(tx.payerName || '-');
    const mode = escapeHtml(tx.paymentMode || '-');
    const status = escapeHtml(tx.status);
    const amount = escapeHtml(tx.amountFormatted);
    const date = escapeHtml(tx.date);
    const rppTxn = escapeHtml(tx.rppTxnId || '-');
    const bankRef = escapeHtml(tx.bankReference || '-');
    const appRef = escapeHtml(tx.appRef || '-');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Payment Receipt - ${ref}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 0; padding: 24px; color: #1e293b; background: #fff; font-size: 12px; }
    @media print { body { padding: 0; } .no-print { display: none !important; } }
    .header { border-bottom: 2px solid #7C0E44; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; }
    .gov { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.8px; }
    .title { font-size: 18px; font-weight: 800; color: #7C0E44; margin: 4px 0 0; }
    .badge { padding: 4px 10px; border-radius: 4px; font-weight: 700; background: #F8EDF1; color: #7C0E44; border: 1px solid #EADCE2; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
    th, .label { background: #f8fafc; font-weight: 700; width: 22%; color: #334155; }
    .btn-bar { margin-bottom: 14px; display: flex; justify-content: flex-end; }
    .btn { padding: 8px 14px; background: #7C0E44; color: #fff; border: none; border-radius: 6px; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <div class="no-print btn-bar"><button class="btn" onclick="window.print()">Print / Save as PDF</button></div>
  <div class="header">
    <div>
      <div class="gov">Government of Rajasthan &bull; RSLDC ISMS 2.0</div>
      <div class="title">Payment Receipt</div>
    </div>
    <div class="badge">PRN: ${ref}</div>
  </div>
  <table>
    <tr><td class="label">Payment Reference (PRN)</td><td>${ref}</td><td class="label">RPP Transaction ID</td><td>${rppTxn}</td></tr>
    <tr><td class="label">Payer Name</td><td>${payer}</td><td class="label">Application Ref</td><td>${appRef}</td></tr>
    <tr><td class="label">Payment Mode</td><td>${mode}</td><td class="label">Bank Reference</td><td>${bankRef}</td></tr>
    <tr><td class="label">Date &amp; Time</td><td>${date}</td><td class="label">Status</td><td><strong>${status}</strong></td></tr>
  </table>
  <table>
    <thead><tr><th>Description / Purpose</th><th style="text-align:right;width:25%">Amount</th></tr></thead>
    <tbody><tr><td>${desc}</td><td style="text-align:right;font-weight:700">${amount}</td></tr></tbody>
  </table>
  <p style="font-size:10px;color:#64748b;text-align:center;margin-top:20px;">This is a computer-generated receipt from ISMS 2.0.</p>
</body>
</html>`;
  }
}
