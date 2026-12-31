import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, map, skip, switchMap } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  IconComponent,
  MasterFilterBarComponent,
  ModalComponent,
  PageHeaderComponent,
  PageShellComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import type { FilterTab } from '../../shared/components/filter-tabs/filter-tabs.component';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { toModuleFilters } from '../modules/table-module.util';
import { ApiLinks, FormField, FormSchema, OrderApi, itemsOf, linkOf, unwrap } from '../orders/order-api';
import { OrderFieldsComponent } from '../orders/order-fields.component';
import {
  FINANCE_TABLES,
  FINANCE_TAB_LABELS,
  FinanceRecord,
  FinanceTab,
  FinanceType,
  clearReadOnlyModes,
  defaultValues,
  detailsOf,
  isScheme,
  listParams,
  missingOf,
  nameOf,
  numbered,
  requestOf,
  rupees,
  shownFields,
  typeOfTab,
  upsertRow,
  valuesOf,
  withOwnOption
} from './finance.util';

const PAGE_SIZE = 20;
const TABS: FinanceTab[] = ['schemes', 'courses'];

interface Editor {
  type: FinanceType;
  /** The record being edited; null: a new one. */
  record: FinanceRecord | null;
  fields: FormField[];
  values: Record<string, unknown>;
  /** The course the form was fetched for (its Course Master delivery and read-only modes). */
  formCourseId: string;
}

/**
 * Finance Master (`/admin/finance?tab=schemes|courses`), on `/api/finance`. Plain save and edit:
 * - Scheme Finance: one row per scheme and financial year: EMD, processing fee, budget, used by IPAs, remaining budget;
 * - Course Finance: one row per course: batch size, class fee C, hostel fee H.
 * The tabs and buttons follow the permission table (FinanceSchemes / FinanceCourses: GET view, POST add, PUT edit); the
 * form fields come from the backend (`/form`). A save updates the table from its answer.
 */
