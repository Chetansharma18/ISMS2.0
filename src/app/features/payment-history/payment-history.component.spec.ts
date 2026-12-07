import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PaymentHistoryComponent } from './payment-history.component';
import { HttpService, EndpointCallOptions } from '../../core/http/http.service';
import { EndpointDef } from '../../core/config/api.config';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { environment } from '../../../environments/environment';
import type { TableMethod } from '../../core/permissions/permitted-tables.model';

interface RecordedCall {
  method: string;
  url: string;
  params?: unknown;
  body?: unknown;
}

describe('PaymentHistoryComponent (backend transactions & permission-gated actions)', () => {
  let prevUseMockData: boolean;
  let calls: RecordedCall[];
  let allowedMethods: Record<string, TableMethod[]>;
  let page1Items: any[];

  beforeEach(() => {
    prevUseMockData = environment.useMockData ?? false;
    environment.useMockData = false;
    calls = [];
    allowedMethods = {
      PaymentTransactions: ['GET', 'POST'],
      PaymentRefunds: ['POST']
    };

    page1Items = [
      {
        prn: '26120305061809140618',
        reqTimestamp: '20261203050618672',
        amount: 250,
        currency: 'INR',
        purpose: 'EOI Processing Fee',
        userName: 'ABC Skill Foundation',
        udf1: 'APP-2026-001',
        status: 2,
        statusText: 'Success',
        rppTxnId: 'RPP998877',
        paymentAmount: 250,
        paymentMode: 'UPI',
        paymentModeBankBid: 'HDFC001122',
        createdAt: '2026-12-03T05:06:18Z',
        completedAt: '2026-12-03T05:07:10Z'
      },
      {
        prn: '26120305061809140619',
        reqTimestamp: '20261203050800100',
        amount: 50000,
        currency: 'INR',
        purpose: 'EOI EMD',
        userName: 'XYZ Training Pvt Ltd',
        udf1: 'APP-2026-002',
        status: 0,
        statusText: 'Initiated',
        paymentMode: null,
        createdAt: '2026-12-03T05:08:00Z'
      }
    ];
  });

  afterEach(() => {
    environment.useMockData = prevUseMockData;
    TestBed.resetTestingModule();
  });

  function setup(overrides?: { myItems?: any[]; totalPages?: number }) {
    const mockHttp = {
      call: (endpoint: EndpointDef, opts: EndpointCallOptions = {}) => {
        const url = typeof endpoint.url === 'function' ? endpoint.url(opts.id ?? '') : endpoint.url;
        calls.push({ method: endpoint.method, url, params: opts.params, body: opts.body });

        if (url === '/payments/transactions') {
          const page = Number((opts.params as Record<string, unknown>)?.['page'] ?? 1);
          const totalPages = overrides?.totalPages ?? 1;
          if (page === 1) {
            return of({ items: page1Items, page: 1, pageSize: 100, totalCount: page1Items.length, totalPages });
          }
          return of({
            items: [
              {
                prn: '26120305061809140699',
                amount: 1500,
                purpose: 'EOI Processing Fee',
                userName: 'Page 2 Org',
                statusText: 'Failed',
                createdAt: '2026-12-03T06:00:00Z'
              }
            ],
            page,
            pageSize: 100,
            totalCount: 3,
            totalPages
          });
        }
        if (url === '/payments/my') {
          const items = overrides?.myItems ?? [
            {
              prn: 'MY-PRN-001',
              module: 'EOI',
              purposeCode: 'EOI_PROC',
              purpose: 'EOI Processing Fee',
              reference: 'APP-MY-1',
              amount: 2000,
              paidAmount: 2000,
              statusText: 'Success',
              paymentMode: 'Net Banking',
              createdAt: '2026-12-03T07:00:00Z'
            }
          ];
          return of({ items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 });
        }
        if (url.startsWith('/payments/verify/')) {
          return of({ PRN: opts.id, STATUS: 'SUCCESS' });
        }
        if (url === '/payments/transactions/26120305061809140619') {
          return of({
            ...page1Items[1],
            status: 2,
            statusText: 'Success',
            paymentMode: 'Net Banking',
            rppTxnId: 'RPP-VERIFIED-1',
            lastVerifiedAt: '2026-12-03T08:00:00Z'
          });
        }
        if (url === '/payments/refunds') {
          return of({ prn: (opts.body as Record<string, unknown>)?.['prn'], subOrderId: 'SUB-1', statusText: 'Pending' });
        }
        if (url === '/payments/transactions/26120305061809140618') {
          return of({
            ...page1Items[0],
            statusText: 'Refunded',
            refunds: [{ subOrderId: 'SUB-1', refundAmount: 250, statusText: 'RefundAccepted' }]
          });
        }
        return throwError(() => new Error(`Unexpected call: ${endpoint.method} ${url}`));
      }
    };

    const mockAccess = {
      loaded: () => true,
      can: (table: string, method: TableMethod = 'GET') =>
        (allowedMethods[table] ?? []).includes(method)
    };

    TestBed.configureTestingModule({
      imports: [PaymentHistoryComponent],
      providers: [
        { provide: HttpService, useValue: mockHttp },
        { provide: TableAccessService, useValue: mockAccess },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map() } } },
        NotificationService
      ]
    });

    const fixture = TestBed.createComponent(PaymentHistoryComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('loads and maps backend /payments/transactions rows across pages', () => {
    const fixture = setup({ totalPages: 2 });
    const comp = fixture.componentInstance;

    const listCalls = calls.filter(c => c.url === '/payments/transactions');
    expect(listCalls).toHaveLength(2);
    expect(comp.filteredTransactions().map(t => t.paymentRef)).toEqual([
      '26120305061809140618',
      '26120305061809140619',
      '26120305061809140699'
    ]);
    expect(comp.filteredTransactions()[0]).toMatchObject({
      rppTxnId: 'RPP998877',
      description: 'EOI Processing Fee',
      payerName: 'ABC Skill Foundation',
      paymentMode: 'UPI',
      status: 'Success'
    });
    expect(comp.filteredTransactions()[1].paymentMode).toBe('-');
    expect(comp.filteredTransactions()[1].status).toBe('Initiated');
  });

  it('uses /payments/my and hides admin action buttons when PaymentTransactions/PaymentRefunds permissions are absent', () => {
    allowedMethods = {};
    const fixture = setup();
    const comp = fixture.componentInstance;

    expect(calls.some(c => c.url === '/payments/my')).toBe(true);
    expect(calls.some(c => c.url === '/payments/transactions')).toBe(false);
    expect(comp.filteredTransactions().map(t => t.paymentRef)).toEqual(['MY-PRN-001']);

    expect(comp.canVerify()).toBe(false);
    expect(comp.canGenerateReport()).toBe(false);
    expect(comp.canRefund()).toBe(false);

    const pageText: string = fixture.nativeElement.textContent ?? '';
    const tableBodyText: string = fixture.nativeElement.querySelector('tbody')?.textContent ?? '';
    expect(pageText).not.toContain('Gateway Report');
    expect(tableBodyText).not.toContain('Refund');
    expect(tableBodyText).toContain('Receipt');
    expect(fixture.nativeElement.querySelector('button[title="Verify payment status with RPP gateway"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('button[title="Initiate refund for this transaction"]')).toBeNull();
  });

  it('shows permission-gated buttons according to PaymentTransactions and PaymentRefunds permissions', () => {
    allowedMethods = {
      PaymentTransactions: ['GET'],
      PaymentRefunds: []
    };
    const fixture = setup();
    const comp = fixture.componentInstance;

    expect(comp.canVerify()).toBe(true);
    expect(comp.canGenerateReport()).toBe(false);
    expect(comp.canRefund()).toBe(false);

    const pageText: string = fixture.nativeElement.textContent ?? '';
    const tableBodyText: string = fixture.nativeElement.querySelector('tbody')?.textContent ?? '';
    expect(pageText).not.toContain('Gateway Report');
    expect(tableBodyText).not.toContain('Refund');
    expect(fixture.nativeElement.querySelector('button[title="Verify payment status with RPP gateway"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('button[title="Initiate refund for this transaction"]')).toBeNull();
  });

  it('verifies a transaction via /payments/verify/{prn} and updates the table row in place', () => {
    const fixture = setup();
    const comp = fixture.componentInstance;
    const initiated = comp.filteredTransactions().find(t => t.paymentRef === '26120305061809140619')!;

    comp.onVerify(initiated);

    expect(calls.some(c => c.method === 'GET' && c.url === '/payments/verify/26120305061809140619')).toBe(true);
    const updated = comp.filteredTransactions().find(t => t.paymentRef === '26120305061809140619')!;
    expect(updated.status).toBe('Success');
    expect(updated.paymentMode).toBe('Net Banking');
    expect(updated.rppTxnId).toBe('RPP-VERIFIED-1');
  });

  it('filters transactions by status pill and search query', () => {
    const fixture = setup();
    const comp = fixture.componentInstance;

    comp.statusFilter.set('Initiated');
    expect(comp.filteredTransactions().map(t => t.paymentRef)).toEqual(['26120305061809140619']);

    comp.statusFilter.set('ALL');
    comp.searchQuery.set('RPP998877');
    expect(comp.filteredTransactions().map(t => t.paymentRef)).toEqual(['26120305061809140618']);
  });
});
