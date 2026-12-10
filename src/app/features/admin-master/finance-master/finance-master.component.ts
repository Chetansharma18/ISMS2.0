import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  BadgeVariant,
  ButtonComponent,
  DropdownComponent,
  FilterTab,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  ModalComponent,
  StatusBadgeComponent,
  SwitchComponent,
  TableColumn,
  TableComponent
} from '../../../shared';
import { NotificationService } from '../../../core/services/notification.service';
import { errorText } from '../../eoi/components/scheme-form/eoi-apply.util';
import { FinanceApiService } from './finance-api.service';
import type {
  CourseFinance, FinanceEntry, FinanceFilterOption, FinanceForm, FinanceHistory, FinanceStatus, FinanceType, FinanceTypeCode, SchemeFinance
} from './finance.models';
import {
  CourseFinanceForm, FINANCE_STATUS_BADGE, SchemeFinanceForm, categoriesOf, courseFacts, courseFormErrors, coursePreview, dmy, dmyTime, fieldOf,
  fitModes, inr, newCourseForm, newSchemeForm, schemeFormErrors, toCourseForm, toCourseRequest, toSchemeForm, toSchemeRequest, validity
} from './finance.util';

type Row = SchemeFinance | CourseFinance;

/**
 * Finance Master: every money figure of the system in one place, one tab per finance type.
 *   Scheme Finance: the scheme's budget (signed IPAs are deducted from it) and a remark.
 *   Course Finance: per course in a scheme, trainees per batch, the modes priced (NR / R), class fee C and the hostel fee H
 *   of each residential category. Code, hours and days are read from Course Master.
 * Each row is the version in force; older versions are in its History. An approved version is never edited: Revise makes
 * a new version, approved by someone other than its preparer, in force from its approval. The EOI a version was published
 * with is recorded by the system. The types, form fields, rows and buttons come from the backend.
 */