@Component({
  selector: 'app-finance-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    IconComponent,
    MasterFilterBarComponent,
    ModalComponent,
    OrderFieldsComponent,
    PageHeaderComponent,
    PageShellComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        title="Finance Master"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Finance Master' }, { label: tabLabel() }]"
      >
        @if (addLink()) {
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="openAdd()">
            <app-icon name="plus" size="sm" />
            <span>Add {{ tabLabel() }}</span>
          </button>
        }
      </app-page-header>

      @if (tabs().length === 0) {
        <p class="text-sm text-slate-600">You have no permission on Finance Master.</p>
      } @else {
        <div class="space-y-3">
          <app-master-filter-bar
            [showSearch]="false"
            [showStatusFilter]="false"
            [tabs]="tabs()"
            [tab]="tab()"
            (tabChange)="selectTab($event)"
            tabAriaLabel="Finance type"
            [filters]="filters()"
            [(filterValues)]="filterValues"
            (resetFilters)="filterValues.set({})"
          />

          @if (loadError()) {
            <p class="text-sm font-medium text-rose-700" role="alert">{{ loadError() }}</p>
          }

          <app-table
            [columns]="columns()"
            [data]="tableRows()"
            [loading]="loading()"
            [pagination]="true"
            [pageSize]="pageSize"
            [totalItems]="total()"
            [page]="page()"
            (pageChange)="load($event)"
            [itemUnit]="tab()"
            [emptyMessage]="'No ' + tabLabel() + ' yet.'"
            [customTemplates]="{ course: courseTpl, action: actionTpl }"
          />
        </div>
      }
    </app-page-shell>

    <ng-template #courseTpl let-row>
      <span class="block font-medium text-slate-800">{{ row.courseName }}</span>
      <span class="block text-[11px] tabular-nums text-slate-500">{{ row.courseCode }} · {{ row.hoursLabel }}</span>
    </ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View" (click)="openView(currentType(), row.actions)">
          <app-icon name="eye" size="sm" />
        </button>
        @if (has(row.actions, 'edit')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit" aria-label="Edit" [disabled]="busy()" (click)="openEdit(currentType(), row)">
            <app-icon name="edit" size="sm" />
          </button>
        }
      </div>
    </ng-template>

    <!-- View -->
    @if (viewed(); as v) {
      <app-modal [title]="nameOf(v.record)" size="lg" (close)="viewed.set(null)">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          @for (d of details(v.record); track d.label) {
            <app-detail-field [label]="d.label" [value]="d.value" />
          }
        </div>
        @if (blockersOf(v.record).length) {
          <div class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p class="text-xs font-semibold text-amber-900">An IPA cannot use this fee yet</p>
            <ul class="mt-1 pl-5 list-disc text-xs text-amber-900">
              @for (b of blockersOf(v.record); track $index) { <li>{{ b }}</li> }
            </ul>
          </div>
        }
        <ng-container modalFooter>
          @if (has(v.record.actions, 'edit')) {
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="openEdit(v.type, v.record)">Edit</button>
          }
        </ng-container>
      </app-modal>
    }

    <!-- Add / edit -->
    <app-action-modal
      [isOpen]="editor() !== null"
      [title]="editorTitle()"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [reverseButtons]="true"
      maxWidthClass="max-w-[640px]"
      [scrollable]="true"
      primaryLabel="Save"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="save()"
      (secondaryAction)="editor.set(null)"
      (close)="editor.set(null)"
    >
      @if (editor(); as e) {
        <div class="mt-4 text-left">
          <app-order-fields [fields]="editorFields()" [values]="e.values" [disabled]="busy()" (valuesChange)="onValues($event)" />
          @if (editorError()) { <p class="mt-3 text-xs font-medium text-rose-700" role="alert">{{ editorError() }}</p> }
        </div>
      }
    </app-action-modal>
  `
})
export class FinancePageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly access = inject(TableAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.FINANCE;

  readonly pageSize = PAGE_SIZE;
  readonly tab = signal<FinanceTab>('schemes');
  readonly page = signal(1);
  readonly total = signal(0);
  readonly rows = signal<FinanceRecord[]>([]);
  readonly filters = signal<MasterFilterConfig[]>([]);
  readonly filterValues = signal<Record<string, string>>({});
  private readonly listActions = signal<ApiLinks>({});
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly busy = signal(false);

  readonly viewed = signal<{ type: FinanceType; record: FinanceRecord } | null>(null);
  readonly editor = signal<Editor | null>(null);
  readonly editorError = signal('');

  /** The tabs of the tables the caller may view (GET in the permission table). */
  readonly tabs = computed<FilterTab[]>(() =>
    TABS.filter(t => this.access.can(FINANCE_TABLES[t], 'GET')).map(t => ({ id: t, label: FINANCE_TAB_LABELS[t] }))
  );
  readonly tabLabel = computed(() => FINANCE_TAB_LABELS[this.tab()]);
  readonly currentType = computed<FinanceType>(() => typeOfTab(this.tab()));
  /** Add: the list's `add` action, sent only with POST permission. */
  readonly addLink = computed(() => linkOf(this.listActions(), 'add'));

  readonly tableRows = computed<object[]>(() =>
    numbered(this.rows(), this.page(), PAGE_SIZE).map(r =>
      isScheme(r)
        ? {
            ...r,
            emdText: rupees(r.emdAmount),
            processFeeText: rupees(r.processFee),
            budgetText: rupees(r.budget),
            usedText: rupees(r.usedByIpas),
            remainingText: rupees(r.remainingBudget)
          }
        : {
            ...r,
            feeText: rupees(r.classFeeC),
            hostelText: r.hostels.length ? r.hostels.map(h => `${h.residentialCategory}: ${rupees(h.hostelFeeH)}`).join(', ') : '-',
            modesText: [r.allowNonResidential ? 'NR' : '', r.allowResidential ? 'R' : ''].filter(Boolean).join(' + ') || '-'
          }
    )
  );

  readonly columns = computed<TableColumn<any>[]>(() => {
    const sNo: TableColumn = { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' };
    const action: TableColumn = { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' };
    const money = 'whitespace-nowrap tabular-nums';
    if (this.tab() === 'schemes') {
      return [
        sNo,
        { key: 'financialYear', label: 'Financial Year', align: 'center', cellClass: 'whitespace-nowrap tabular-nums' },
        { key: 'schemeName', label: 'Scheme', cellClass: 'font-medium text-slate-800' },
        { key: 'emdText', label: 'Bid Security', align: 'right', cellClass: money },
        { key: 'processFeeText', label: 'Processing Fee', align: 'right', cellClass: money },
        { key: 'budgetText', label: 'Budget', align: 'right', cellClass: money },
        { key: 'usedText', label: 'Used by IPAs', align: 'right', cellClass: money },
        { key: 'remainingText', label: 'Remaining Budget', align: 'right', cellClass: `${money} font-semibold` },
        action
      ];
    }
    return [
      sNo,
      { key: 'course', label: 'Course', type: 'custom' },
      { key: 'sectorName', label: 'Sector', cellClass: 'text-xs text-slate-700' },
      { key: 'courseCategory', label: 'Cat.', align: 'center' },
      { key: 'batchSize', label: 'Batch', align: 'center', cellClass: 'tabular-nums' },
      { key: 'modesText', label: 'Modes', align: 'center', cellClass: 'whitespace-nowrap' },
      { key: 'feeText', label: 'Class Fee C', align: 'right', cellClass: money },
      { key: 'hostelText', label: 'Hostel Fee H', cellClass: 'text-xs tabular-nums' },
      action
    ];
  });

  readonly editorFields = computed(() => {
    const e = this.editor();
    return e ? shownFields(e.type, e.fields, e.values, e.record !== null) : [];
  });
  readonly editorTitle = computed(() => {
    const e = this.editor();
    if (!e) return '';
    const label = e.type === 'scheme' ? 'Scheme Finance' : 'Course Finance';
    return e.record ? `Edit ${label} · ${nameOf(e.record)}` : `Add ${label}`;
  });

  private loadSeq = 0;
  private loadedTab: FinanceTab | null = null;
  /** The filter values of the last list call. */
  private lastFilters = '{}';

  constructor() {
    // The tabs follow the caller's permissions, so they are known once the permissions are.
    this.access
      .ensureLoaded()
      .pipe(switchMap(() => this.route.queryParamMap), takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const allowed = this.tabs().map(t => t.id as FinanceTab);
        const wanted = params.get('tab') as FinanceTab | null;
        const tab = wanted && allowed.includes(wanted) ? wanted : allowed[0];
        if (!tab || tab === this.loadedTab) return;
        this.loadedTab = tab;
        this.tab.set(tab);
        this.resetList();
        this.load(1);
      });
    // A changed filter asks the backend for page 1 once the user pauses typing.
    toObservable(this.filterValues)
      .pipe(skip(1), debounceTime(400), takeUntilDestroyed(this.destroyRef))
      .subscribe(values => {
        if (this.loadedTab && JSON.stringify(values) !== this.lastFilters) this.load(1);
      });
  }

  nameOf = nameOf;

  details(record: FinanceRecord) {
    return detailsOf(record);
  }

  blockersOf(record: FinanceRecord): string[] {
    return isScheme(record) ? [] : record.blockers ?? [];
  }

  has(actions: ApiLinks | null | undefined, name: string): boolean {
    return linkOf(actions, name) !== null;
  }

  private message(err: unknown, fallback: string): string {
    return err instanceof ApiError && err.message ? err.message : fallback;
  }

  selectTab(id: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: id } });
  }

  private resetList(): void {
    this.loadSeq++;
    this.rows.set([]);
    this.total.set(0);
    this.page.set(1);
    this.filters.set([]);
    this.listActions.set({});
    // Filters belong to one tab: the debounced reload sees the same (empty) value and does not fire twice.
    if (Object.keys(this.filterValues()).length) this.filterValues.set({});
  }

  // ------------------------------------------------------------------ list

  load(page: number): void {
    const tab = this.tab();
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.loadError.set('');
    this.lastFilters = JSON.stringify(this.filterValues());
    this.api
      .call<unknown>(tab === 'schemes' ? this.e.SCHEMES : this.e.COURSES, { params: listParams(page, PAGE_SIZE, this.filterValues()) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (seq !== this.loadSeq) return;
          const body = unwrap<Record<string, unknown>>(res) ?? {};
          this.rows.set(itemsOf<FinanceRecord>(body));
          this.total.set(Number(body['totalCount'] ?? 0));
          this.page.set(Number(body['page'] ?? page));
          if (this.filters().length === 0) this.filters.set(toModuleFilters(body) ?? []);
          this.listActions.set((body['actions'] as ApiLinks) ?? {});
          this.loading.set(false);
        },
        error: (err: unknown) => {
          if (seq !== this.loadSeq) return;
          this.loading.set(false);
          this.loadError.set(this.message(err, 'The list could not be loaded.'));
        }
      });
  }

  // ------------------------------------------------------------------ view

  openView(type: FinanceType, actions: ApiLinks): void {
    const link = linkOf(actions, 'view');
    if (!link) return;
    this.api.follow<unknown>(link).pipe(map(r => unwrap<FinanceRecord>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: record => this.viewed.set({ type, record }),
      error: (err: unknown) => this.notifications.error(this.message(err, 'The record could not be opened.'))
    });
  }

  // ------------------------------------------------------------------ add / edit

  openAdd(): void {
    const type = this.currentType();
    this.loadForm(type, null, '', defaultValues(type));
  }

  openEdit(type: FinanceType, record: FinanceRecord): void {
    if (!linkOf(record.actions, 'edit')) return;
    this.viewed.set(null);
    this.loadForm(type, record, isScheme(record) ? '' : String(record.courseId), valuesOf(record));
  }

  /** GET the backend form (for a course: with the chosen course, for its delivery and the modes it may be priced for). */
  private loadForm(type: FinanceType, record: FinanceRecord | null, courseId: string, values: Record<string, unknown>): void {
    const endpoint = type === 'scheme' ? this.e.SCHEME_FORM : this.e.COURSE_FORM;
    this.api
      .call<unknown>(endpoint, { params: courseId ? { courseId } : undefined })
      .pipe(map(r => unwrap<FormSchema>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: schema => {
          const fields = withOwnOption(schema?.fields ?? [], record);
          const current = this.editor();
          // Typing went on while the form loaded: keep it.
          const base = current && current.type === type && current.record?.id === record?.id ? current.values : values;
          this.editorError.set('');
          this.editor.set({ type, record, fields, formCourseId: courseId, values: record ? base : clearReadOnlyModes(fields, base) });
        },
        error: (err: unknown) => this.notifications.error(this.message(err, 'The form could not be loaded.'))
      });
  }

  onValues(values: Record<string, unknown>): void {
    const e = this.editor();
    if (!e) return;
    this.editor.set({ ...e, values });
    const courseId = String(values['courseId'] ?? '');
    if (e.type === 'course' && !e.record && courseId !== e.formCourseId) {
      this.editor.set({ ...e, values, formCourseId: courseId });
      this.loadForm('course', null, courseId, values);
    }
  }

  save(): void {
    const e = this.editor();
    if (!e || this.busy()) return;
    const missing = missingOf(this.editorFields(), e.values);
    if (missing.length) {
      this.editorError.set(`Fill in: ${missing.join(', ')}.`);
      return;
    }
    const body = requestOf(e.type, e.values, e.record !== null);
    const edit = e.record ? linkOf(e.record.actions, 'edit') : null;
    const request = edit
      ? this.api.follow<unknown>(edit, body)
      : this.api.call<unknown>(e.type === 'scheme' ? this.e.SCHEME_ADD : this.e.COURSE_ADD, { body });
    this.busy.set(true);
    this.editorError.set('');
    request.pipe(map(r => unwrap<FinanceRecord>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.editor.set(null);
        if (this.currentType() === e.type) {
          this.rows.update(rows => upsertRow(rows, saved));
          if (!e.record) this.total.update(t => t + 1);
        }
        this.notifications.success(`${nameOf(saved)} saved.`);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.editorError.set(this.message(err, 'It could not be saved.'));
      }
    });
  }
}
