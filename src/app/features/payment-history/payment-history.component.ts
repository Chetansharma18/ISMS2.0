import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BadgeVariant,
  ButtonComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  ModalComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import { PaymentHistoryService } from './services/payment-history.service';
import {
  PaymentTransaction,
  PaymentTransactionStatus,
  RppReportTransactionItem
} from '../../core/models/payment-transaction.model';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';

const PAID_STATUSES = new Set<PaymentTransactionStatus>([
  'Success',
  'Completed',
  'Refunded',
  'PartiallyRefunded'
]);

const STATUS_FILTER_OPTIONS: readonly { key: 'ALL' | PaymentTransactionStatus; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'Success', label: 'Success' },
  { key: 'Pending', label: 'Pending' },
  { key: 'Initiated', label: 'Initiated' },
  { key: 'Failed', label: 'Failed' },
  { key: 'Cancelled', label: 'Cancelled' },
  { key: 'Refunded', label: 'Refunded' }
];

@Component({
  selector: 'app-payment-history',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    ListPageComponent,
    ButtonComponent,
    IconComponent,
    InputDirective,
    ModalComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  host: { class: 'block' },
  template: `
    <app-list-page
      title="Payment History"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Payment History' }]"
      [searchable]="true"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search PRN, RPP Txn ID, Payer, Purpose, Mode..."
      [columns]="columns"
      [data]="filteredTransactions()"
      [loading]="paymentService.loading()"
      [pagination]="true"
      [pageSize]="pageSize"
      itemUnit="transactions"
      [emptyMessage]="searchQuery().trim() || statusFilter() !== 'ALL' ? 'No payment records match your filters.' : 'No payment records found.'"
      [customTemplates]="{
        paymentRef: paymentRefTemplate,
        description: descriptionTemplate,
        date: dateTemplate,
        paymentMode: paymentModeTemplate,
        amount: amountTemplate,
        status: statusTemplate,
        actions: actionsTemplate
      }"
    >
      <!-- Header Actions (Permission-Gated) -->
      <ng-container headerActions>
        @if (canGenerateReport()) {
          <button
            appButton
            variant="outline"
            size="sm"
            type="button"
            (click)="openReportModal()"
          >
            <app-icon name="download" size="sm" />
            <span>Gateway Report</span>
          </button>
        }
        <button
          appButton
          variant="outline"
          size="sm"
          type="button"
          [disabled]="paymentService.loading()"
          (click)="paymentService.reload()"
          title="Refresh payment transactions"
        >
          <app-icon [name]="paymentService.loading() ? 'spinner' : 'refresh'" size="sm" />
          <span>Refresh</span>
        </button>
      </ng-container>

      <!-- Status Filter Pills -->
      <div beforeTable class="flex flex-wrap items-center gap-1.5 pb-1">
        @for (opt of statusFilterOptions; track opt.key) {
          <button
            appButton
            [variant]="statusFilter() === opt.key ? 'primary' : 'outline'"
            size="xs"
            type="button"
            (click)="statusFilter.set(opt.key)"
          >
            <span>{{ opt.label }} ({{ statusCount(opt.key) }})</span>
          </button>
        }
      </div>

      <!-- Payment Reference No + RPP Txn ID -->
      <ng-template #paymentRefTemplate let-tx>
        <div class="py-0.5">
          <span class="tabular-nums text-slate-900 font-medium text-[13px] tracking-tight select-all block">
            {{ tx.paymentRef }}
          </span>
          @if (tx.rppTxnId) {
            <span class="tabular-nums text-[11px] text-slate-500 block mt-0.5">
              RPP: {{ tx.rppTxnId }}
            </span>
          }
        </div>
      </ng-template>

      <!-- Description + Payer + Ref -->
      <ng-template #descriptionTemplate let-tx>
        <div class="py-0.5 min-w-[180px]">
          <span class="font-medium text-slate-800 text-[13px] block leading-tight">
            {{ tx.description }}
          </span>
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-slate-500 mt-0.5">
            @if (tx.payerName) {
              <span>{{ tx.payerName }}</span>
            }
            @if (tx.appRef) {
              <span>Ref: {{ tx.appRef }}</span>
            }
          </div>
        </div>
      </ng-template>

      <!-- Date & Time -->
      <ng-template #dateTemplate let-tx>
        <span class="text-slate-800 font-normal text-[13px] whitespace-nowrap">
          {{ tx.date }}
        </span>
      </ng-template>

      <!-- Payment Mode -->
      <ng-template #paymentModeTemplate let-tx>
        <span class="text-slate-800 font-normal text-[13px]">
          {{ tx.paymentMode || '-' }}
        </span>
      </ng-template>

      <!-- Amount -->
      <ng-template #amountTemplate let-tx>
        <span class="text-slate-900 font-medium text-[13px] tabular-nums whitespace-nowrap">
          {{ tx.amountFormatted }}
        </span>
      </ng-template>

      <!-- Status Badge -->
      <ng-template #statusTemplate let-tx>
        <app-status-badge [variant]="statusVariant(tx.status)">
          {{ statusLabel(tx.status) }}
        </app-status-badge>
      </ng-template>

      <!-- Permission-Gated Row Actions -->
      <ng-template #actionsTemplate let-tx>
        <div class="inline-flex items-center justify-center gap-1 whitespace-nowrap" (click)="$event.stopPropagation()">
          @if (canViewDetails()) {
            <button
              appButton
              variant="ghost"
              size="xs"
              iconOnly
              type="button"
              (click)="openDetailModal(tx)"
              title="View transaction details"
              aria-label="View transaction details"
            >
              <app-icon name="eye" size="sm" />
            </button>
          }

          @if (canVerify()) {
            <button
              appButton
              variant="outline"
              size="xs"
              iconOnly
              type="button"
              [disabled]="verifyingPrn() === tx.paymentRef"
              (click)="onVerify(tx)"
              title="Verify payment status with RPP gateway"
              aria-label="Verify payment status"
            >
              <app-icon [name]="verifyingPrn() === tx.paymentRef ? 'spinner' : 'refresh'" size="xs" />
            </button>
          }

          @if (isPaidStatus(tx.status)) {
            <button
              appButton
              variant="outline"
              size="xs"
              type="button"
              (click)="onViewReceipt(tx)"
              title="Download printable payment receipt"
            >
              <app-icon name="document" size="xs" />
              <span>Receipt</span>
            </button>
          }

          @if (canRefund() && tx.status === 'Success') {
            <button
              appButton
              variant="outline"
              size="xs"
              type="button"
              (click)="openRefundModal(tx)"
              title="Initiate refund for this transaction"
            >
              <app-icon name="switch-horizontal" size="xs" />
              <span>Refund</span>
            </button>
          }
        </div>
      </ng-template>
    </app-list-page>

    <!-- Transaction Details Modal -->
    @if (selectedTx(); as tx) {
      <app-modal
        title="Transaction Details"
        [subtitle]="'PRN: ' + tx.paymentRef"
        size="lg"
        [showClose]="false"
        (close)="closeDetailModal()"
      >
        <div class="space-y-4 text-xs">
          <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div>
              <span class="text-slate-500 block">Status</span>
              <div class="mt-1">
                <app-status-badge [variant]="statusVariant(tx.status)">
                  {{ statusLabel(tx.status) }}
                </app-status-badge>
              </div>
            </div>
            <div class="text-right">
              <span class="text-slate-500 block">Amount</span>
              <span class="text-base font-bold text-slate-900 tabular-nums">{{ tx.amountFormatted }}</span>
            </div>
          </div>

          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-3 m-0">
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Payment Reference (PRN)</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900 tabular-nums select-all">{{ tx.paymentRef }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">RPP Transaction ID</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900 tabular-nums">{{ tx.rppTxnId || '-' }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Description / Purpose</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.description }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Application / Reference</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.appRef || '-' }}{{ tx.referenceDetail ? ' (' + tx.referenceDetail + ')' : '' }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Payer Name</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.payerName || '-' }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Payer Contact</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.payerMobile || '-' }}{{ tx.payerEmail ? ' • ' + tx.payerEmail : '' }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Payment Mode / Bank Ref</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.paymentMode || '-' }}{{ tx.bankReference ? ' • ' + tx.bankReference : '' }}</dd>
            </div>
            <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
              <dt class="text-slate-500 font-medium">Date &amp; Time</dt>
              <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.completedAt || tx.createdAt || tx.date }}</dd>
            </div>
            @if (tx.lastVerifiedAt) {
              <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
                <dt class="text-slate-500 font-medium">Last Verified (S2S)</dt>
                <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.lastVerifiedAt }}</dd>
              </div>
            }
            @if (tx.responseMessage || tx.responseCode) {
              <div class="p-2.5 rounded-lg border border-slate-200 bg-white">
                <dt class="text-slate-500 font-medium">Gateway Response</dt>
                <dd class="m-0 mt-0.5 font-semibold text-slate-900">{{ tx.responseCode ? '[' + tx.responseCode + '] ' : '' }}{{ tx.responseMessage || '-' }}</dd>
              </div>
            }
          </dl>

          @if (tx.refunds && tx.refunds.length > 0) {
            <div class="space-y-2 pt-2">
              <span class="font-bold text-slate-800 block">Refunds ({{ tx.refunds.length }})</span>
              <app-table
                [columns]="refundColumns"
                [data]="tx.refunds"
                [pagination]="false"
              />
            </div>
          }
        </div>

        <ng-container modalFooter>
          @if (canVerify()) {
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              [disabled]="verifyingPrn() === tx.paymentRef"
              (click)="onVerify(tx)"
            >
              <app-icon [name]="verifyingPrn() === tx.paymentRef ? 'spinner' : 'refresh'" size="xs" />
              <span>Verify Status</span>
            </button>
          }
          @if (isPaidStatus(tx.status)) {
            <button appButton variant="outline" size="sm" type="button" (click)="onViewReceipt(tx)">
              <app-icon name="document" size="xs" />
              <span>Download Receipt</span>
            </button>
          }
          @if (canRefund() && tx.status === 'Success') {
            <button appButton variant="primary" size="sm" type="button" (click)="openRefundModal(tx)">
              <app-icon name="switch-horizontal" size="xs" />
              <span>Initiate Refund</span>
            </button>
          }
          <button appButton variant="outline" size="sm" type="button" (click)="closeDetailModal()">Close</button>
        </ng-container>
      </app-modal>
    }

    <!-- Initiate Refund Modal (Permission: PaymentRefunds POST) -->
    @if (refundTarget(); as target) {
      <app-modal
        title="Initiate Payment Refund"
        [subtitle]="'PRN: ' + target.paymentRef + ' • Amount: ' + target.amountFormatted"
        size="md"
        [showClose]="false"
        (close)="closeRefundModal()"
      >
        <div class="space-y-3 text-xs">
          <p class="m-0 text-slate-600 leading-relaxed">
            Initiates a full refund through the Rajasthan Payment Platform (RPP) for eligible module transactions.
          </p>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Refund Remarks *</label>
            <textarea
              appInput
              rows="3"
              [(ngModel)]="refundRemarks"
              placeholder="Enter reason / approval reference for refund..."
              class="w-full text-xs"
            ></textarea>
          </div>
        </div>

        <ng-container modalFooter>
          <button appButton variant="outline" size="sm" type="button" [disabled]="refundSaving()" (click)="closeRefundModal()">
            Cancel
          </button>
          <button
            appButton
            variant="primary"
            size="sm"
            type="button"
            [disabled]="refundSaving() || !refundRemarks.trim()"
            (click)="submitRefund()"
          >
            <span>{{ refundSaving() ? 'Submitting...' : 'Confirm Refund' }}</span>
          </button>
        </ng-container>
      </app-modal>
    }

    <!-- Gateway Reconciliation Report Modal (Permission: PaymentTransactions POST) -->
    @if (reportModalOpen()) {
      <app-modal
        title="RPP Gateway Reconciliation Report"
        subtitle="Fetch transaction report from Rajasthan Payment Platform (max 90 days range)"
        size="xl"
        [showClose]="false"
        (close)="closeReportModal()"
      >
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">From Date *</label>
              <input appInput size="sm" type="date" [(ngModel)]="reportFromDate" class="w-full text-xs" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">To Date *</label>
              <input appInput size="sm" type="date" [(ngModel)]="reportToDate" class="w-full text-xs" />
            </div>
            <div class="flex items-center gap-2">
              <button
                appButton
                variant="primary"
                size="sm"
                type="button"
                [disabled]="reportLoading() || !reportFromDate || !reportToDate"
                (click)="runGatewayReport()"
              >
                <app-icon [name]="reportLoading() ? 'spinner' : 'search'" size="xs" />
                <span>{{ reportLoading() ? 'Fetching...' : 'Fetch Report' }}</span>
              </button>
              @if (reportRows().length > 0) {
                <button appButton variant="outline" size="sm" type="button" (click)="downloadReportCsv()">
                  <app-icon name="download" size="xs" />
                  <span>Export CSV</span>
                </button>
              }
            </div>
          </div>

          @if (reportMessage()) {
            <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
              {{ reportMessage() }}
            </div>
          }

          <app-table
            [columns]="reportColumns"
            [data]="reportRows()"
            [loading]="reportLoading()"
            [pagination]="true"
            [pageSize]="10"
            itemUnit="gateway rows"
            emptyMessage="Select a date range and click Fetch Report."
          />
        </div>

        <ng-container modalFooter>
          <button appButton variant="outline" size="sm" type="button" (click)="closeReportModal()">Close</button>
        </ng-container>
      </app-modal>
    }
  `
})
export class PaymentHistoryComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  readonly paymentService = inject(PaymentHistoryService);

  readonly searchQuery = signal('');
  readonly statusFilter = signal<'ALL' | PaymentTransactionStatus>('ALL');
  readonly pageSize = 10;
  readonly statusFilterOptions = STATUS_FILTER_OPTIONS;

  // Permission flags driven by TableAccessService (RolePermissions)
  readonly canViewDetails = computed(
    () => !this.tableAccess.loaded() || this.tableAccess.can('PaymentTransactions', 'GET') || this.paymentService.transactions().length > 0
  );
  readonly canVerify = computed(() => this.tableAccess.can('PaymentTransactions', 'GET'));
  readonly canGenerateReport = computed(() => this.tableAccess.can('PaymentTransactions', 'POST'));
  readonly canRefund = computed(() => this.tableAccess.can('PaymentRefunds', 'POST'));

  readonly verifyingPrn = signal<string | null>(null);
  readonly selectedTx = signal<PaymentTransaction | null>(null);

  // Refund modal state
  readonly refundTarget = signal<PaymentTransaction | null>(null);
  readonly refundSaving = signal(false);
  refundRemarks = '';

  // Gateway report modal state
  readonly reportModalOpen = signal(false);
  readonly reportLoading = signal(false);
  readonly reportRows = signal<RppReportTransactionItem[]>([]);
  readonly reportMessage = signal('');
  reportFromDate = defaultDateOffset(-7);
  reportToDate = defaultDateOffset(0);

  readonly columns: TableColumn<PaymentTransaction>[] = [
    {
      key: '$index',
      label: 'S.No.',
      width: 'w-14',
      align: 'center',
      headerAlign: 'center',
      type: 'number'
    },
    {
      key: 'paymentRef',
      label: 'Payment Reference No',
      width: 'w-52',
      sortable: true
    },
    {
      key: 'description',
      label: 'Description',
      sortable: true
    },
    {
      key: 'date',
      label: 'Date & Time',
      width: 'w-44',
      sortable: true
    },
    {
      key: 'paymentMode',
      label: 'Payment Mode',
      width: 'w-36'
    },
    {
      key: 'amount',
      label: 'Amount',
      width: 'w-32',
      align: 'right',
      headerAlign: 'right',
      sortable: true
    },
    {
      key: 'status',
      label: 'Status',
      width: 'w-32',
      align: 'center',
      headerAlign: 'center'
    },
    {
      key: 'actions',
      label: 'Actions',
      width: 'w-48',
      align: 'center',
      headerAlign: 'center',
      type: 'custom'
    }
  ];

  readonly refundColumns: TableColumn[] = [
    { key: 'subOrderId', label: 'Sub Order ID' },
    { key: 'refundAmount', label: 'Amount', align: 'right' },
    { key: 'statusText', label: 'Status' },
    { key: 'statusMessage', label: 'Details' }
  ];

  readonly reportColumns: TableColumn<RppReportTransactionItem>[] = [
    { key: '$index', label: '#', type: 'number', align: 'center', width: 'w-12' },
    { key: 'PRN', label: 'PRN' },
    { key: 'RPPTXNID', label: 'RPP Txn ID' },
    { key: 'USERNAME', label: 'Payer' },
    { key: 'PAYMENTMODE', label: 'Mode' },
    { key: 'AMOUNT', label: 'Amount', align: 'right' },
    { key: 'STATUS', label: 'Status' }
  ];

  readonly filteredTransactions = computed(() => {
    const status = this.statusFilter();
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.paymentService.transactions();

    return list.filter(item => {
      if (status !== 'ALL' && !matchesStatusFilter(item.status, status)) {
        return false;
      }
      if (!q) return true;
      return (
        (item.paymentRef && item.paymentRef.toLowerCase().includes(q)) ||
        (item.rppTxnId && item.rppTxnId.toLowerCase().includes(q)) ||
        (item.description && item.description.toLowerCase().includes(q)) ||
        (item.payerName && item.payerName.toLowerCase().includes(q)) ||
        (item.paymentMode && item.paymentMode.toLowerCase().includes(q)) ||
        (item.date && item.date.toLowerCase().includes(q)) ||
        (item.amountFormatted && item.amountFormatted.toLowerCase().includes(q)) ||
        (item.status && item.status.toLowerCase().includes(q)) ||
        (item.appRef && item.appRef.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q))
      );
    });
  });

  statusCount(filterKey: 'ALL' | PaymentTransactionStatus): number {
    const list = this.paymentService.transactions();
    if (filterKey === 'ALL') return list.length;
    return list.filter(t => matchesStatusFilter(t.status, filterKey)).length;
  }

  isPaidStatus(status: PaymentTransactionStatus): boolean {
    return PAID_STATUSES.has(status);
  }

  statusLabel(status: PaymentTransactionStatus): string {
    if (status === 'PartiallyRefunded') return 'Partially Refunded';
    if (status === 'NotAvailable') return 'Not Available';
    return status;
  }

  statusVariant(status: PaymentTransactionStatus): BadgeVariant {
    switch (status) {
      case 'Success':
      case 'Completed':
        return 'success';
      case 'Pending':
      case 'Initiated':
        return 'warning';
      case 'Failed':
      case 'Cancelled':
        return 'danger';
      case 'Refunded':
      case 'PartiallyRefunded':
        return 'info';
      default:
        return 'neutral';
    }
  }

  openDetailModal(tx: PaymentTransaction): void {
    this.selectedTx.set(tx);
    this.paymentService
      .getTransactionDetail(tx.paymentRef)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: fresh => {
          if (this.selectedTx()?.paymentRef === tx.paymentRef) {
            this.selectedTx.set(fresh);
          }
        },
        error: () => {}
      });
  }

  closeDetailModal(): void {
    this.selectedTx.set(null);
  }

  onVerify(tx: PaymentTransaction): void {
    if (this.verifyingPrn()) return;
    this.verifyingPrn.set(tx.paymentRef);
    this.paymentService
      .verifyTransaction(tx.paymentRef)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          this.verifyingPrn.set(null);
          if (this.selectedTx()?.paymentRef === tx.paymentRef) {
            this.selectedTx.set(updated);
          }
          this.notifications.success(`Verified PRN ${tx.paymentRef}: ${this.statusLabel(updated.status)}`);
        },
        error: () => {
          this.verifyingPrn.set(null);
        }
      });
  }

  onViewReceipt(tx: PaymentTransaction): void {
    this.paymentService.viewReceipt(tx);
  }

  openRefundModal(tx: PaymentTransaction): void {
    this.refundRemarks = '';
    this.refundTarget.set(tx);
  }

  closeRefundModal(): void {
    this.refundTarget.set(null);
    this.refundRemarks = '';
  }

  submitRefund(): void {
    const target = this.refundTarget();
    const remarks = this.refundRemarks.trim();
    if (!target || !remarks || this.refundSaving()) return;

    this.refundSaving.set(true);
    this.paymentService
      .initiateRefund(target.paymentRef, remarks)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          this.refundSaving.set(false);
          if (this.selectedTx()?.paymentRef === target.paymentRef) {
            this.selectedTx.set(updated);
          }
          this.closeRefundModal();
          this.notifications.success(`Refund initiated for PRN ${target.paymentRef}.`);
        },
        error: () => {
          this.refundSaving.set(false);
        }
      });
  }

  openReportModal(): void {
    this.reportMessage.set('');
    this.reportModalOpen.set(true);
  }

  closeReportModal(): void {
    this.reportModalOpen.set(false);
  }

  runGatewayReport(): void {
    if (!this.reportFromDate || !this.reportToDate || this.reportLoading()) return;
    const from = new Date(this.reportFromDate);
    const to = new Date(this.reportToDate);
    const diffDays = (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays < 0) {
      this.notifications.error('From Date cannot be after To Date.');
      return;
    }
    if (diffDays > 90) {
      this.notifications.error('Date range cannot exceed 90 days.');
      return;
    }

    this.reportLoading.set(true);
    this.reportMessage.set('');
    this.paymentService
      .fetchGatewayReport(this.reportFromDate, this.reportToDate, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.reportLoading.set(false);
          const rows = Array.isArray(res?.data) ? res.data : [];
          this.reportRows.set(rows);
          this.reportMessage.set(res?.message || `Fetched ${rows.length} gateway transaction(s).`);
        },
        error: () => {
          this.reportLoading.set(false);
        }
      });
  }

  downloadReportCsv(): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const rows = this.reportRows();
    if (rows.length === 0) return;

    const headers = ['PRN', 'RPP Txn ID', 'Payer', 'Mobile', 'Mode', 'Amount', 'Status', 'Timestamp'];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...rows.map(r =>
        [r.PRN, r.RPPTXNID, r.USERNAME, r.USERMOBILE, r.PAYMENTMODE, r.PAYMENTAMOUNT ?? r.AMOUNT, r.STATUS, r.PAYMENTTIMESTAMP ?? r.REQTIMESTAMP]
          .map(escape)
          .join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RPP_Payment_Report_${this.reportFromDate}_to_${this.reportToDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}

function matchesStatusFilter(itemStatus: PaymentTransactionStatus, filter: PaymentTransactionStatus): boolean {
  if (filter === 'Success') return itemStatus === 'Success' || itemStatus === 'Completed';
  if (filter === 'Refunded') return itemStatus === 'Refunded' || itemStatus === 'PartiallyRefunded';
  return itemStatus === filter;
}

function defaultDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
