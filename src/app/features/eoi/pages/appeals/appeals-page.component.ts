import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  MasterFilterConfig,
  SkeletonComponent,
  StatusBadgeComponent,
  StatusFilterOption,
  SubPageComponent,
  TableColumn, DateInputComponent } from '../../../../shared';
import { ApiError } from '../../../../core/http/api-error';
import { NotificationService } from '../../../../core/services/notification.service';
import { DataEngineService } from '../../../../core/services/data-engine.service';
import type { GradingMasterItem } from '../../../../core/models/admin-masters.model';
import { AppealScope, AppealsService } from './appeals.service';
import {
  APPEAL_STATUSES,
  APPEAL_STATUS_BADGE,
  AppealRow,
  EoiAppeal,
  EoiAppealDocument,
  appealStatusLabel,
  fileSize,
  istDate,
  toAppealRows,
  windowError
} from './appeals.util';

type ActionKind = 'accept' | 'reject' | 'window' | 'redecide';

/**
 * EOI appeals, the department's side, on the backend's appeal endpoints:
 * - `/admin/appeals`: the Appeal Authority's list of every appeal (accept / reject);
 * - `/admin/appeals?eoiId=7`: the committee's appeals of one EOI (the approver sets the response window and re-decides).
 * Each appeal says which of its buttons the signed-in user may use (canAuthorityDecide, canSetWindow, canRedecide), so
 * nothing about roles is decided here.
 */