@Component({
  selector: 'app-finance-master',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule, ListPageComponent, ButtonComponent, IconComponent, FilterTabsComponent, DropdownComponent, InputDirective, ModalComponent,
    StatusBadgeComponent, SwitchComponent, TableComponent
  ],
  template: `
    <app-list-page
      title="Finance Master"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Master' }, { label: 'Finance Master' }]"
      [(searchQuery)]="search"
      [searchPlaceholder]="type() === 'scheme' ? 'Search scheme or EOI Ref No...' : 'Search course, QP code, EOI or scheme...'"
      [columns]="type() === 'scheme' ? schemeColumns : courseColumns"
      [data]="filtered()"
      [loading]="loading()"
      [itemUnit]="type() === 'scheme' ? 'schemes' : 'courses'"
      [emptyMessage]="error() || 'No finance record yet.'"
      [customTemplates]="{ name: nameTemplate, money: moneyTemplate, batch: batchTemplate, version: versionTemplate, dates: datesTemplate, action: actionTemplate }"
    >
      @if (canAdd()) {
        <button headerActions appButton size="sm" type="button" (click)="openAdd()">
          <app-icon name="plus" size="sm" />
          <span>Add {{ typeLabel() }}</span>
        </button>
      }
      <div beforeTable class="space-y-3">
        @if (tabs().length) {
          <app-filter-tabs ariaLabel="Finance type" [options]="tabs()" [value]="type()" (valueChange)="chooseType($any($event))" />
        }
        <div class="flex flex-wrap items-center gap-3">
          @if (type() === 'course') {
            <app-dropdown class="w-80" size="sm" searchable clearable placeholder="All EOIs" ariaLabel="EOI"
              [options]="eoiOptions()" [value]="eoiFilter()" (valueChange)="eoiFilter.set($event); load()" />
          }
          <app-dropdown class="w-72" size="sm" searchable clearable placeholder="All schemes" ariaLabel="Scheme"
            [options]="schemeOptions()" [value]="schemeFilter()" (valueChange)="schemeFilter.set($event); load()" />
          <app-dropdown class="w-52" size="sm" clearable placeholder="All statuses" ariaLabel="Status"
            [options]="statusOptions" [value]="statusFilter()" (valueChange)="statusFilter.set($event); load()" />
          @if (typeDescription()) { <span class="text-xs text-slate-500">{{ typeDescription() }}</span> }
        </div>
      </div>
    </app-list-page>

    <ng-template #nameTemplate let-row>
      @if (type() === 'scheme') {
        <span class="block font-semibold text-slate-900">{{ row.schemeName }}</span>
        @if (row.remark) { <span class="block text-[11px] text-slate-600">{{ row.remark }}</span> }
        <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.eoiRefNo ? 'EOI ' + row.eoiRefNo : 'Not published with an EOI yet' }}</span>
      } @else {
        <span class="block font-semibold text-slate-900">{{ row.courseName }}</span>
        <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.courseCode }} · {{ row.sectorName }} · Cat. {{ row.courseCategory || '-' }} · {{ row.hoursLabel }}</span>
        <span class="block text-[11px] text-slate-600 tabular-nums">EOI {{ row.eoiRefNo }} · {{ row.schemeName }}</span>
      }
    </ng-template>
    <ng-template #moneyTemplate let-row>
      @if (type() === 'scheme') {
        <span class="block text-xs font-semibold tabular-nums">Rs {{ inr(row.budget) }}</span>
        @if (row.account; as a) {
          <span class="block text-[11px] text-slate-500 tabular-nums">Reserved {{ inr(a.reserved) }} · used {{ inr(a.used) }} · available {{ inr(a.available) }}</span>
        }
      } @else {
        <span class="block text-xs tabular-nums">C {{ inr(row.classFeeC) }}@for (h of row.hostels; track h.residentialCategory) { · H (R.Cat {{ h.residentialCategory }}) {{ inr(h.hostelFeeH) }} }</span>
        <span class="block text-[11px] text-slate-500 tabular-nums">
          @if (row.allowNonResidential) { NR batch {{ inr(row.costPerBatchNr) }} }
          @for (h of row.hostels; track h.residentialCategory; let first = $first) {
            {{ row.allowNonResidential || !first ? ' · ' : '' }}R-{{ h.residentialCategory }} batch {{ inr(h.costPerBatch) }}
          }
        </span>
      }
    </ng-template>
    <ng-template #batchTemplate let-row>
      <span class="block text-xs font-semibold tabular-nums">{{ row.batchSize }} trainees</span>
      <span class="block text-[11px] text-slate-500 tabular-nums">
        {{ row.allowNonResidential ? 'NR ' + (row.daysNonResidential ?? '-') + ' days' : '' }}{{ row.allowNonResidential && row.allowResidential ? ' · ' : '' }}{{ row.allowResidential ? 'R ' + (row.daysResidential ?? '-') + ' days' : '' }}
      </span>
    </ng-template>
    <ng-template #versionTemplate let-row>
      <app-status-badge [variant]="badgeOf(row.status)">{{ row.versionLabel }} {{ row.status }}</app-status-badge>
      @if (row.status !== 'Draft') { <span class="block text-[11px] text-slate-500 tabular-nums">In force {{ validity(row.effectiveFrom, row.effectiveTo) }}</span> }
      @if (row.pendingRevisionId) { <span class="block text-[11px] text-amber-700">Revision waiting for approval</span> }
      @if (row.blockers.length) { <span class="block text-[11px] text-amber-700">{{ row.blockers.join(' ') }}</span> }
    </ng-template>
    <ng-template #datesTemplate let-row>
      <span class="block text-[11px] text-slate-600 tabular-nums">Created {{ dmyTime(row.createdAt) }}</span>
      <span class="block text-[11px] text-slate-500 tabular-nums">Modified {{ row.updatedAt ? dmyTime(row.updatedAt) : '-' }}</span>
    </ng-template>
    <ng-template #actionTemplate let-row>
      <div class="flex items-center justify-center gap-1 flex-wrap">
        <button appButton variant="ghost" size="sm" iconOnly title="History" aria-label="History" [disabled]="busy()" (click)="openHistory(row)">
          <app-icon name="eye" size="sm" />
        </button>
        @if (row.actions.edit) { <button appButton variant="outline" size="sm" [disabled]="busy()" (click)="openEdit(row)">Edit</button> }
        @if (row.actions.approve) { <button appButton size="sm" [disabled]="busy()" (click)="approve(row)">Approve</button> }
        @if (row.actions.revise) { <button appButton variant="outline" size="sm" [disabled]="busy()" (click)="revise(row)">Revise</button> }
        @if (row.pendingRevisionId) { <button appButton variant="secondary" size="sm" [disabled]="busy()" (click)="openPending(row)">Open Revision</button> }
        @if (row.actions.delete) {
          <button appButton variant="ghost" size="sm" iconOnly title="Delete draft" aria-label="Delete draft" [disabled]="busy()" (click)="remove(row)">
            <app-icon name="trash" size="sm" />
          </button>
        }
      </div>
    </ng-template>

    @if (editing()) {
      <app-modal [title]="(editRow() ? 'Edit ' : 'Add ') + typeLabel() + (editRow() ? ' ' + editRow()!.versionLabel : '')"
        [subtitle]="editSubtitle()" size="lg" [scrollBody]="true" (close)="closeEdit()">
        @if (type() === 'scheme') {
          <div class="grid grid-cols-1 gap-4 text-sm">
            @if (!editRow()) {
              <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('schemeId', 'Scheme') }} *</span>
                <app-dropdown searchable placeholder="Choose the scheme" ariaLabel="Scheme" [options]="formSchemes()" [(value)]="schemeForm.schemeId" />
                @if (hint('schemeId'); as h) { <span class="block text-xs text-slate-500">{{ h }}</span> }
              </label>
            }
            <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('budget', 'Budget (Rs)') }} *</span>
              <input appInput type="number" min="0" inputmode="decimal" [(ngModel)]="schemeForm.budget" aria-label="Budget" />
              @if (schemeForm.budget) { <span class="block text-xs text-slate-600 tabular-nums">Rs {{ inr(+schemeForm.budget) }}</span> }
              @if (hint('budget'); as h) { <span class="block text-xs text-slate-500">{{ h }}</span> }
            </label>
            <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('remark', 'Remark') }}</span>
              <textarea appInput rows="3" maxlength="1000" [(ngModel)]="schemeForm.remark" aria-label="Remark"></textarea>
            </label>
          </div>
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            @if (!editRow()) {
              <label class="md:col-span-2 space-y-1"><span class="font-medium text-slate-700">{{ label('eoiId', 'EOI (published)') }} *</span>
                <app-dropdown searchable placeholder="Choose the published EOI" ariaLabel="EOI" [options]="formEois()"
                  [value]="courseForm.eoiId" (valueChange)="chooseCourseEoi($event)" />
                @if (hint('eoiId'); as h) { <span class="block text-xs text-slate-500">{{ h }}</span> }
              </label>
              <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('sectorId', 'Sector') }}</span>
                <app-dropdown searchable clearable placeholder="All sectors" ariaLabel="Sector" [options]="formSectors()"
                  [value]="sectorFilter()" (valueChange)="chooseSector($event)" />
                @if (hint('sectorId'); as h) { <span class="block text-xs text-slate-500">{{ h }}</span> }
              </label>
              <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('courseId', 'Course') }} *</span>
                <app-dropdown searchable placeholder="Choose the course" ariaLabel="Course"
                  [options]="sectorCourses()" [value]="courseForm.courseId" (valueChange)="chooseCourse($event)" />
                @if (hint('courseId'); as h) { <span class="block text-xs text-slate-500">{{ h }}</span> }
              </label>
            }
            @if (facts().info; as info) {
              <div class="md:col-span-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                <span class="font-semibold text-slate-700">{{ label('course', 'From Course Master') }}:</span>
                <span class="text-slate-700 tabular-nums"> {{ info }}</span>
              </div>
            }
            @if (courseReady()) {
              <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('batchSize', 'Trainees per batch') }} *</span>
                <input appInput type="number" min="1" max="100" inputmode="numeric" [(ngModel)]="courseForm.batchSize" aria-label="Trainees per batch" />
                @if (hint('batchSize'); as h) { <span class="block text-xs text-slate-500">{{ h }}</span> }
              </label>
              <label class="space-y-1"><span class="font-medium text-slate-700">{{ label('classFeeC', 'Class fee per trainee - C (Rs)') }} *</span>
                <input appInput type="number" min="0" inputmode="decimal" [(ngModel)]="courseForm.classFeeC" aria-label="Class fee C" />
              </label>
              <div class="space-y-1">
                <span class="block font-medium text-slate-700">{{ label('allowNonResidential', 'Non-residential (NR)') }}</span>
                <app-switch label="Non-residential priced" color="navy" [disabled]="!facts().nrOpen"
                  [checked]="courseForm.allowNonResidential" (toggled)="courseForm.allowNonResidential = $event" />
                <span class="block text-xs" [class.text-amber-700]="!facts().nrOpen" [class.text-slate-500]="facts().nrOpen">{{ facts().nrHint }}</span>
              </div>
              <div class="space-y-1">
                <span class="block font-medium text-slate-700">{{ label('allowResidential', 'Residential (R)') }}</span>
                <app-switch label="Residential priced" color="navy" [disabled]="!facts().rOpen"
                  [checked]="courseForm.allowResidential" (toggled)="courseForm.allowResidential = $event" />
                <span class="block text-xs" [class.text-amber-700]="!facts().rOpen" [class.text-slate-500]="facts().rOpen">{{ facts().rHint }}</span>
              </div>
              @if (courseForm.allowResidential) {
                <div class="md:col-span-2 space-y-2">
                  <span class="block font-medium text-slate-700">Residential categories and {{ label('hostels', 'hostel fee H') }} *</span>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    @for (h of courseForm.hostels; track h.residentialCategory) {
                      <div class="rounded-lg border border-slate-200 p-2.5 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-semibold text-slate-800">R.Cat {{ h.residentialCategory }}</span>
                          <app-switch [label]="'Price R.Cat ' + h.residentialCategory" color="navy" [checked]="h.priced" (toggled)="h.priced = $event" />
                        </div>
                        @if (h.priced) {
                          <input appInput size="sm" type="number" min="0" inputmode="decimal" placeholder="H (Rs)" [(ngModel)]="h.hostelFeeH"
                            [attr.aria-label]="'Hostel fee H of R.Cat ' + h.residentialCategory" />
                        } @else {
                          <span class="block text-xs text-slate-500">Not priced</span>
                        }
                      </div>
                    }
                  </div>
                  @if (hint('hostels'); as hh) { <span class="block text-xs text-slate-500">{{ hh }}</span> }
                </div>
              }
              <label class="md:col-span-2 space-y-1"><span class="font-medium text-slate-700">{{ label('remark', 'Remark') }}</span>
                <textarea appInput rows="2" maxlength="1000" [(ngModel)]="courseForm.remark" aria-label="Remark"></textarea>
              </label>
              <div class="md:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <span class="block font-semibold text-slate-700">T = C + H per trainee · cost per batch of {{ courseForm.batchSize || '-' }}</span>
                @for (p of preview(); track p.mode) {
                  <span class="block tabular-nums">{{ p.mode }}: T Rs {{ inr(p.t) }} · batch Rs {{ inr(p.batch) }}</span>
                } @empty { <span class="block text-slate-500">Enter trainees per batch and C (and H for each residential category).</span> }
              </div>
            } @else {
              <p class="md:col-span-2 m-0 text-xs text-slate-500">Choose the course (narrow the list by its sector): its hours and days come from Course Master.</p>
            }
          </div>
        }
        @if (formError()) { <p class="mt-3 mb-0 text-sm text-red-700" role="alert">{{ formError() }}</p> }
        <div modalFooter class="flex justify-end gap-2">
          <button appButton size="sm" type="button" [disabled]="busy() || (type() === 'course' && !courseReady())" (click)="saveEdit()">Save Draft</button>
        </div>
      </app-modal>
    }

    @if (history(); as h) {
      <app-modal [title]="typeLabel() + ' history'" [subtitle]="historyTitle()" size="xl" [scrollBody]="true" (close)="history.set(null)">
        <app-table [columns]="historyColumns" [data]="h.versions" [customTemplates]="{ hVersion: hVersionTemplate, hFigures: hFiguresTemplate }" />
        @if (h.entries.length) {
          <h3 class="mt-5 mb-2 text-sm font-semibold text-slate-800">Budget ledger</h3>
          <app-table [columns]="ledgerColumns" [data]="h.entries" />
        }
      </app-modal>
    }
    <ng-template #hVersionTemplate let-row>
      <app-status-badge [variant]="badgeOf(row.status)">{{ row.versionLabel }} {{ row.status }}</app-status-badge>
      @if (row.status !== 'Draft') { <span class="block text-[11px] text-slate-500 tabular-nums">{{ validity(row.effectiveFrom, row.effectiveTo) }}</span> }
      @if (row.eoiRefNo) { <span class="block text-[11px] text-slate-500 tabular-nums">EOI {{ row.eoiRefNo }}</span> }
    </ng-template>
    <ng-template #hFiguresTemplate let-row>
      @if (type() === 'scheme') {
        <span class="block text-xs tabular-nums">Budget Rs {{ inr(row.budget) }}</span>
      } @else {
        <span class="block text-xs tabular-nums">{{ row.batchSize }} per batch · C {{ inr(row.classFeeC) }}@for (x of row.hostels; track x.residentialCategory) { · H ({{ x.residentialCategory }}) {{ inr(x.hostelFeeH) }} } · NR {{ row.allowNonResidential ? 'yes' : 'no' }} / R {{ row.allowResidential ? 'yes' : 'no' }}</span>
      }
      @if (row.remark) { <span class="block text-[11px] text-slate-500">{{ row.remark }}</span> }
    </ng-template>
  `
})
export class FinanceMasterComponent implements OnInit {
  private readonly api = inject(FinanceApiService);
  private readonly notify = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly inr = inr;
  protected readonly validity = validity;
  protected readonly dmyTime = dmyTime;
  protected badgeOf(status: FinanceStatus): BadgeVariant {
    return FINANCE_STATUS_BADGE[status];
  }

