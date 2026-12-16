import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  BadgeVariant,
  FilterEngineService,
  IconComponent,
  MasterFilterBarComponent,
  MasterFilterConfig,
  PageHeaderComponent,
  PageShellComponent,
  StatusBadgeComponent,
  StatusFilterOption,
  TableColumn,
  TableComponent,
  formatInr
} from '../../../shared';
import { formatDate } from '../../../shared/utils/date.util';
import { PaymentClaimRequest } from '../models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import {
  isTpResponseClaim,
  selectInstallmentNeedingAttention,
  summarizeClaimLines
} from '../utils/claim-verification.util';

export interface ClaimVerificationRow extends PaymentClaimRequest {
  installmentCountLabel: string;
  submittedOnLabel: string;
  grossAmountLabel: string;
  isTpResponse: boolean;
  mixedSummary: string;
  isMixedStatus: boolean;
}

const STATUS_OPTIONS: StatusFilterOption[] = [
  { value: 'ALL', label: 'All Status' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'RESUBMITTED', label: 'TP Responded' },
  { value: 'QUERY_RAISED', label: 'Query Raised' },
  { value: 'APPROVED_FOR_PAYMENT', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SETTLED', label: 'Settled' }
];

@Component({
  selector: 'app-claim-verification',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    PageShellComponent,
    PageHeaderComponent,
    MasterFilterBarComponent,
    TableComponent,
    StatusBadgeComponent,
    IconComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        title="Claim Verification"
        subtitle="Review submitted TP payment claims, mixed-status installment requests, and TP query responses"
        [breadcrumbs]="[
          { label: 'Home', url: '/' },
          { label: 'Payments' },
          { label: 'Claim Verification' }
        ]"
      />

      @if (foundation.isPreviewMode()) {
        <div
          class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EADCE2] bg-[#FCF8FA] px-4 py-2.5 text-xs text-[#625663]"
          role="status"
        >
          <div class="flex items-center gap-2">
            <app-icon name="info" size="sm" class="text-[#7C0E44] shrink-0" />
            <span>
              <strong class="font-semibold text-[#7C0E44]">Preview Mode:</strong>
              Showing Auditor claim verification queue scenarios. Opening a row selects the installment needing attention.
            </span>
          </div>
        </div>
      }

      <app-master-filter-bar
        [state]="filterState"
        searchPlaceholder="Search batch code or claim reference..."
        [showStatusFilter]="true"
        [statusOptions]="statusOptions"
        [filters]="filterConfigs()"
      />

      <app-table
        [columns]="columns"
        [data]="rows()"
        [pagination]="true"
        [pageSize]="pageSize"
        [page]="currentPage()"
        (pageChange)="onPageChange($event)"
        (rowClick)="openClaim($event)"
        itemUnit="claims"
        emptyMessage="No claim requests match the selected filters."
        [customTemplates]="{
          claimRef: claimRefTpl,
          status: statusTpl
        }"
      />

      <ng-template #claimRefTpl let-row>
        <div class="min-w-[190px] py-0.5">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="font-semibold text-[#7C0E44] hover:underline">{{ row.claimNumber }}</span>
            @if (row.isTestData) {
              <span class="inline-flex items-center rounded border border-[#EADCE2] bg-[#F8EDF1] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#7C0E44]">
                TEST DATA
              </span>
            }
          </div>
          <div class="mt-0.5 flex items-center gap-1.5">
            <span
              class="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold"
              [ngClass]="row.isTpResponse
                ? 'bg-[#F2DACE] text-[#520A2E]'
                : 'bg-[#F8EDF1] text-[#7C0E44]'"
            >
              {{ row.isTpResponse ? 'TP Response' : 'New Submission' }}
            </span>
            @if (row.isCombinedClaim) {
              <span class="text-[10px] font-medium text-[#625663]">Combined</span>
            }
          </div>
        </div>
      </ng-template>

      <ng-template #statusTpl let-row>
        <div class="flex flex-col items-center gap-1 py-0.5">
          <app-status-badge [variant]="statusVariant(row.claimStatus)">
            {{ statusLabel(row.claimStatus) }}
          </app-status-badge>
          @if (row.mixedSummary && (row.isMixedStatus || row.lines.length > 1)) {
            <span class="text-[11px] font-medium text-[#625663] whitespace-nowrap">
              {{ row.mixedSummary }}
            </span>
          }
        </div>
      </ng-template>
    </app-page-shell>
  `
})
export class ClaimVerificationComponent {
  readonly foundation = inject(SchemePaymentFoundationService);
  private readonly filterEngine = inject(FilterEngineService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly statusOptions = STATUS_OPTIONS;
  readonly pageSize = 10;
  readonly filterState = this.filterEngine.createState({
    scopeKey: 'auditor-claim-verification',
    defaultStatus: 'ALL'
  });
  readonly currentPage = signal<number>(1);

  readonly schemeChoices = computed(() => {
    const seen = new Map<string, string>();
    for (const claim of this.foundation.getVerificationQueueClaims()) {
      if (!seen.has(claim.schemeId)) {
        seen.set(claim.schemeId, claim.schemeName);
      }
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  });

  readonly filterConfigs = computed<MasterFilterConfig[]>(() => [
    {
      key: 'schemeId',
      label: 'Scheme',
      type: 'select',
      placeholder: 'All Schemes',
      choices: this.schemeChoices()
    },
    {
      key: 'submittedDate',
      label: 'Submitted Date',
      type: 'date',
      placeholder: 'YYYY-MM-DD'
    }
  ]);

  readonly rows = computed<ClaimVerificationRow[]>(() => {
    const q = this.filterState.searchQuery().trim().toLowerCase();
    const status = this.filterState.status();
    const values = this.filterState.filterValues();
    const schemeId = values['schemeId'] || '';
    const submittedDate = values['submittedDate'] || '';

    return this.foundation
      .getVerificationQueueClaims()
      .filter(c => !schemeId || c.schemeId === schemeId)
      .filter(c => status === 'ALL' || c.claimStatus === status)
      .filter(c => {
        if (!submittedDate) return true;
        return (c.submittedAt ?? '').slice(0, 10) === submittedDate;
      })
      .filter(c => {
        if (!q) return true;
        return [c.claimNumber, c.batchCode, c.tpName, c.schemeName]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .map(c => {
        const summary = summarizeClaimLines(c);
        return {
          ...c,
          installmentCountLabel: `${c.lines.length} installment${c.lines.length === 1 ? '' : 's'}`,
          submittedOnLabel: c.submittedAt ? formatDate(c.submittedAt) : 'Pending',
          grossAmountLabel: formatInr(c.breakdown.grossClaimAmount),
          isTpResponse: isTpResponseClaim(c),
          mixedSummary: summary.summaryText,
          isMixedStatus: summary.isMixedStatus
        };
      });
  });

  readonly columns: TableColumn<ClaimVerificationRow>[] = [
    { key: 'claimRef', label: 'Claim Reference', type: 'custom', width: 'min-w-[210px]' },
    { key: 'tpName', label: 'TP', width: 'min-w-[160px]', cellClass: 'font-medium text-[#25212A]' },
    { key: 'schemeName', label: 'Scheme', width: 'min-w-[170px]', cellClass: 'text-[#25212A]' },
    { key: 'batchCode', label: 'Batch', width: 'min-w-[130px]', cellClass: 'font-medium text-[#520A2E] tabular-nums' },
    { key: 'installmentCountLabel', label: 'Installment Count', align: 'center', width: 'w-36', cellClass: 'tabular-nums text-[#25212A]' },
    { key: 'submittedOnLabel', label: 'Submitted On', align: 'center', width: 'w-32', cellClass: 'whitespace-nowrap tabular-nums text-[#625663]' },
    { key: 'grossAmountLabel', label: 'Gross Amount', align: 'right', width: 'w-32', cellClass: 'font-semibold text-[#520A2E] tabular-nums' },
    { key: 'status', label: 'Review Status', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];

  constructor() {
    // Restore saved queue filters & page when returning from review, or from URL query params.
    const qp = this.route.snapshot.queryParamMap;
    const saved = this.foundation.verificationQueueState();

    const search = qp.get('search') ?? saved.search;
    const scheme = qp.get('scheme') ?? saved.scheme;
    const date = qp.get('date') ?? saved.date;
    const status = qp.get('status') ?? saved.status;
    const pageParam = Number(qp.get('page') ?? saved.page);

    if (search) this.filterState.setSearch(search);
    if (status && status !== 'ALL') this.filterState.setStatus(status);
    if (scheme) this.filterState.setFilterValue('schemeId', scheme);
    if (date) this.filterState.setFilterValue('submittedDate', date);
    if (!Number.isNaN(pageParam) && pageParam >= 1) {
      this.currentPage.set(pageParam);
    }

    // Keep service queue state in sync so returning from detail restores filters and pagination.
    effect(() => {
      const vals = this.filterState.filterValues();
      this.foundation.setVerificationQueueState({
        search: this.filterState.searchQuery(),
        scheme: vals['schemeId'] || '',
        date: vals['submittedDate'] || '',
        status: this.filterState.status(),
        page: this.currentPage()
      });
    });
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
  }

  openClaim(row: ClaimVerificationRow): void {
    const targetLine = selectInstallmentNeedingAttention(row);
    const vals = this.filterState.filterValues();
    this.foundation.setVerificationQueueState({
      search: this.filterState.searchQuery(),
      scheme: vals['schemeId'] || '',
      date: vals['submittedDate'] || '',
      status: this.filterState.status(),
      page: this.currentPage()
    });

    this.router.navigate(['/payments', 'claim-verification', row.claimId], {
      queryParams: targetLine ? { lineId: targetLine.claimLineId } : undefined
    });
  }

  statusVariant(status: PaymentClaimRequest['claimStatus']): BadgeVariant {
    switch (status) {
      case 'APPROVED_FOR_PAYMENT':
      case 'SETTLED':
        return 'success';
      case 'QUERY_RAISED':
      case 'RESUBMITTED':
        return 'warning';
      case 'REJECTED':
        return 'danger';
      default:
        return 'info';
    }
  }

  statusLabel(status: PaymentClaimRequest['claimStatus']): string {
    switch (status) {
      case 'SUBMITTED':
        return 'Submitted';
      case 'RESUBMITTED':
        return 'TP Responded';
      case 'QUERY_RAISED':
        return 'Query Raised';
      case 'APPROVED_FOR_PAYMENT':
        return 'Approved';
      case 'REJECTED':
        return 'Rejected';
      case 'SETTLED':
        return 'Settled';
      default:
        return status;
    }
  }
}