@Component({
  selector: 'app-appeals-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateInputComponent, 
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    DropdownComponent,
    IconComponent,
    InputDirective,
    ListPageComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    SubPageComponent
  ],
  template: `
    @if (selected(); as appeal) {
      <app-sub-page
        title="Appeal Details"
        [subtitle]="appeal.applicationNo + ' · ' + (appeal.organisationName || '')"
        backLabel="Back to Appeals"
        (back)="closeDetail()"
      >
        <div headerActions class="flex flex-wrap items-center gap-2">
          @if (appeal.canAuthorityDecide) {
            <button appButton size="sm" variant="outline" type="button" [disabled]="busy()" (click)="openAction('reject')">Reject</button>
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="openAction('accept')">Accept</button>
          }
          @if (appeal.canSetWindow) {
            <button appButton size="sm" variant="outline" type="button" [disabled]="busy()" (click)="openAction('window')">
              {{ appeal.windowStart ? 'Extend Response Window' : 'Set Response Window' }}
            </button>
          }
          @if (appeal.canRedecide) {
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="openAction('redecide')">Re-decide</button>
          }
        </div>

        @if (detailLoading()) {
          <app-skeleton shape="detail" [sections]="2" label="Loading the appeal" />
        } @else {
          <div class="space-y-6">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
              <app-detail-field label="Status">
                <app-status-badge [variant]="badge(appeal.status)">{{ label(appeal.status) }}</app-status-badge>
              </app-detail-field>
              <app-detail-field label="EOI Reference No." [value]="appeal.refNo" />
              <app-detail-field label="Scheme" [value]="appeal.schemeName" />
              <app-detail-field label="Application No." [value]="appeal.applicationNo" />
              <app-detail-field label="Organisation" [value]="appeal.organisationName || '-'" />
              <app-detail-field label="Submitted On" [value]="(appeal.submittedAt | date: 'dd/MM/yyyy hh:mm a') || '-'" />
              <app-detail-field label="Result Appealed" [value]="appeal.resultAtAppeal + (appeal.gradeAtAppeal ? ' (Grade ' + appeal.gradeAtAppeal + ')' : '')" />
              @if (appeal.remarksAtAppeal) {
                <app-detail-field label="Remarks on the Result" [value]="appeal.remarksAtAppeal" [span]="2" />
              }
              <app-detail-field label="Reason for Appeal" [span]="3">
                <p class="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">{{ appeal.reason }}</p>
              </app-detail-field>
            </div>

            @if (appeal.authorityAt) {
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 pt-5 border-t border-slate-100">
                <app-detail-field label="Appeal Authority" [value]="appeal.authorityBy || '-'" />
                <app-detail-field label="Decided On" [value]="(appeal.authorityAt | date: 'dd/MM/yyyy hh:mm a') || '-'" />
                <app-detail-field label="Authority Remark" [value]="appeal.authorityRemark || '-'" />
              </div>
            }

            @if (appeal.windowStart) {
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 pt-5 border-t border-slate-100">
                <app-detail-field
                  label="Response Window"
                  [value]="(appeal.windowStart | date: 'dd/MM/yyyy') + ' to ' + (appeal.windowEnd | date: 'dd/MM/yyyy') + (appeal.windowExtended ? ' (extended)' : '')"
                />
                <app-detail-field label="Documents Requested" [value]="appeal.requestedDocuments.join(', ') || '-'" [span]="2" />
                @if (appeal.windowComment) {
                  <app-detail-field label="Committee Comment" [value]="appeal.windowComment" [span]="3" />
                }
                @if (appeal.responseSubmittedAt) {
                  <app-detail-field label="Applicant's Response" [span]="3">
                    <p class="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">{{ appeal.responseText || '-' }}</p>
                    <p class="mt-1 text-xs text-slate-500">Sent on {{ appeal.responseSubmittedAt | date: 'dd/MM/yyyy hh:mm a' }}</p>
                  </app-detail-field>
                }
              </div>
            }

            @if (appeal.redecidedAt) {
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 pt-5 border-t border-slate-100">
                <app-detail-field label="Re-decision" [value]="(appeal.redecidedStatus || '-') + (appeal.redecidedGrade ? ' (Grade ' + appeal.redecidedGrade + ')' : '')" />
                <app-detail-field label="Outcome" [value]="appeal.outcome || '-'" />
                <app-detail-field label="Re-decided On" [value]="(appeal.redecidedAt | date: 'dd/MM/yyyy hh:mm a') || '-'" />
                @if (appeal.redecidedRemark) {
                  <app-detail-field label="Re-decision Remark" [value]="appeal.redecidedRemark" [span]="3" />
                }
              </div>
            }

            <div class="pt-5 border-t border-slate-100">
              <h3 class="mb-3 text-sm font-semibold text-slate-800">Documents ({{ appeal.documents.length }})</h3>
              @if (appeal.documents.length === 0) {
                <p class="text-xs text-slate-500">No documents were attached.</p>
              } @else {
                <div class="rounded-lg border border-[#EADCE2] divide-y divide-[#EADCE2]">
                  @for (doc of appeal.documents; track doc.id) {
                    <div class="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div class="min-w-0">
                        <p class="text-[13px] font-medium text-slate-800 truncate">{{ doc.title || doc.fileName }}</p>
                        <p class="text-[11px] text-slate-500">
                          {{ doc.stage }} · {{ doc.fileName }} {{ size(doc.sizeBytes) ? '· ' + size(doc.sizeBytes) : '' }}
                        </p>
                      </div>
                      <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View document" (click)="viewDocument(appeal, doc)">
                        <app-icon name="eye" size="sm" />
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }
      </app-sub-page>
    } @else {
      <app-list-page
        [title]="scope().kind === 'committee' ? 'EOI Appeals' : 'Appeals'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'EOI Management' }, { label: 'Appeals' }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search application no., organisation, EOI ref no..."
        [showStatusFilter]="true"
        [statusOptions]="statusOptions"
        [(status)]="status"
        [columns]="columns"
        [data]="visibleRows()"
        [loading]="loading()"
        itemUnit="appeals"
        [emptyMessage]="loadError() || 'No appeals found.'"
        [customTemplates]="{ status: statusTpl, submittedAt: dateTpl, action: actionTpl }"
        (resetFilters)="resetFilters()"
      />
    }

    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row.status)">{{ row.statusLabel }}</app-status-badge>
    </ng-template>
    <ng-template #dateTpl let-row>
      <span class="whitespace-nowrap text-[12.5px] text-slate-700">{{ row.submittedAt | date: 'dd/MM/yyyy' }}</span>
    </ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View appeal" (click)="open(row)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>

    <!-- Accept / reject / response window / re-decide -->
    <app-action-modal
      [isOpen]="action() !== null"
      [title]="actionTitle()"
      [description]="actionDescription()"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      [primaryLabel]="actionPrimaryLabel()"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[540px]"
      (primaryAction)="submitAction()"
      (secondaryAction)="closeAction()"
      (close)="closeAction()"
    >
      <div class="mt-4 space-y-4 text-left text-[13px]">
        @switch (action()) {
          @case ('window') {
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block mb-1 font-semibold text-slate-700" for="appeal-start">Start date*</label>
                <app-date-input inputId="appeal-start" class="w-full" [disabled]="!!selected()?.windowStart" [(ngModel)]="windowForm.start" />
              </div>
              <div>
                <label class="block mb-1 font-semibold text-slate-700" for="appeal-end">End date*</label>
                <app-date-input inputId="appeal-end" class="w-full" [(ngModel)]="windowForm.end" />
              </div>
            </div>
            @if (!selected()?.windowStart) {
              <div>
                <label class="block mb-1 font-semibold text-slate-700" for="appeal-docs">Documents to ask for</label>
                <textarea appInput id="appeal-docs" rows="3" class="w-full" placeholder="One document per line" [(ngModel)]="windowForm.documents"></textarea>
              </div>
              <div>
                <label class="block mb-1 font-semibold text-slate-700" for="appeal-comment">Comment to the applicant</label>
                <textarea appInput id="appeal-comment" rows="3" class="w-full" [(ngModel)]="windowForm.comment"></textarea>
              </div>
            } @else {
              <p class="text-xs text-slate-500">The window can be extended once; only its end date changes.</p>
            }
          }
          @case ('redecide') {
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="appeal-decision">Decision*</label>
              <app-dropdown
                inputId="appeal-decision"
                [options]="decisionOptions"
                [(value)]="redecideForm.decision"
                placeholder="Select decision"
              />
            </div>
            @if (redecideForm.decision === 'Approved') {
              <div>
                <label class="block mb-1 font-semibold text-slate-700" for="appeal-grade">Grade</label>
                @if (gradeOptions().length > 0) {
                  <app-dropdown inputId="appeal-grade" [options]="gradeOptions()" [(value)]="redecideForm.grade" placeholder="Select grade" />
                } @else {
                  <input appInput id="appeal-grade" class="w-full" [(ngModel)]="redecideForm.grade" placeholder="Grade" />
                }
              </div>
            }
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="appeal-redecide-remark">
                Remark@if (redecideForm.decision === 'Rejected') {<span class="text-rose-600 font-bold ml-0.5">*</span>}
              </label>
              <textarea appInput id="appeal-redecide-remark" rows="3" class="w-full" [(ngModel)]="redecideForm.remark"></textarea>
            </div>
            <p class="text-xs text-slate-500">
              A changed result reaches the applicant only when its supplementary result order is published.
            </p>
          }
          @default {
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="appeal-remark">Remark@if (action() === 'reject') {<span class="text-rose-600 font-bold ml-0.5">*</span>}</label>
              <textarea appInput id="appeal-remark" rows="4" class="w-full" [(ngModel)]="remark"></textarea>
            </div>
          }
        }
        @if (actionError()) {
          <p class="text-xs font-medium text-rose-700" role="alert">{{ actionError() }}</p>
        }
      </div>
    </app-action-modal>
  `
})
export class AppealsPageComponent {
  private readonly service = inject(AppealsService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dataEngine = inject(DataEngineService);

  /** `?eoiId=` opens the committee's appeals of that EOI; without it, the Appeal Authority's list. */
  readonly scope = signal<AppealScope>({ kind: 'authority' });

  readonly rows = signal<AppealRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly searchQuery = signal('');
  readonly status = signal('ALL');
  readonly statusOptions: StatusFilterOption[] = [
    { value: 'ALL', label: 'All Status' },
    ...APPEAL_STATUSES.map(s => ({ value: s.value, label: s.label }))
  ];
  readonly filters: MasterFilterConfig[] = [];

  readonly selected = signal<EoiAppeal | null>(null);
  readonly detailLoading = signal(false);

  readonly action = signal<ActionKind | null>(null);
  readonly busy = signal(false);
  readonly actionError = signal('');
  remark = '';
  windowForm = { start: '', end: '', documents: '', comment: '' };
  redecideForm: { decision: string; grade: string; remark: string } = { decision: '', grade: '', remark: '' };
  readonly decisionOptions = [
    { value: 'Approved', label: 'Approve' },
    { value: 'Rejected', label: 'Reject' }
  ];
  private readonly grades = signal<GradingMasterItem[]>([]);
  readonly gradeOptions = computed(() => {
    const scheme = (this.selected()?.schemeName ?? '').trim().toLowerCase();
    const active = this.grades().filter(g => g.status !== 'Inactive');
    const forScheme = active.filter(g => (g.schemeName ?? '').trim().toLowerCase() === scheme);
    const list = forScheme.length > 0 ? forScheme : active.filter(g => !g.schemeName);
    return Array.from(new Set(list.map(g => g.grade).filter(Boolean))).map(g => ({ value: g, label: g }));
  });

  readonly columns: TableColumn<AppealRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'applicationNo', label: 'Application No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'organisationName', label: 'Organisation', cellClass: 'min-w-[180px]' },
    { key: 'refNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'resultAtAppeal', label: 'Result Appealed', align: 'center' },
    { key: 'submittedAt', label: 'Submitted On', type: 'custom', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px whitespace-nowrap' }
  ];

  readonly visibleRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.status();
    return this.rows()
      .filter(r => status === 'ALL' || r.status === status)
      .filter(r => !q || [r.applicationNo, r.organisationName ?? '', r.refNo, r.schemeName].some(v => v.toLowerCase().includes(q)))
      .map((r, i) => ({ ...r, sNo: i + 1 }));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const eoiId = Number(params.get('eoiId'));
      this.scope.set(Number.isInteger(eoiId) && eoiId > 0 ? { kind: 'committee', eoiId } : { kind: 'authority' });
      this.load();
      const appealId = Number(params.get('appealId'));
      if (Number.isInteger(appealId) && appealId > 0) this.openById(appealId);
      else this.selected.set(null);
    });
  }

  label(status: string): string {
    return appealStatusLabel(status);
  }

  badge(status: string) {
    return APPEAL_STATUS_BADGE[appealStatusLabel(status)] ?? 'neutral';
  }

  size(bytes: number): string {
    return fileSize(bytes);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.status.set('ALL');
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service
      .listAll(this.scope(), {})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: items => {
          this.rows.set(toAppealRows(items));
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.loadError.set(err instanceof ApiError ? err.message : 'The appeals could not be loaded.');
          this.loading.set(false);
        }
      });
  }

  /** Opens an appeal (kept in the URL, so a reload shows it again) and reads its latest state. */
  open(row: EoiAppeal): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { appealId: row.id }, queryParamsHandling: 'merge' });
  }

  closeDetail(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { appealId: null }, queryParamsHandling: 'merge' });
  }

  private openById(appealId: number): void {
    const known = this.rows().find(r => r.id === appealId) ?? null;
    if (known) this.selected.set(known);
    this.detailLoading.set(!known);
    this.service
      .get(this.scope(), appealId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: appeal => {
          this.detailLoading.set(false);
          if (appeal) this.selected.set(appeal);
        },
        error: () => {
          this.detailLoading.set(false);
          if (!known) this.closeDetail();
        }
      });
  }

  viewDocument(appeal: EoiAppeal, doc: EoiAppealDocument): void {
    this.service
      .document(this.scope(), appeal.id, doc.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(blob => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      });
  }

  // ---- actions -------------------------------------------------------------------------------

  openAction(kind: ActionKind): void {
    const appeal = this.selected();
    if (!appeal) return;
    this.actionError.set('');
    this.remark = '';
    if (kind === 'window') {
      this.windowForm = {
        start: appeal.windowStart ?? istDate(0),
        end: appeal.windowEnd ?? istDate(6),
        documents: '',
        comment: ''
      };
    }
    if (kind === 'redecide') {
      this.redecideForm = { decision: '', grade: appeal.gradeAtAppeal ?? '', remark: '' };
      if (this.grades().length === 0) this.loadGrades();
    }
    this.action.set(kind);
  }

  closeAction(): void {
    if (this.busy()) return;
    this.action.set(null);
  }

  readonly actionTitle = computed(() => {
    switch (this.action()) {
      case 'accept':
        return 'Accept Appeal';
      case 'reject':
        return 'Reject Appeal';
      case 'window':
        return this.selected()?.windowStart ? 'Extend Response Window' : 'Set Response Window';
      case 'redecide':
        return 'Re-decide Application';
      default:
        return '';
    }
  });

  readonly actionDescription = computed(() => {
    switch (this.action()) {
      case 'accept':
        return 'The committee approver then gives the applicant a window to respond.';
      case 'reject':
        return 'The published result stands. A remark is required.';
      case 'window':
        return 'The applicant can upload the asked documents and respond until the end date (at most 15 days).';
      case 'redecide':
        return 'Decide the application again after the applicant\'s response.';
      default:
        return '';
    }
  });

  readonly actionPrimaryLabel = computed(() => {
    switch (this.action()) {
      case 'accept':
        return 'Accept';
      case 'reject':
        return 'Reject';
      case 'window':
        return 'Save Window';
      case 'redecide':
        return 'Save Decision';
      default:
        return 'Save';
    }
  });

  submitAction(): void {
    const appeal = this.selected();
    const kind = this.action();
    if (!appeal || !kind || this.busy()) return;
    const scope = this.scope();
    const eoiId = scope.kind === 'committee' ? scope.eoiId : appeal.eoiId;

    let call$;
    switch (kind) {
      case 'accept':
        call$ = this.service.accept(appeal.id, this.remark);
        break;
      case 'reject':
        if (!this.remark.trim()) return this.actionError.set('Enter the reason for rejecting the appeal.');
        call$ = this.service.reject(appeal.id, this.remark);
        break;
      case 'window': {
        const error = windowError(this.windowForm.start, this.windowForm.end);
        if (error) return this.actionError.set(error);
        const documents = this.windowForm.documents.split('\n').map(d => d.trim()).filter(Boolean);
        call$ = this.service.setWindow(eoiId, appeal.id, { ...this.windowForm, documents });
        break;
      }
      case 'redecide': {
        const decision = this.redecideForm.decision;
        if (decision !== 'Approved' && decision !== 'Rejected') return this.actionError.set('Choose the decision.');
        if (decision === 'Rejected' && !this.redecideForm.remark.trim()) return this.actionError.set('Enter the reason for rejecting.');
        call$ = this.service.redecide(eoiId, appeal.id, { decision, grade: this.redecideForm.grade, remark: this.redecideForm.remark });
        break;
      }
    }

    this.busy.set(true);
    this.actionError.set('');
    call$
      .pipe(
        catchError((err: unknown) => {
          this.actionError.set(err instanceof ApiError ? err.message : 'The change could not be saved.');
          return of(undefined);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(result => {
        this.busy.set(false);
        if (result === undefined) return;
        this.action.set(null);
        this.notifications.success('Appeal updated.');
        // Show the backend's latest state (its buttons change with it) and refresh the list.
        this.openById(appeal.id);
        this.load();
      });
  }

  private loadGrades(): void {
    this.dataEngine
      .for<GradingMasterItem>('GRADING_MASTERS')
      .getAll()
      .pipe(
        catchError(() => of([] as GradingMasterItem[])),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(list => this.grades.set(list));
  }
}
