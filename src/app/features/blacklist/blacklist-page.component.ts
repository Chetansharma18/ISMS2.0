import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  ButtonComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  ModalComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import type { StatusFilterOption } from '../../shared/components/master-filter-bar/master-filter-bar.component';
import { formatDateTime } from '../../shared/utils';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import type {
  BlacklistApplicationRow,
  BlacklistFormField,
  BlacklistFormSchema,
  BlacklistMasterDetail,
  BlacklistRecord,
  BlacklistSearchResult
} from './blacklist.model';
import { BlacklistService } from './blacklist.service';
import {
  DEFAULT_MAX_REASON,
  DEFAULT_MIN_REASON,
  applicationHoldBadge,
  canRevokeRecord,
  normalizePan,
  previewValueForField,
  validatePan,
  validateReason
} from './blacklist.util';

const DEFAULT_PREVIEW_FIELDS: readonly BlacklistFormField[] = [
  { key: 'ssoId', label: 'SSO ID', type: 'text', required: false, readOnly: true },
  { key: 'name', label: 'Name', type: 'text', required: false, readOnly: true },
  { key: 'organisationName', label: 'Organisation Name', type: 'text', required: false, readOnly: true },
  { key: 'aadhaar', label: 'Aadhaar', type: 'text', required: false, readOnly: true },
  { key: 'address', label: 'Address', type: 'textarea', required: false, readOnly: true }
];

