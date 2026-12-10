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
import type { CourseFinance, FinanceEntry, FinanceFilterOption, FinanceForm, FinanceHistory, FinanceStatus, FinanceType, FinanceTypeCode, SchemeFinance } from './finance.models';
import {
  CourseFinanceForm, FINANCE_STATUS_BADGE, SchemeFinanceForm, courseFormErrors, coursePreview, dmy, inr, newCourseForm, newSchemeForm, schemeFormErrors,
  toCourseForm, toCourseRequest, toSchemeForm, toSchemeRequest, validity
} from './finance.util';

type Row = SchemeFinance | CourseFinance;

/** The residential categories offered by a Course Finance form (its hostels group). */
function categoriesOf(form: FinanceForm): string[] | null {
  const hostels = form.fields.find(f => f.key === 'hostels');
  return hostels?.items?.find(i => i.key === 'residentialCategory')?.options?.map(o => o.value) ?? null;
}

/**
 * Finance Master: every money figure of the system in one place, one tab per finance type (Scheme Finance: budget,
 * batch size, residential categories; Course Finance: class fee C and hostel fee H per course). Each row is the version
 * in force; older versions are in its History. An approved version is never edited: Revise makes a new version,
 * approved by someone other than its preparer. The days, code, hours and Min. Qual. of a course are in Course Master.
 * The types, rows and buttons come from the backend.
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
      [searchPlaceholder]="type() === 'scheme' ? 'Search scheme or order...' : 'Search course, QP code or scheme...'"
      [columns]="type() === 'scheme' ? schemeColumns : courseColumns"
      [data]="filtered()"
      [loading]="loading()"
      [itemUnit]="type() === 'scheme' ? 'schemes' : 'courses'"
      [emptyMessage]="error() || 'No finance record yet.'"
      [customTemplates]="{ name: nameTemplate, money: moneyTemplate, version: versionTemplate, action: actionTemplate }"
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
          <app-dropdown class="w-72" size="sm" searchable clearable placeholder="All schemes" ariaLabel="Scheme"
            [options]="schemeOptions()" [value]="schemeFilter()" (valueChange)="schemeFilter.set($event); load()" />
          <app-dropdown class="w-52" size="sm" clearable placeholder="All statuses" ariaLabel="Status"
            [options]="statusOptions" [value]="statusFilter()" (valueChange)="statusFilter.set($event); load()" />
          @if (typeDescription()) { <span class="text-xs text-slate-500">{{ typeDescription() }}</span> }
        </div>
      </div>
    </app-list-page>

    <ng-template #nameTemplate let-row>
      <span class="block font-semibold text-slate-900">{{ type() === 'scheme' ? row.schemeName : row.courseName }}</span>
      @if (type() === 'course') {
        <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.courseCode }} · {{ row.sectorName }} · Cat. {{ row.courseCategory || '-' }} · {{ row.hoursLabel }}</span>
        <span class="block text-[11px] text-slate-500">{{ row.schemeName }}</span>
      } @else {
        <span class="block text-[11px] text-slate-500">{{ row.orderRef || '' }}</span>
      }
    </ng-template>
    <ng-template #moneyTemplate let-row>
      @if (type() === 'scheme') {
        <span class="block text-xs tabular-nums">Budget {{ inr(row.budget) }} · batch {{ row.batchSize }} · R.Cat {{ row.residentialCategories.join(', ') }}</span>
        @if (row.account; as a) {
          <span class="block text-[11px] text-slate-500 tabular-nums">Reserved {{ inr(a.reserved) }} · used {{ inr(a.used) }} · available {{ inr(a.available) }}</span>
        }
      } @else {
        <span class="block text-xs tabular-nums">C {{ inr(row.classFeeC) }}@for (h of row.hostels; track h.residentialCategory) { · H({{ h.residentialCategory }}) {{ inr(h.hostelFeeH) }} }</span>
        <span class="block text-[11px] text-slate-500 tabular-nums">
          @if (row.allowNonResidential) { NR {{ row.daysNonResidential ?? '-' }} days, batch {{ inr(row.costPerBatchNr) }} }
          @if (row.allowResidential) { · R {{ row.daysResidential ?? '-' }} days@for (h of row.hostels; track h.residentialCategory) {, {{ h.residentialCategory }} batch {{ inr(h.costPerBatch) }}} }
        </span>
      }
    </ng-template>
    <ng-template #versionTemplate let-row>
      <app-status-badge [variant]="badgeOf(row.status)">{{ row.versionLabel }} {{ row.status }}</app-status-badge>
      <span class="block text-[11px] text-slate-500 tabular-nums">{{ validity(row.effectiveFrom, row.effectiveTo) }}</span>
      @if (row.pendingRevisionId) { <span class="block text-[11px] text-amber-700">Revision waiting for approval</span> }
      @if (row.blockers.length) { <span class="block text-[11px] text-amber-700">{{ row.blockers.join(' ') }}</span> }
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
        [subtitle]="editRow() ? (type() === 'scheme' ? editRow()!.schemeName : $any(editRow()).courseName + ' · ' + editRow()!.schemeName) : 'A draft is approved by someone other than you.'"
        size="lg" [scrollBody]="true" (close)="closeEdit()">
        @if (type() === 'scheme') {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            @if (!editRow()) {
              <label class="md:col-span-2 space-y-1"><span class="font-medium text-slate-700">Scheme *</span>
                <app-dropdown searchable placeholder="Choose the scheme" ariaLabel="Scheme" [options]="formSchemes()" [(value)]="schemeForm.schemeId" />
              </label>
            }
            <label class="space-y-1"><span class="font-medium text-slate-700">Budget (Rs) *</span>
              <input appInput type="number" min="0" [(ngModel)]="schemeForm.budget" aria-label="Budget" />
            </label>
            <label class="space-y-1"><span class="font-medium text-slate-700">Trainees per batch *</span>
              <input appInput type="number" min="1" max="100" [(ngModel)]="schemeForm.batchSize" aria-label="Trainees per batch" />
            </label>
            <label class="space-y-1"><span class="font-medium text-slate-700">Residential categories *</span>
              <input appInput [(ngModel)]="schemeForm.residentialCategories" placeholder="X, Y, Z" aria-label="Residential categories" />
            </label>
            <label class="space-y-1"><span class="font-medium text-slate-700">Effective from *</span>
              <input appInput type="date" [(ngModel)]="schemeForm.effectiveFrom" aria-label="Effective from" />
            </label>
            <label class="md:col-span-2 space-y-1"><span class="font-medium text-slate-700">Order reference</span>
              <input appInput maxlength="300" [(ngModel)]="schemeForm.orderRef" aria-label="Order reference" />
            </label>
            <label class="md:col-span-2 space-y-1"><span class="font-medium text-slate-700">Remark</span>
              <textarea appInput rows="2" maxlength="1000" [(ngModel)]="schemeForm.remark" aria-label="Remark"></textarea>
            </label>
            <p class="md:col-span-2 m-0 text-xs text-slate-500">The budget is the pot signed IPAs are deducted from. It is never shown to a company.</p>
          </div>
        } @else {
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            @if (!editRow()) {
              <label class="space-y-1"><span class="font-medium text-slate-700">Scheme *</span>
                <app-dropdown searchable placeholder="Scheme with approved Scheme Finance" ariaLabel="Scheme" [options]="formSchemes()"
                  [value]="courseForm.schemeId" (valueChange)="chooseCourseScheme($event)" />
              </label>
              <label class="space-y-1"><span class="font-medium text-slate-700">Course (Course Master) *</span>
                <app-dropdown searchable placeholder="Choose the course" ariaLabel="Course" [options]="formCourses()" [(value)]="courseForm.courseId" />
              </label>
            }
            <div class="space-y-2">
              <span class="block font-medium text-slate-700">Non-residential (NR) priced</span>
              <app-switch label="Non-residential priced" color="navy" [checked]="courseForm.allowNonResidential" (toggled)="courseForm.allowNonResidential = $event" />
              <span class="block text-xs text-slate-500">Days: {{ courseDays().nr ?? 'from Course Master' }}</span>
            </div>
            <div class="space-y-2">
              <span class="block font-medium text-slate-700">Residential (R) priced</span>
              <app-switch label="Residential priced" color="navy" [checked]="courseForm.allowResidential" (toggled)="courseForm.allowResidential = $event" />
              <span class="block text-xs text-slate-500">Days: {{ courseDays().r ?? 'from Course Master' }}</span>
            </div>
            <label class="space-y-1"><span class="font-medium text-slate-700">Class fee per trainee - C *</span>
              <input appInput type="number" min="0" [(ngModel)]="courseForm.classFeeC" aria-label="Class fee C" />
            </label>
            <label class="space-y-1"><span class="font-medium text-slate-700">Effective from *</span>
              <input appInput type="date" [(ngModel)]="courseForm.effectiveFrom" aria-label="Effective from" />
            </label>
            @if (courseForm.allowResidential) {
              <div class="md:col-span-2 grid grid-cols-3 gap-3">
                @for (h of courseForm.hostels; track h.residentialCategory) {
                  <label class="space-y-1"><span class="font-medium text-slate-700">Hostel fee H - R.Cat {{ h.residentialCategory }}</span>
                    <input appInput type="number" min="0" [(ngModel)]="h.hostelFeeH" [attr.aria-label]="'Hostel fee ' + h.residentialCategory" />
                  </label>
                }
              </div>
            }
            <label class="md:col-span-2 space-y-1"><span class="font-medium text-slate-700">Order reference</span>
              <input appInput maxlength="300" [(ngModel)]="courseForm.orderRef" aria-label="Order reference" />
            </label>
            <div class="md:col-span-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <span class="block font-semibold text-slate-700">Per trainee T = C + H, per batch of {{ batchSize() }}</span>
              @for (p of preview(); track p.mode) {
                <span class="block tabular-nums">{{ p.mode }}: T {{ inr(p.t) }} · batch {{ inr(p.batch) }}</span>
              } @empty { <span class="block text-slate-500">Enter C (and H for residential).</span> }
              <span class="block text-slate-500">The code, days, hours and Min. Qual. the IPA prints come from Course Master.</span>
            </div>
          </div>
        }
        @if (formError()) { <p class="mt-3 mb-0 text-sm text-red-700" role="alert">{{ formError() }}</p> }
        <div modalFooter class="flex justify-end gap-2">
          <button appButton variant="outline" size="sm" type="button" (click)="closeEdit()">Cancel</button>
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="saveEdit()">Save Draft</button>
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
        <div modalFooter class="flex justify-end">
          <button appButton variant="outline" size="sm" type="button" (click)="history.set(null)">Close</button>
        </div>
      </app-modal>
    }
    <ng-template #hVersionTemplate let-row>
      <app-status-badge [variant]="badgeOf(row.status)">{{ row.versionLabel }} {{ row.status }}</app-status-badge>
      <span class="block text-[11px] text-slate-500 tabular-nums">{{ validity(row.effectiveFrom, row.effectiveTo) }}</span>
    </ng-template>
    <ng-template #hFiguresTemplate let-row>
      @if (type() === 'scheme') {
        <span class="text-xs tabular-nums">Budget {{ inr(row.budget) }} · batch {{ row.batchSize }} · R.Cat {{ row.residentialCategories.join(', ') }}</span>
      } @else {
        <span class="text-xs tabular-nums">C {{ inr(row.classFeeC) }}@for (x of row.hostels; track x.residentialCategory) { · H({{ x.residentialCategory }}) {{ inr(x.hostelFeeH) }} } · NR {{ row.allowNonResidential ? 'priced' : 'no' }} / R {{ row.allowResidential ? 'priced' : 'no' }}</span>
      }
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
  protected badgeOf(status: FinanceStatus): BadgeVariant {
    return FINANCE_STATUS_BADGE[status];
  }

  readonly types = signal<FinanceType[]>([]);
  readonly type = signal<FinanceTypeCode>(this.route.snapshot.queryParamMap.get('type') === 'course' ? 'course' : 'scheme');
  readonly rows = signal<Row[]>([]);
  readonly schemeOptions = signal<FinanceFilterOption[]>([]);
  readonly search = signal('');
  readonly schemeFilter = signal('');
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
    { key: 'name', label: 'Scheme', type: 'custom', width: 'min-w-[240px]' },
    { key: 'money', label: 'Budget and account', type: 'custom', width: 'min-w-[280px]' },
    { key: 'version', label: 'Version', type: 'custom', width: 'min-w-[170px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];
  readonly courseColumns: TableColumn<CourseFinance>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'name', label: 'Course', type: 'custom', width: 'min-w-[260px]' },
    { key: 'money', label: 'Fees (C, H) and days', type: 'custom', width: 'min-w-[300px]' },
    { key: 'version', label: 'Version', type: 'custom', width: 'min-w-[170px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];
  readonly historyColumns: TableColumn<Row>[] = [
    { key: 'hVersion', label: 'Version', type: 'custom', width: 'min-w-[170px]' },
    { key: 'hFigures', label: 'Figures', type: 'custom' },
    { key: 'preparedBy', label: 'Prepared by' },
    { key: 'approvedBy', label: 'Approved by', format: (v, row) => (v ? `${v} (${dmy(String(row.approvedAt ?? ''))})` : '-') }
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
    return list.filter(r => [r.schemeName, r.orderRef ?? '', 'courseName' in r ? r.courseName : '', 'courseCode' in r ? r.courseCode : '']
      .some(v => v.toLowerCase().includes(q)));
  });

  // ------------------------------------------------------------------ editing state
  readonly editing = signal(false);
  readonly editRow = signal<Row | null>(null);
  readonly formError = signal('');
  readonly formSchemes = signal<FinanceFilterOption[]>([]);
  readonly formCourses = signal<FinanceFilterOption[]>([]);
  readonly batchSize = signal(30);
  /** The course's days from Course Master (shown on the form; the IPA reads them there). */
  readonly courseDays = computed(() => {
    const row = this.editRow();
    return row && 'daysResidential' in row ? { r: row.daysResidential, nr: row.daysNonResidential } : { r: null as number | null, nr: null as number | null };
  });
  readonly history = signal<FinanceHistory<Row> | null>(null);
  readonly historyTitle = signal('');
  schemeForm: SchemeFinanceForm = newSchemeForm(today());
  courseForm: CourseFinanceForm = newCourseForm(today(), ['X', 'Y', 'Z']);
  protected preview = () => coursePreview(this.courseForm, this.batchSize());
  private readonly schemeCategories = new Map<string, string[]>();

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
    if (this.statusFilter()) params['status'] = this.statusFilter();
    this.api.list<Row>(this.type(), params).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.rows.set(list.items);
        this.schemeOptions.set(list.availableFilters.find(f => f.key === 'schemeId')?.options ?? []);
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
    this.schemeForm = newSchemeForm(today());
    this.courseForm = newCourseForm(today(), ['X', 'Y', 'Z']);
    this.openForm(null);
  }

  openEdit(row: Row): void {
    this.editRow.set(row);
    if (this.type() === 'scheme') this.schemeForm = toSchemeForm(row as SchemeFinance);
    else {
      const c = row as CourseFinance;
      this.batchSize.set(c.batchSize);
      this.courseForm = toCourseForm(c, this.schemeCategories.get(String(c.schemeId)) ?? ['X', 'Y', 'Z']);
    }
    this.openForm(row.schemeId);
  }

  private openForm(schemeId: number | null): void {
    this.formError.set('');
    this.api.form(this.type(), schemeId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: form => {
        this.formSchemes.set(form.fields.find(f => f.key === 'schemeId')?.options ?? []);
        this.formCourses.set(form.fields.find(f => f.key === 'courseId')?.options ?? []);
        const cats = categoriesOf(form);
        const row = this.editRow();
        if (cats && schemeId) {
          this.schemeCategories.set(String(schemeId), cats);
          if (row && this.type() === 'course') this.courseForm = toCourseForm(row as CourseFinance, cats);
        }
        this.editing.set(true);
      },
      error: (e: unknown) => this.notify.error(errorText(e, 'The form could not be loaded.'))
    });
  }

  chooseCourseScheme(schemeId: string): void {
    this.courseForm.schemeId = schemeId;
    if (!schemeId) return;
    this.api.form('course', Number(schemeId)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: form => {
        const cats = categoriesOf(form) ?? ['X', 'Y', 'Z'];
        this.courseForm.hostels = cats.map(c => ({ residentialCategory: c, hostelFeeH: this.courseForm.hostels.find(h => h.residentialCategory === c)?.hostelFeeH ?? '' }));
        this.schemeCategories.set(schemeId, cats);
      }
    });
  }

  closeEdit(): void {
    this.editing.set(false);
    this.editRow.set(null);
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
        this.notify.success(saved.blockers.length ? 'Draft saved. ' + saved.blockers.join(' ') : 'Draft saved. It can now be approved by someone other than you.');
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
    this.run(this.api.approve<Row>(this.type(), row), `${row.versionLabel} approved.`);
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
        this.historyTitle.set('courseName' in row ? `${row.courseName} (${row.courseCode}) · ${row.schemeName}` : row.schemeName);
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

/** Today in India as "yyyy-mm-dd" (the default effective date). */
function today(): string {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
