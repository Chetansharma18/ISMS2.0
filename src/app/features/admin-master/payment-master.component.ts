import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  BadgeVariant,
  ButtonComponent,
  DetailFieldComponent,
  FilterEngineService,
  IconComponent,
  LoaderComponent,
  MasterFilterBarComponent,
  MasterFilterConfig,
  ModalComponent,
  PageHeaderComponent,
  PageShellComponent,
  StatusBadgeComponent,
  StatusFilterOption,
  TableColumn,
  TableComponent
} from '../../shared';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { formatDate } from '../../shared/utils/date.util';
import { SchemePaymentPolicyVersion } from '../scheme-payments/models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../scheme-payments/services/scheme-payment-foundation.service';

interface PaymentPolicyRow extends SchemePaymentPolicyVersion {
  sNo: number;
  versionLabel: string;
  installmentSplit: string;
  effectiveFromLabel: string;
  lastUpdatedLabel: string;
}

const STATUS_FILTER_OPTIONS: StatusFilterOption[] = [
  { value: 'ALL', label: 'All Status' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ARCHIVED', label: 'Archived' }
];

@Component({
  selector: 'app-payment-master',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    PageShellComponent,
    PageHeaderComponent,
    MasterFilterBarComponent,
    TableComponent,
    ButtonComponent,
    IconComponent,
    StatusBadgeComponent,
    ModalComponent,
    DetailFieldComponent,
    LoaderComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        title="Payment Master"
        subtitle="Scheme-wise installment rules, effective versions, and claim eligibility policies"
        [breadcrumbs]="[
          { label: 'Home', url: '/' },
          { label: 'Admin Master', url: '/admin/master/scheme' },
          { label: 'Payment Master' }
        ]"
      >
        @if (canCreate()) {
          <button headerActions appButton size="sm" type="button" (click)="onCreatePolicy()">
            <app-icon name="plus" size="sm" />
            <span>Create Policy</span>
          </button>
        }
      </app-page-header>

      @if (foundation.isPreviewMode()) {
        <div
          class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EADCE2] bg-[#FCF8FA] px-4 py-2.5 text-xs text-[#625663]"
          role="status"
        >
          <div class="flex items-center gap-2">
            <app-icon name="info" size="sm" class="text-[#7C0E44] shrink-0" />
            <span>
              <strong class="font-semibold text-[#7C0E44]">Preview Mode:</strong>
              Showing Stage 1 payment policy scenarios. Live persistence activates once backend endpoints are connected.
            </span>
          </div>
          @if (filteredSchemeLabel()) {
            <span class="rounded-full border border-[#EADCE2] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#7C0E44]">
              Filtered: {{ filteredSchemeLabel() }}
            </span>
          }
        </div>
      }

      @if (errorMessage()) {
        <div
          class="mb-4 flex items-center justify-between gap-3 rounded-[10px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          role="alert"
        >
          <span>{{ errorMessage() }}</span>
          <button appButton variant="outline" size="xs" type="button" (click)="retryLoad()">Retry</button>
        </div>
      }

      <app-master-filter-bar
        [state]="filterState"
        searchPlaceholder="Search scheme name, code, or policy version..."
        [showStatusFilter]="true"
        [statusOptions]="statusOptions"
        [filters]="filterConfigs()"
      />

      @if (foundation.loading()) {
        <div class="rounded-xl border border-[#EADCE2] bg-white p-8">
          <app-loader activity="fetch-records" />
        </div>
      } @else {
        <app-table
          [columns]="columns"
          [data]="rows()"
          [pagination]="true"
          [pageSize]="10"
          itemUnit="policies"
          emptyMessage="No payment policies match the selected scheme or status filter."
          [customTemplates]="{
            scheme: schemeTpl,
            split: splitTpl,
            status: statusTpl,
            actions: actionsTpl
          }"
        />
      }

      <ng-template #schemeTpl let-row>
        <div class="min-w-[200px]">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="font-semibold text-[#25212A]">{{ row.schemeName }}</span>
            @if (row.isTestData) {
              <span class="inline-flex items-center rounded border border-[#EADCE2] bg-[#F8EDF1] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#7C0E44]">
                TEST DATA
              </span>
            }
          </div>
          <div class="text-[11px] text-[#625663] tabular-nums mt-0.5">{{ row.schemeCode }} &middot; {{ row.schemeCategory }}</div>
        </div>
      </ng-template>

      <ng-template #splitTpl let-row>
        <div class="min-w-[160px]">
          <span class="font-medium text-[#25212A] tabular-nums">{{ row.installmentSplit }}</span>
          @if (row.allowCombinedClaims) {
            <span class="block text-[11px] font-medium text-[#7C0E44] mt-0.5">Combined claims permitted</span>
          }
        </div>
      </ng-template>

      <ng-template #statusTpl let-row>
        <app-status-badge [variant]="statusVariant(row.status)">{{ statusLabel(row.status) }}</app-status-badge>
      </ng-template>

      <ng-template #actionsTpl let-row>
        <div class="flex items-center justify-center gap-1.5 whitespace-nowrap">
          @if (row.status === 'DRAFT') {
            @if (canEdit()) {
              <button appButton variant="outline" size="xs" type="button" (click)="onEditDraft(row)">
                <app-icon name="edit" size="xs" />
                <span>Edit Draft</span>
              </button>
            }
          } @else {
            <button appButton variant="ghost" size="xs" type="button" (click)="openPublishedView(row)">
              <app-icon name="eye" size="xs" />
              <span>View Published Policy</span>
            </button>
            @if (row.status === 'ACTIVE' && canCreate()) {
              <button appButton variant="outline" size="xs" type="button" (click)="onCreateNewVersion(row)">
                <app-icon name="plus" size="xs" />
                <span>Create New Version</span>
              </button>
            }
          }
        </div>
      </ng-template>

      @if (viewingPolicy(); as policy) {
        <app-modal
          [title]="policy.schemeName"
          [subtitle]="'Policy Version v' + policy.versionNumber + ' · ' + statusLabel(policy.status)"
          size="lg"
          [scrollBody]="true"
          [showClose]="false"
          (close)="viewingPolicy.set(null)"
        >
          <div class="space-y-5 text-[13px]">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-4">
              <app-detail-field label="Scheme Code" [value]="policy.schemeCode" />
              <app-detail-field label="Effective From" [value]="formatDay(policy.effectiveFrom)" />
              <app-detail-field label="Combined Claims" [value]="policy.allowCombinedClaims ? 'Permitted' : 'Not Permitted'" />
              <app-detail-field label="Claim Window" [value]="policy.maxClaimWindowDays + ' days'" />
              <app-detail-field label="Installments" [value]="policy.installmentRules.length + ' stages'" />
              <app-detail-field label="Last Updated" [value]="formatDay(policy.updatedAt || policy.effectiveFrom)" />
            </div>

            <div>
              <h3 class="m-0 mb-2.5 text-[15px] font-bold text-[#7C0E44]">Installment Rules</h3>
              <div class="space-y-2.5">
                @for (rule of policy.installmentRules; track rule.installmentRuleId) {
                  <div class="rounded-lg border border-[#EADCE2] bg-white p-3.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="font-semibold text-[#25212A]">{{ rule.sequence }}. {{ rule.title }}</span>
                      <span class="rounded-full bg-[#F8EDF1] px-2.5 py-0.5 text-xs font-bold text-[#7C0E44] tabular-nums">
                        {{ rule.percentage }}%
                      </span>
                    </div>
                    <p class="m-0 mt-1 text-xs text-[#625663]">Trigger: {{ rule.eligibleTrigger }}</p>
                    <p class="m-0 mt-1 text-[11px] text-[#625663]">
                      Required Docs:
                      {{ requiredDocNames(rule) }}
                    </p>
                  </div>
                }
              </div>
            </div>
          </div>

          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="viewingPolicy.set(null)">Close</button>
          </ng-container>
        </app-modal>
      }
    </app-page-shell>
  `
})
export class PaymentMasterComponent {
  readonly foundation = inject(SchemePaymentFoundationService);
  private readonly filterEngine = inject(FilterEngineService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly statusOptions = STATUS_FILTER_OPTIONS;
  readonly filterState = this.filterEngine.createState({ scopeKey: 'payment-master', defaultStatus: 'ALL' });
  readonly errorMessage = signal<string>('');
  readonly viewingPolicy = signal<SchemePaymentPolicyVersion | null>(null);

  readonly canCreate = computed(
    () =>
      this.tableAccess.isMock() ||
      !this.tableAccess.loaded() ||
      this.tableAccess.can('PaymentPolicies', 'POST') ||
      (this.foundation.isPreviewMode() && !this.tableAccess.table('PaymentPolicies'))
  );
  readonly canEdit = computed(
    () =>
      this.tableAccess.isMock() ||
      !this.tableAccess.loaded() ||
      this.tableAccess.can('PaymentPolicies', 'PUT') ||
      (this.foundation.isPreviewMode() && !this.tableAccess.table('PaymentPolicies'))
  );

  readonly schemeChoices = computed(() => {
    const seen = new Map<string, string>();
    for (const p of this.foundation.policies()) {
      if (!seen.has(p.schemeId)) seen.set(p.schemeId, p.schemeName);
    }
    return Array.from(seen.entries()).map(([value, label]) => ({ value, label }));
  });

  readonly filterConfigs = computed<MasterFilterConfig[]>(() => [
    {
      key: 'schemeId',
      label: 'Scheme',
      placeholder: 'All Schemes',
      choices: this.schemeChoices()
    }
  ]);

  readonly filteredSchemeLabel = computed(() => {
    const id = this.filterState.filterValues()['schemeId'];
    if (!id) return '';
    return this.schemeChoices().find(c => c.value === id)?.label ?? id;
  });

  readonly rows = computed<PaymentPolicyRow[]>(() => {
    const schemeId = this.filterState.filterValues()['schemeId'] || '';
    const status = this.filterState.status();
    const q = this.filterState.searchQuery().trim().toLowerCase();

    return this.foundation
      .policies()
      .filter(p => !schemeId || p.schemeId === schemeId)
      .filter(p => status === 'ALL' || p.status === status)
      .filter(p => {
        if (!q) return true;
        return [p.schemeName, p.schemeCode, p.schemeCategory, `v${p.versionNumber}`, p.status]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .map((p, idx) => ({
        ...p,
        sNo: idx + 1,
        versionLabel: `v${p.versionNumber}`,
        installmentSplit: p.installmentRules.map(r => `${r.percentage}%`).join(' / '),
        effectiveFromLabel: this.formatDay(p.effectiveFrom),
        lastUpdatedLabel: this.formatDay(p.updatedAt || p.effectiveFrom)
      }));
  });

  readonly columns: TableColumn<PaymentPolicyRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14 min-w-[55px]' },
    { key: 'scheme', label: 'Scheme', type: 'custom', width: 'min-w-[220px]' },
    { key: 'versionLabel', label: 'Version', align: 'center', width: 'w-24', cellClass: 'font-semibold text-[#7C0E44] tabular-nums' },
    { key: 'split', label: 'Installment Split', type: 'custom', width: 'min-w-[170px]' },
    { key: 'effectiveFromLabel', label: 'Effective From', align: 'center', width: 'w-32', cellClass: 'whitespace-nowrap text-[#25212A] tabular-nums' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center', width: 'w-28' },
    { key: 'lastUpdatedLabel', label: 'Last Updated', align: 'center', width: 'w-32', cellClass: 'whitespace-nowrap text-[#625663] tabular-nums' },
    { key: 'actions', label: 'Actions', type: 'custom', align: 'center', width: 'min-w-[260px]' }
  ];

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const schemeId = params.get('schemeId');
      if (schemeId) {
        this.filterState.setFilterValue('schemeId', schemeId);
      }
    });
  }

  formatDay(value: string | undefined): string {
    return value ? formatDate(value) : '—';
  }

  requiredDocNames(rule: SchemePaymentPolicyVersion['installmentRules'][number]): string {
    return rule.requiredDocuments.map(d => d.label).join(', ') || 'None';
  }

  statusLabel(status: SchemePaymentPolicyVersion['status']): string {
    if (status === 'ACTIVE') return 'Active';
    if (status === 'DRAFT') return 'Draft';
    return 'Archived';
  }

  statusVariant(status: SchemePaymentPolicyVersion['status']): BadgeVariant {
    if (status === 'ACTIVE') return 'success';
    if (status === 'DRAFT') return 'warning';
    return 'neutral';
  }

  openPublishedView(policy: PaymentPolicyRow): void {
    void this.router.navigate(['/admin/master/payment-master', policy.policyVersionId]);
  }

  onCreatePolicy(): void {
    const schemeId = this.filterState.filterValues()['schemeId'];
    void this.router.navigate(
      ['/admin/master/payment-master/new'],
      schemeId ? { queryParams: { schemeId } } : {}
    );
  }

  onEditDraft(policy: PaymentPolicyRow): void {
    void this.router.navigate(['/admin/master/payment-master', policy.policyVersionId, 'edit']);
  }

  onCreateNewVersion(policy: PaymentPolicyRow): void {
    const draft = this.foundation.createNewDraftFromPublished(policy.policyVersionId);
    if (!draft) return;
    this.notifications.show({
      type: 'info',
      message: `Created draft v${draft.versionNumber} from published policy.`
    });
    void this.router.navigate(['/admin/master/payment-master', draft.policyVersionId, 'edit']);
  }

  retryLoad(): void {
    this.errorMessage.set('');
  }
}