  readonly types = signal<FinanceType[]>([]);
  readonly type = signal<FinanceTypeCode>(this.route.snapshot.queryParamMap.get('type') === 'course' ? 'course' : 'scheme');
  readonly rows = signal<Row[]>([]);
  readonly schemeOptions = signal<FinanceFilterOption[]>([]);
  readonly search = signal('');
  readonly schemeFilter = signal('');
  /** Course Finance only: the published EOI whose course fees are listed ('' = every EOI). */
  readonly eoiFilter = signal('');
  readonly eoiOptions = signal<FinanceFilterOption[]>([]);
  readonly statusFilter = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly tabs = computed<FilterTab<FinanceTypeCode>[]>(() => this.types().map(t => ({ id: t.code, label: t.label })));
  readonly currentType = computed(() => this.types().find(t => t.code === this.type()) ?? null);
  readonly typeLabel = computed(() => this.currentType()?.label ?? (this.type() === 'scheme' ? 'Scheme Finance' : 'Course Finance'));
  readonly typeDescription = computed(() => this.currentType()?.description ?? '');
  readonly canAdd = computed(() => !!this.currentType()?.actions.add);
  readonly statusOptions = [
    { value: 'Approved', label: 'Approved' },
    { value: 'Draft', label: 'Draft' },
    { value: 'Revision', label: 'Revision pending' }
  ];