@Component({
  selector: 'app-blacklist-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full' },
  imports: [
    ButtonComponent,
    IconComponent,
    InputDirective,
    ListPageComponent,
    ModalComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  template: `
    <app-list-page
      [title]="isRevokeView() ? 'Blacklist Revoke' : 'Blacklists'"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: isRevokeView() ? 'Blacklist Revoke' : 'Blacklists' }]"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search by PAN, SSO ID, name or organisation..."
      [showStatusFilter]="true"
      [statusOptions]="statusOptions()"
      [(status)]="statusFilter"
      (resetFilters)="resetFilters()"
      [columns]="listColumns"
      [data]="filteredRecords()"
      [pagination]="true"
      [pageSize]="10"
      [emptyMessage]="loading() ? 'Loading blacklists...' : 'No blacklist records found.'"
      [customTemplates]="{ organisation: orgTpl, blocked: blockedTpl, status: statusTpl, action: actionTpl }"
    >
      <div headerActions class="flex items-center gap-2">
        <button appButton variant="outline" size="sm" type="button" [disabled]="loading()" (click)="loadRecords()">
          <app-icon name="refresh" size="sm" />
          <span>Refresh</span>
        </button>
        @if (canCreate() && !isRevokeView()) {
          <button appButton variant="primary" size="sm" type="button" (click)="openAddModal()">
            <app-icon name="ban" size="sm" />
            <span>Blacklist Organisation</span>
          </button>
        }
      </div>

      @if (loadError()) {
        <div beforeTable class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#F9C5C5] bg-[#FCE8E8] px-4 py-2.5 text-xs text-[#C62828]" role="alert">
          <div class="flex items-center gap-2 min-w-0">
            <app-icon name="info" size="sm" class="shrink-0" />
            <span>{{ loadError() }}</span>
          </div>
          <button appButton variant="outline" size="xs" type="button" [disabled]="loading()" (click)="loadRecords()">
            Retry
          </button>
        </div>
      }

      <ng-template #orgTpl let-row>
        <div class="min-w-0 space-y-0.5">
          <span class="block text-[13px] font-semibold text-[#25212A] truncate">{{ row.organisationName || '-' }}</span>
          <div class="flex items-center gap-1.5 flex-wrap text-[11px] text-[#625663] tabular-nums">
            <span class="inline-flex items-center rounded border border-[#EADCE2] bg-[#FCF8FA] px-1.5 py-0.5 font-medium text-[#7C0E44]">
              PAN: {{ row.pan }}
            </span>
            <span>SSO: {{ row.ssoid }}</span>
          </div>
        </div>
      </ng-template>

      <ng-template #blockedTpl let-row>
        <div class="text-xs space-y-0.5">
          <span class="block font-medium text-[#25212A]">{{ row.blockedByName || row.blockedBySsoId }}</span>
          <span class="block text-[11px] text-[#625663] tabular-nums">{{ formatTime(row.blockedAt) }}</span>
        </div>
      </ng-template>

      <ng-template #statusTpl let-row>
        @if (row.isActive) {
          <app-status-badge variant="danger">Blacklisted</app-status-badge>
        } @else {
          <app-status-badge variant="success">Revoked</app-status-badge>
        }
      </ng-template>

      <ng-template #actionTpl let-row>
        <div class="flex items-center justify-center gap-1.5 whitespace-nowrap">
          <button
            appButton
            variant="ghost"
            size="sm"
            iconOnly
            type="button"
            title="View details and applications"
            aria-label="View details"
            (click)="openDetail(row)"
          >
            <app-icon name="eye" size="sm" />
          </button>
          @if (row.isActive && canRevokePermission()) {
            @let revokeCheck = revokeEligibility(row);
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              [disabled]="!revokeCheck.allowed"
              [title]="revokeCheck.allowed ? 'Revoke blacklisting' : (revokeCheck.reason || 'Cannot revoke')"
              (click)="openRevokeModal(row)"
            >
              <app-icon name="shield-check" size="xs" />
              <span>Revoke</span>
            </button>
          }
        </div>
      </ng-template>
    </app-list-page>

    <!-- ADD BLACKLIST MODAL (driven dynamically by GET /api/master/blacklists/form + PAN search) -->
    @if (addModalOpen()) {
      <app-modal
        [title]="formSchema()?.title || 'Blacklist Organisation'"
        subtitle="Enter the organisation PAN and click Search to verify its submitted OTR &amp; SSO details before blacklisting."
        size="lg"
        [showClose]="false"
        [scrollBody]="true"
        (close)="closeAddModal()"
      >
      <div class="space-y-4">
        @if (addError()) {
          <div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">
            {{ addError() }}
          </div>
        }

        <!-- PAN search field -->
        <div class="space-y-1.5">
          <label class="block text-xs font-semibold text-slate-700">
            {{ panField()?.label || 'PAN' }} <span class="text-rose-600">*</span>
          </label>
          <div class="flex items-start gap-2">
            <input
              appInput
              size="sm"
              type="text"
              class="flex-1 uppercase tabular-nums"
              [attr.maxlength]="panField()?.maxLength || 10"
              [placeholder]="panField()?.placeholder || 'ABCDE1234F'"
              [value]="panInput()"
              [disabled]="searchingPan() || submittingAdd()"
              (input)="onPanInput($any($event.target).value)"
              (keyup.enter)="searchByPan()"
            />
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              [loading]="searchingPan()"
              [disabled]="searchingPan() || submittingAdd()"
              (click)="searchByPan()"
            >
              <app-icon name="search" size="sm" />
              <span>Search</span>
            </button>
          </div>
          @if (panError()) {
            <p class="text-[11px] text-rose-600">{{ panError() }}</p>
          }
        </div>

        <!-- Fetched OTR & SSO details (read-only) -->
        @if (searchResult(); as found) {
          @if (found.alreadyBlacklisted) {
            <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1" role="alert">
              <p class="font-semibold text-amber-900">Organisation Already Blacklisted</p>
              <p class="text-amber-900">
                This PAN is already blacklisted{{ found.blacklistedAt ? ' since ' + formatTime(found.blacklistedAt) : '' }}.
                @if (found.activeReason) { Reason: {{ found.activeReason }} }
              </p>
            </div>
          }

          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500">Organisation &amp; SSO Details (From Submitted OTR)</h3>
            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3 text-xs">
              @for (field of previewFields(); track field.key) {
                <div class="min-w-0" [class.sm:col-span-2]="field.type === 'textarea'">
                  <dt class="text-[11px] font-medium text-slate-500">{{ field.label }}</dt>
                  <dd class="mt-0.5 text-[13px] font-semibold text-slate-900 break-words">{{ previewValue(field, found) }}</dd>
                </div>
              }
            </dl>
          </div>

          @if (!found.alreadyBlacklisted) {
            <div class="space-y-1.5">
              <div class="flex items-center justify-between gap-2">
                <label class="block text-xs font-semibold text-slate-700">
                  {{ reasonField()?.label || 'Reason' }} <span class="text-rose-600">*</span>
                </label>
                <span class="text-[11px] text-slate-400 tabular-nums">
                  {{ reasonInput().trim().length }} / {{ maxReasonLength() }}
                </span>
              </div>
              <textarea
                appInput
                rows="3"
                class="w-full"
                [attr.maxlength]="maxReasonLength()"
                [placeholder]="reasonField()?.placeholder || 'Reason for blacklisting'"
                [value]="reasonInput()"
                [disabled]="submittingAdd()"
                (input)="reasonInput.set($any($event.target).value)"
              ></textarea>
              @if (reasonError()) {
                <p class="text-[11px] text-rose-600">{{ reasonError() }}</p>
              }
              <p class="text-[11px] text-slate-500">
                Blacklisting puts all active submitted EOI applications of this organisation on hold and prevents new EOI applications.
              </p>
            </div>
          }
        }
      </div>

      <div modalFooter class="flex items-center justify-end gap-2">
        <button appButton variant="outline" size="sm" type="button" [disabled]="submittingAdd()" (click)="closeAddModal()">
          Cancel
        </button>
        <button
          appButton
          variant="danger"
          size="sm"
          type="button"
          [loading]="submittingAdd()"
          [disabled]="!canSubmitAdd()"
          (click)="submitAdd()"
        >
          <app-icon name="ban" size="sm" />
          <span>Blacklist Organisation</span>
        </button>
      </div>
      </app-modal>
    }

    <!-- DETAIL MODAL (GET /api/master/blacklists/{id}) -->
    @if (detailModalOpen()) {
      <app-modal
        [title]="detailRecord()?.blacklist?.organisationName || 'Blacklist Details'"
        [subtitle]="detailRecord()?.blacklist ? ('PAN: ' + detailRecord()!.blacklist.pan + ' · SSO: ' + detailRecord()!.blacklist.ssoid) : ''"
        size="xl"
        [showClose]="false"
        [scrollBody]="true"
        (close)="closeDetail()"
      >
      @if (loadingDetail()) {
        <p class="py-8 text-center text-xs text-slate-500">Loading blacklist details...</p>
      } @else if (detailError()) {
        <div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">
          {{ detailError() }}
        </div>
      } @else if (detailRecord(); as detail) {
        @let b = detail.blacklist;
        <div class="space-y-5">
          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500">Blacklist Summary</h3>
              <app-status-badge [variant]="b.isActive ? 'danger' : 'success'">
                {{ b.isActive ? 'Blacklisted' : 'Revoked' }}
              </app-status-badge>
            </div>
            <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3 text-xs">
              <div><dt class="text-[11px] text-slate-500">PAN</dt><dd class="mt-0.5 font-semibold text-slate-900 tabular-nums">{{ b.pan }}</dd></div>
              <div><dt class="text-[11px] text-slate-500">SSO ID</dt><dd class="mt-0.5 font-semibold text-slate-900">{{ b.ssoid }}</dd></div>
              <div><dt class="text-[11px] text-slate-500">Account Name</dt><dd class="mt-0.5 font-semibold text-slate-900">{{ b.name || '-' }}</dd></div>
              <div><dt class="text-[11px] text-slate-500">Aadhaar (Masked)</dt><dd class="mt-0.5 font-semibold text-slate-900 tabular-nums">{{ b.aadhaarMasked || '-' }}</dd></div>
              <div><dt class="text-[11px] text-slate-500">Blocked By</dt><dd class="mt-0.5 font-semibold text-slate-900">{{ b.blockedByName || b.blockedBySsoId }}</dd></div>
              <div><dt class="text-[11px] text-slate-500">Blocked On</dt><dd class="mt-0.5 font-semibold text-slate-900 tabular-nums">{{ formatTime(b.blockedAt) }}</dd></div>
              <div class="sm:col-span-2 lg:col-span-3"><dt class="text-[11px] text-slate-500">Registered Address</dt><dd class="mt-0.5 font-medium text-slate-800">{{ b.address || '-' }}</dd></div>
              <div class="sm:col-span-2 lg:col-span-3"><dt class="text-[11px] text-slate-500">Blacklist Reason</dt><dd class="mt-0.5 font-medium text-slate-900 whitespace-pre-line">{{ b.reason }}</dd></div>
            </dl>
          </div>

          @if (!b.isActive) {
            <div class="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2 text-xs">
              <h3 class="text-xs font-bold uppercase tracking-wider text-emerald-800">Revocation Details</h3>
              <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
                <div><dt class="text-[11px] text-emerald-700">Revoked By</dt><dd class="mt-0.5 font-semibold text-emerald-950">{{ b.revokedByName || b.revokedBySsoId || '-' }}</dd></div>
                <div><dt class="text-[11px] text-emerald-700">Revoked On</dt><dd class="mt-0.5 font-semibold text-emerald-950 tabular-nums">{{ formatTime(b.revokedAt) }}</dd></div>
                <div class="sm:col-span-2"><dt class="text-[11px] text-emerald-700">Revoke Reason</dt><dd class="mt-0.5 font-medium text-emerald-950 whitespace-pre-line">{{ b.revokeReason || '-' }}</dd></div>
              </dl>
            </div>
          }

          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-600">
                Organisation EOI Applications ({{ detail.applications.length }})
              </h3>
              @if (detail.heldApplications > 0) {
                <span class="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                  {{ detail.heldApplications }} currently on hold
                </span>
              }
            </div>
            @if (detail.applications.length === 0) {
              <p class="p-4 rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                No EOI applications found for this organisation.
              </p>
            } @else {
              <app-table
                [columns]="appColumns"
                [data]="detail.applications"
                [customTemplates]="{ app: appColTpl, hold: holdColTpl, fees: feesColTpl }"
              />
              <ng-template #appColTpl let-app>
                <span class="block text-xs font-semibold text-slate-900 tabular-nums">{{ app.applicationNo }}</span>
                <span class="block text-[11px] text-slate-500 tabular-nums">{{ app.eoiRefNo }}</span>
              </ng-template>
              <ng-template #holdColTpl let-app>
                @let badge = holdBadge(app.state);
                <app-status-badge [variant]="badge.variant">{{ badge.label }}</app-status-badge>
                @if (app.missedPublishedResult) {
                  <span class="block mt-1 text-[10.5px] text-amber-700">Missed published result</span>
                }
              </ng-template>
              <ng-template #feesColTpl let-app>
                <span class="block text-[11px] text-slate-700">Process Fee: {{ app.processFeeRefund }}</span>
                <span class="block text-[11px] text-slate-700">Bid Security: {{ app.emdRefund }}</span>
              </ng-template>
            }
          </div>
        </div>
      }

      <div modalFooter class="flex items-center justify-between gap-2 w-full">
        <div>
          @if (detailRecord()?.blacklist; as b) {
            @if (b.isActive && canRevokePermission()) {
              @let check = revokeEligibility(b);
              <button
                appButton
                variant="outline"
                size="sm"
                type="button"
                [disabled]="!check.allowed"
                [title]="check.allowed ? 'Revoke blacklisting' : (check.reason || 'Cannot revoke')"
                (click)="openRevokeFromDetail(b)"
              >
                <app-icon name="shield-check" size="sm" />
                <span>Revoke Blacklist</span>
              </button>
            }
          }
        </div>
        <button appButton variant="outline" size="sm" type="button" (click)="closeDetail()">Close</button>
      </div>
      </app-modal>
    }

    <!-- REVOKE MODAL (POST /api/master/blacklists/{id}/revoke) -->
    @if (revokingRecord(); as target) {
      <app-modal
        title="Revoke Blacklisting"
        subtitle="Revoking lifts the block and releases held applications (applications with refunded fees remain closed)."
        size="md"
        [showClose]="false"
        (close)="closeRevokeModal()"
      >
        <div class="space-y-4">
          @if (revokeError()) {
            <div class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">
              {{ revokeError() }}
            </div>
          }

          <div class="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
            <p class="font-semibold text-slate-900">{{ target.organisationName }}</p>
            <p class="text-slate-600 tabular-nums">PAN: {{ target.pan }} &middot; SSO: {{ target.ssoid }}</p>
            <p class="text-slate-600">Blocked by {{ target.blockedByName || target.blockedBySsoId }} on {{ formatTime(target.blockedAt) }}</p>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <label class="block text-xs font-semibold text-slate-700">
                Revoke Reason <span class="text-rose-600">*</span>
              </label>
              <span class="text-[11px] text-slate-400 tabular-nums">
                {{ revokeReason().trim().length }} / {{ maxReasonLength() }}
              </span>
            </div>
            <textarea
              appInput
              rows="3"
              class="w-full"
              [attr.maxlength]="maxReasonLength()"
              placeholder="Enter reason for revoking this blacklisting..."
              [value]="revokeReason()"
              [disabled]="submittingRevoke()"
              (input)="revokeReason.set($any($event.target).value)"
            ></textarea>
            @if (revokeReasonError()) {
              <p class="text-[11px] text-rose-600">{{ revokeReasonError() }}</p>
            }
          </div>
        </div>

      <div modalFooter class="flex items-center justify-end gap-2">
        <button appButton variant="outline" size="sm" type="button" [disabled]="submittingRevoke()" (click)="closeRevokeModal()">
          Cancel
        </button>
        <button
          appButton
          variant="primary"
          size="sm"
          type="button"
          [loading]="submittingRevoke()"
          [disabled]="submittingRevoke() || !!revokeReasonError()"
          (click)="submitRevoke()"
        >
          <app-icon name="shield-check" size="sm" />
          <span>Confirm Revoke</span>
        </button>
      </div>
      </app-modal>
    }
  `
})
export class BlacklistPageComponent implements OnInit {
  private readonly api = inject(BlacklistService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly records = signal<BlacklistRecord[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly searchQuery = signal('');
  readonly statusFilter = signal<string>('ALL');
  readonly isRevokeView = signal(false);

  readonly formSchema = signal<BlacklistFormSchema | null>(null);

  // Add Blacklist modal state
  readonly addModalOpen = signal(false);
  readonly panInput = signal('');
  readonly searchingPan = signal(false);
  readonly searchResult = signal<BlacklistSearchResult | null>(null);
  readonly reasonInput = signal('');
  readonly submittingAdd = signal(false);
  readonly addError = signal('');

  // Detail modal state
  readonly detailModalOpen = signal(false);
  readonly loadingDetail = signal(false);
  readonly detailError = signal('');
  readonly detailRecord = signal<BlacklistMasterDetail | null>(null);

  // Revoke modal state
  readonly revokingRecord = signal<BlacklistRecord | null>(null);
  readonly revokeReason = signal('');
  readonly submittingRevoke = signal(false);
  readonly revokeError = signal('');

  readonly canCreate = computed(() => this.tableAccess.can('Blacklists', 'POST'));
  readonly canRevokePermission = computed(() => this.tableAccess.can('BlacklistRevoke', 'POST'));

  readonly panField = computed(() => this.formSchema()?.fields.find(f => f.key === 'pan') ?? null);
  readonly reasonField = computed(() => this.formSchema()?.fields.find(f => f.key === 'reason') ?? null);
  readonly previewFields = computed<readonly BlacklistFormField[]>(() => {
    const schemaFields = this.formSchema()?.fields.filter(f => f.readOnly) ?? [];
    return schemaFields.length > 0 ? schemaFields : DEFAULT_PREVIEW_FIELDS;
  });
  readonly minReasonLength = computed(() => this.reasonField()?.minLength ?? DEFAULT_MIN_REASON);
  readonly maxReasonLength = computed(() => this.reasonField()?.maxLength ?? DEFAULT_MAX_REASON);

  readonly panError = computed(() => (this.panInput().trim() ? validatePan(this.panInput()) : null));
  readonly reasonError = computed(() =>
    this.reasonInput().trim() ? validateReason(this.reasonInput(), this.minReasonLength(), this.maxReasonLength()) : null
  );
  readonly canSubmitAdd = computed(() => {
    const found = this.searchResult();
    if (!found || found.alreadyBlacklisted || this.submittingAdd()) return false;
    return !validateReason(this.reasonInput(), this.minReasonLength(), this.maxReasonLength());
  });
  readonly revokeReasonError = computed(() =>
    this.revokeReason().trim() ? validateReason(this.revokeReason(), this.minReasonLength(), this.maxReasonLength()) : null
  );

  readonly statusOptions = computed<StatusFilterOption[]>(() => {
    const all = this.records();
    const active = all.filter(r => r.isActive).length;
    const revoked = all.length - active;
    return [
      { value: 'ALL', label: 'All', count: all.length },
      { value: 'ACTIVE', label: 'Blacklisted', count: active },
      { value: 'REVOKED', label: 'Revoked', count: revoked }
    ];
  });

  readonly filteredRecords = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();
    return this.records().filter(r => {
      if (status === 'ACTIVE' && !r.isActive) return false;
      if (status === 'REVOKED' && r.isActive) return false;
      if (!q) return true;
      return [r.pan, r.ssoid, r.name, r.organisationName, r.reason].some(v => (v ?? '').toLowerCase().includes(q));
    });
  });

  protected readonly listColumns: TableColumn<BlacklistRecord>[] = [
    { key: '$index', label: '#', type: 'number', align: 'center', width: 'w-12' },
    { key: 'organisation', label: 'Organisation / PAN / SSO', type: 'custom', width: 'min-w-[240px]' },
    { key: 'name', label: 'Account Name', width: 'min-w-[140px]' },
    { key: 'reason', label: 'Reason', width: 'min-w-[200px]' },
    { key: 'blocked', label: 'Blocked By / On', type: 'custom', width: 'min-w-[160px]' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center', width: 'w-32' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-36' }
  ];

  protected readonly appColumns: TableColumn<BlacklistApplicationRow>[] = [
    { key: '$index', label: '#', type: 'number', align: 'center', width: 'w-10' },
    { key: 'app', label: 'Application / EOI Ref', type: 'custom', width: 'min-w-[180px]' },
    { key: 'schemeName', label: 'Scheme', width: 'min-w-[160px]' },
    { key: 'status', label: 'Status', width: 'w-28' },
    { key: 'hold', label: 'Hold State', type: 'custom', align: 'center', width: 'w-36' },
    { key: 'fees', label: 'Fee Refunds', type: 'custom', width: 'min-w-[160px]' }
  ];

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const revokeTab = params.get('tab') === 'revoke';
      this.isRevokeView.set(revokeTab);
      this.statusFilter.set(revokeTab ? 'ACTIVE' : 'ALL');
    });
    this.loadRecords();
  }

  loadRecords(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        this.records.set(items);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const status = (err as { status?: number } | null)?.status;
        if (status === 404) {
          this.records.set([]);
          this.loadError.set('');
          return;
        }
        this.loadError.set(errorText(err, 'Could not load blacklist records.'));
      }
    });
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set(this.isRevokeView() ? 'ACTIVE' : 'ALL');
  }

  // ---- Add Blacklist flow -----------------------------------------------------------------------

  openAddModal(): void {
    if (this.canCreate() && !this.formSchema()) {
      this.api.getFormSchema().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(schema => this.formSchema.set(schema));
    }
    this.panInput.set('');
    this.searchResult.set(null);
    this.reasonInput.set('');
    this.addError.set('');
    this.addModalOpen.set(true);
    if (!this.formSchema()) {
      this.api.getFormSchema().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(schema => this.formSchema.set(schema));
    }
  }

  closeAddModal(): void {
    if (this.submittingAdd()) return;
    this.addModalOpen.set(false);
  }

  onPanInput(value: string): void {
    this.panInput.set(normalizePan(value));
    this.searchResult.set(null);
    this.addError.set('');
  }

  searchByPan(): void {
    const err = validatePan(this.panInput());
    if (err) {
      this.addError.set(err);
      return;
    }
    this.searchingPan.set(true);
    this.addError.set('');
    this.searchResult.set(null);
    this.api.searchPan(this.panInput()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.searchingPan.set(false);
        this.searchResult.set(result);
      },
      error: (e: unknown) => {
        this.searchingPan.set(false);
        this.addError.set(errorText(e, 'No submitted OTR was found for this PAN.'));
      }
    });
  }

  submitAdd(): void {
    const found = this.searchResult();
    if (!found || found.alreadyBlacklisted || this.submittingAdd()) return;
    const reasonErr = validateReason(this.reasonInput(), this.minReasonLength(), this.maxReasonLength());
    if (reasonErr) {
      this.addError.set(reasonErr);
      return;
    }
    this.submittingAdd.set(true);
    this.addError.set('');
    this.api.create(found.pan, this.reasonInput()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => {
        this.submittingAdd.set(false);
        this.addModalOpen.set(false);
        this.notifications.success(`${created.organisationName} (${created.pan}) has been blacklisted.`);
        this.loadRecords();
      },
      error: (e: unknown) => {
        this.submittingAdd.set(false);
        this.addError.set(errorText(e, 'Could not blacklist this organisation.'));
      }
    });
  }

  // ---- Detail flow ------------------------------------------------------------------------------

  openDetail(record: BlacklistRecord): void {
    this.detailModalOpen.set(true);
    this.loadingDetail.set(true);
    this.detailError.set('');
    this.detailRecord.set(null);
    this.api.getById(record.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => {
        this.loadingDetail.set(false);
        this.detailRecord.set(detail);
      },
      error: (e: unknown) => {
        this.loadingDetail.set(false);
        this.detailError.set(errorText(e, 'Could not load blacklist details.'));
      }
    });
  }

  closeDetail(): void {
    this.detailModalOpen.set(false);
    this.detailRecord.set(null);
  }

  // ---- Revoke flow ------------------------------------------------------------------------------

  revokeEligibility(record: BlacklistRecord) {
    return canRevokeRecord(record, this.canRevokePermission());
  }

  openRevokeModal(record: BlacklistRecord): void {
    const check = this.revokeEligibility(record);
    if (!check.allowed) {
      this.notifications.warning(check.reason || 'You cannot revoke this blacklisting.');
      return;
    }
    this.revokingRecord.set(record);
    this.revokeReason.set('');
    this.revokeError.set('');
  }

  openRevokeFromDetail(record: BlacklistRecord): void {
    this.closeDetail();
    this.openRevokeModal(record);
  }

  closeRevokeModal(): void {
    if (this.submittingRevoke()) return;
    this.revokingRecord.set(null);
  }

  submitRevoke(): void {
    const target = this.revokingRecord();
    if (!target || this.submittingRevoke()) return;
    const err = validateReason(this.revokeReason(), this.minReasonLength(), this.maxReasonLength());
    if (err) {
      this.revokeError.set(err);
      return;
    }
    this.submittingRevoke.set(true);
    this.revokeError.set('');
    this.api.revoke(target.id, this.revokeReason()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.submittingRevoke.set(false);
        this.revokingRecord.set(null);
        this.notifications.success(`Blacklisting revoked for ${updated.organisationName} (${updated.pan}).`);
        this.loadRecords();
      },
      error: (e: unknown) => {
        this.submittingRevoke.set(false);
        this.revokeError.set(errorText(e, 'Could not revoke this blacklisting.'));
      }
    });
  }

  protected previewValue(field: BlacklistFormField, result: BlacklistSearchResult): string {
    return previewValueForField(field, result);
  }

  protected holdBadge(state: string) {
    return applicationHoldBadge(state);
  }

  protected formatTime(value: string | null | undefined): string {
    return value ? formatDateTime(value) || value : '-';
  }
}