  readonly schemeColumns: TableColumn<SchemeFinance>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'name', label: 'Scheme', type: 'custom', width: 'min-w-[260px]' },
    { key: 'money', label: 'Budget', type: 'custom', width: 'min-w-[240px]' },
    { key: 'version', label: 'Version', type: 'custom', width: 'min-w-[160px]' },
    { key: 'dates', label: 'Created / Modified', type: 'custom', width: 'min-w-[150px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];
  readonly courseColumns: TableColumn<CourseFinance>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'name', label: 'Course', type: 'custom', width: 'min-w-[260px]' },
    { key: 'batch', label: 'Batch and days', type: 'custom', width: 'min-w-[140px]' },
    { key: 'money', label: 'Fees (C, H) and cost per batch', type: 'custom', width: 'min-w-[260px]' },
    { key: 'version', label: 'Version', type: 'custom', width: 'min-w-[160px]' },
    { key: 'dates', label: 'Created / Modified', type: 'custom', width: 'min-w-[150px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];
  readonly historyColumns: TableColumn<Row>[] = [
    { key: 'hVersion', label: 'Version', type: 'custom', width: 'min-w-[170px]' },
    { key: 'hFigures', label: 'Figures', type: 'custom' },
    { key: 'preparedBy', label: 'Prepared by', format: (v, row) => `${v} (${dmyTime(String(row.updatedAt ?? row.createdAt))})` },
    { key: 'approvedBy', label: 'Approved by', format: (v, row) => (v ? `${v} (${dmyTime(String(row.approvedAt ?? ''))})` : '-') }
  ];
  readonly ledgerColumns: TableColumn<FinanceEntry>[] = [
    { key: 'at', label: 'Date', format: v => dmy(String(v)) },
    { key: 'kind', label: 'Entry' },
    { key: 'amount', label: 'Amount', align: 'right', format: v => inr(Number(v)) },
    { key: 'availableAfter', label: 'Available after', align: 'right', format: v => inr(Number(v)) },
    { key: 'reason', label: 'For' },
    { key: 'by', label: 'By' }
  ];

  readonly filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const list = this.rows();
    if (!q) return list;
    return list.filter(r => [r.schemeName, r.eoiRefNo ?? '', r.remark ?? '', 'courseName' in r ? r.courseName : '', 'courseCode' in r ? r.courseCode : '']
      .some(v => v.toLowerCase().includes(q)));
  });

  // ------------------------------------------------------------------ editing state
  readonly editing = signal(false);
  readonly editRow = signal<Row | null>(null);
  readonly formError = signal('');
  /** The backend's form of the open dialog: labels, hints, options and (Course Finance) the chosen course's facts. */
  readonly form = signal<FinanceForm | null>(null);
  readonly formSchemes = computed<FinanceFilterOption[]>(() => fieldOf(this.form(), 'schemeId')?.options ?? []);
  /** Published EOIs whose courses can be priced ("RefNo · scheme"). */
  readonly formEois = computed<FinanceFilterOption[]>(() => fieldOf(this.form(), 'eoiId')?.options ?? []);
  readonly formCourses = computed<FinanceFilterOption[]>(() => fieldOf(this.form(), 'courseId')?.options ?? []);
  readonly formSectors = computed<FinanceFilterOption[]>(() => fieldOf(this.form(), 'sectorId')?.options ?? []);
  /** The sector chosen to narrow the course list ('' = all). */
  readonly sectorFilter = signal('');
  readonly sectorCourses = computed<FinanceFilterOption[]>(() => {
    const sector = this.sectorFilter();
    return sector ? this.formCourses().filter(c => c.parent === sector) : this.formCourses();
  });
  readonly facts = computed(() => courseFacts(this.form()));
  /** The course part of the form shows once a course is chosen (or when editing). */
  readonly courseReady = signal(false);
  readonly editSubtitle = computed(() => {
    const row = this.editRow();
    if (!row) return 'Saved as a draft. Someone other than you approves it; it is in force from the approval.';
    return 'courseName' in row ? `${row.courseName} (${row.courseCode}) · EOI ${row.eoiRefNo}` : row.schemeName;
  });
  readonly history = signal<FinanceHistory<Row> | null>(null);
  readonly historyTitle = signal('');
  schemeForm: SchemeFinanceForm = newSchemeForm();
  courseForm: CourseFinanceForm = newCourseForm();
  protected preview = () => coursePreview(this.courseForm);

  protected label(key: string, fallback: string): string {
    return fieldOf(this.form(), key)?.label ?? fallback;
  }

  protected hint(key: string): string {
    return fieldOf(this.form(), key)?.hint ?? '';
  }

  ngOnInit(): void {
    this.api.types().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.types.set([...list].sort((a, b) => a.order - b.order));
        if (!list.length) {
          this.error.set('Your role has no Finance Master permission.');
          this.loading.set(false);
          return;
        }
        if (!list.some(t => t.code === this.type())) this.type.set(list[0].code);
        this.load();
      },
      error: (e: unknown) => {
        this.error.set(errorText(e, 'The Finance Master could not be loaded.'));
        this.loading.set(false);
      }
    });
  }

  chooseType(code: FinanceTypeCode): void {
    if (code === this.type()) return;
    this.type.set(code);
    this.rows.set([]);
    void this.router.navigate([], { queryParams: { type: code }, replaceUrl: true });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    const params: Record<string, string | number> = { pageSize: 100 };
    if (this.schemeFilter()) params['schemeId'] = this.schemeFilter();
    if (this.type() === 'course' && this.eoiFilter()) params['eoiId'] = this.eoiFilter();
    if (this.statusFilter()) params['status'] = this.statusFilter();
    this.api.list<Row>(this.type(), params).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.rows.set(list.items);
        this.schemeOptions.set(list.availableFilters.find(f => f.key === 'schemeId')?.options ?? []);
        this.eoiOptions.set(list.availableFilters.find(f => f.key === 'eoiId')?.options ?? []);
        this.error.set('');
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(errorText(e, 'The finance records could not be loaded.'));
        this.loading.set(false);
      }
    });
  }

  // ------------------------------------------------------------------ add / edit

  openAdd(): void {
    this.editRow.set(null);
    this.schemeForm = newSchemeForm();
    this.courseForm = newCourseForm();
    this.courseReady.set(false);
    this.sectorFilter.set('');
    this.openForm(null, null);
  }

  openEdit(row: Row): void {
    this.editRow.set(row);
    if (this.type() === 'scheme') this.schemeForm = toSchemeForm(row as SchemeFinance);
    else this.courseForm = toCourseForm(row as CourseFinance);
    this.courseReady.set(this.type() === 'course');
    this.openForm('eoiId' in row ? row.eoiId : null, 'courseId' in row ? row.courseId : null);
  }

  private openForm(eoiId: number | null, courseId: number | null): void {
    this.formError.set('');
    this.api.form(this.type(), eoiId, courseId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: form => {
        this.form.set(form);
        const row = this.editRow();
        if (row && 'courseId' in row) {
          this.courseForm = toCourseForm(row, categoriesOf(form));
          fitModes(this.courseForm, courseFacts(form));
        }
        this.editing.set(true);
      },
      error: (e: unknown) => this.notify.error(errorText(e, 'The form could not be loaded.'))
    });
  }

  /** The published EOI of a new Course Finance: a course already priced for it drops out of the course list. */
  chooseCourseEoi(eoiId: string): void {
    this.courseForm.eoiId = eoiId;
    this.refreshCourseForm();
  }

  /** Narrows the course list to one sector; a chosen course of another sector is cleared. */
  chooseSector(sectorId: string): void {
    this.sectorFilter.set(sectorId);
    const course = this.formCourses().find(c => c.value === this.courseForm.courseId);
    if (sectorId && course && course.parent !== sectorId) this.clearCourse();
  }

  /** The course of a new Course Finance: its sector is shown, its Course Master facts decide which modes can be priced. */
  chooseCourse(courseId: string): void {
    this.courseForm.courseId = courseId;
    if (!courseId) return this.clearCourse();
    const sector = this.formCourses().find(c => c.value === courseId)?.parent;
    if (sector) this.sectorFilter.set(sector);
    this.refreshCourseForm();
  }

  private clearCourse(): void {
    this.courseForm.courseId = '';
    this.courseReady.set(false);
    this.refreshCourseForm();
  }

  private refreshCourseForm(): void {
    const eoiId = Number(this.courseForm.eoiId) || null;
    const courseId = Number(this.courseForm.courseId) || null;
    this.api.form('course', eoiId, courseId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: form => {
        this.form.set(form);
        // The course is already priced in the chosen scheme: it is no longer offered.
        if (courseId && !fieldOf(form, 'courseId')?.options?.some(o => o.value === String(courseId))) {
          this.courseForm.courseId = '';
          this.courseReady.set(false);
          this.formError.set('That course already has fees for this EOI. Revise them from the list instead.');
          return;
        }
        this.formError.set('');
        if (courseId) {
          fitModes(this.courseForm, courseFacts(form));
          this.courseReady.set(true);
        }
      },
      error: (e: unknown) => this.formError.set(errorText(e, 'The course could not be loaded.'))
    });
  }

  closeEdit(): void {
    this.editing.set(false);
    this.editRow.set(null);
    this.form.set(null);
  }

  saveEdit(): void {
    const row = this.editRow();
    const creating = !row;
    const errors = this.type() === 'scheme' ? schemeFormErrors(this.schemeForm, creating) : courseFormErrors(this.courseForm, creating);
    if (errors.length) {
      this.formError.set(errors.join(' '));
      return;
    }
    const body = this.type() === 'scheme' ? toSchemeRequest(this.schemeForm, creating) : toCourseRequest(this.courseForm, creating);
    this.busy.set(true);
    const call = row ? this.api.save<Row>(this.type(), row, body) : this.api.add<Row>(this.type(), body);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.closeEdit();
        this.notify.success(saved.blockers.length ? 'Draft saved. ' + saved.blockers.join(' ') : 'Draft saved. Someone other than you can now approve it.');
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.formError.set(errorText(e, 'The draft could not be saved.'));
      }
    });
  }

  // ------------------------------------------------------------------ lifecycle

  approve(row: Row): void {
    this.run(this.api.approve<Row>(this.type(), row), `${row.versionLabel} approved. It is in force from today.`);
  }

  revise(row: Row): void {
    this.busy.set(true);
    this.api.revise<Row>(this.type(), row).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: draft => {
        this.busy.set(false);
        this.load();
        this.openEdit(draft);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.notify.error(errorText(e, 'The revision could not be made.'));
      }
    });
  }

  /** The revision draft of a row: edit it (preparer) or approve it (approver), as the backend allows. */
  openPending(row: Row): void {
    if (!row.pendingRevisionId) return;
    this.api.history<Row>(this.type(), row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: h => {
        const draft = h.versions.find(v => v.id === row.pendingRevisionId);
        if (draft?.actions.edit) this.openEdit(draft);
        else if (draft?.actions.approve) this.approve(draft);
        else this.openHistory(row);
      },
      error: (e: unknown) => this.notify.error(errorText(e, 'The revision could not be opened.'))
    });
  }

  remove(row: Row): void {
    this.run(this.api.remove(this.type(), row), 'Draft deleted.');
  }

  openHistory(row: Row): void {
    this.api.history<Row>(this.type(), row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: h => {
        this.historyTitle.set('courseName' in row ? `${row.courseName} (${row.courseCode}) · EOI ${row.eoiRefNo}` : row.schemeName);
        this.history.set(h);
      },
      error: (e: unknown) => this.notify.error(errorText(e, 'The history could not be loaded.'))
    });
  }

  private run(call: Observable<unknown>, done: string): void {
    this.busy.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notify.success(done);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.notify.error(errorText(e, 'The action could not be completed.'));
      }
    });
  }
}
