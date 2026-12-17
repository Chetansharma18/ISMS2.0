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
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import type { FilterTab } from '../../shared/components/filter-tabs/filter-tabs.component';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';
import { PopupService } from '../../shared/ui/popup/services/popup.service';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { toModuleFilters } from '../modules/table-module.util';
import { ApiLink, ApiLinks, FormField, FormSchema, OrderApi, itemsOf, linkOf, unwrap } from '../orders/order-api';
import { OrderFieldsComponent } from '../orders/order-fields.component';
import {
  FINANCE_TABLES,
  FINANCE_TAB_LABELS,
  FinanceApproval,
  FinanceHistory,
  FinanceRecord,
  FinanceTab,
  FinanceType,
  clearReadOnlyModes,
  dateText,
  defaultValues,
  detailsOf,
  isScheme,
  keyOf,
  listParams,
  missingOf,
  nameOf,
  numbered,
  removeRow,
  requestOf,
  rupees,
  shownFields,
  statusBadge,
  typeOfTab,
  upsertRow,
  valuesOf,
  withOwnOption
} from './finance.util';

const PAGE_SIZE = 20;
const TABS: FinanceTab[] = ['schemes', 'courses', 'approvals'];

interface Editor {
  type: FinanceType;
  /** The draft being edited; null: a new one. */
  record: FinanceRecord | null;
  fields: FormField[];
  values: Record<string, unknown>;
  /** The course the form was fetched for (its Course Master delivery and read-only modes). */
  formCourseId: string;
}

/**
 * Finance Master (`/admin/finance?tab=schemes|courses|approvals`), on `/api/finance`:
 * - Scheme Finance: budget, EMD and processing fee, one row per scheme (its current version). No draft or approval: a
 *   save is in force at once; Edit (PUT, If-Match) saves the next version and the earlier values stay in the history
 *   (with the budget ledger);
 * - Course Finance: one row per course (the version in force, else its draft); edit / delete a draft and approve send
 *   its If-Match stamp, revise makes the next version's draft, `pending` opens the revision waiting for approval;
 * - Approvals: the Course Finance drafts waiting for approval. The preparer cannot approve his own draft.
 * Lists use backend paging and filters (`availableFilters`); every row button comes from the row's `actions`.
 * A save updates the table from its answer; nothing is fetched again.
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
    StatusBadgeComponent,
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
            [itemUnit]="tab() === 'approvals' ? 'drafts' : tab()"
            [emptyMessage]="tab() === 'approvals' ? 'No draft is waiting for approval.' : 'No ' + tabLabel() + ' yet.'"
            [customTemplates]="{ version: versionTpl, course: courseTpl, name: nameTpl, blockers: blockersTpl, action: tab() === 'approvals' ? approvalActionTpl : actionTpl }"
          />
        </div>
      }
    </app-page-shell>

    <ng-template #versionTpl let-row>
      <div class="flex flex-wrap items-center gap-1 whitespace-nowrap">
        <span class="tabular-nums font-semibold text-slate-700">{{ row.versionLabel }}</span>
        @if (row.status) { <app-status-badge [variant]="badge(row.status)">{{ row.status }}</app-status-badge> }
        @if (row.isRevision) { <app-status-badge variant="info">Revision</app-status-badge> }
        @if (row.pendingRevisionId) { <app-status-badge variant="warning">Revision pending</app-status-badge> }
      </div>
    </ng-template>
    <ng-template #courseTpl let-row>
      <span class="block font-medium text-slate-800">{{ row.courseName }}</span>
      <span class="block text-[11px] tabular-nums text-slate-500">{{ row.courseCode }} · {{ row.hoursLabel }}</span>
    </ng-template>
    <ng-template #nameTpl let-row>
      <span class="block font-medium text-slate-800">{{ row.name }}</span>
      @if (row.code) { <span class="block text-[11px] tabular-nums text-slate-500">{{ row.code }}</span> }
      @if (row.selfPrepared) { <span class="block text-[11px] text-slate-500">Your draft: another officer approves it</span> }
    </ng-template>
    <ng-template #blockersTpl let-row>
      @if (row.blockers?.length) {
        <ul class="pl-4 list-disc text-[11px] text-amber-800">
          @for (b of row.blockers; track $index) { <li>{{ b }}</li> }
        </ul>
      } @else {
        <span class="text-[11px] text-slate-400">-</span>
      }
    </ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View" (click)="openView(currentType(), row.actions)">
          <app-icon name="eye" size="sm" />
        </button>
        @if (has(row.actions, 'edit')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit draft" aria-label="Edit draft" [disabled]="busy()" (click)="openEdit(currentType(), row)">
            <app-icon name="pencil" size="sm" />
          </button>
        }
        @if (has(row.actions, 'approve')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Approve" aria-label="Approve" [disabled]="busy()" (click)="approve(currentType(), row)">
            <app-icon name="check-circle" size="sm" />
          </button>
        }
        @if (has(row.actions, 'pending')) {
          <button appButton variant="outline" size="sm" type="button" title="Open the revision waiting for approval" (click)="openView(currentType(), row.actions, 'pending')">Revision</button>
        }
        @if (has(row.actions, 'revise')) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="revise(currentType(), row)">Revise</button>
        }
        @if (has(row.actions, 'history')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="History" aria-label="History" (click)="openHistory(currentType(), row)">
            <app-icon name="clock" size="sm" />
          </button>
        }
        @if (has(row.actions, 'delete')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Delete draft" aria-label="Delete draft" [disabled]="busy()" (click)="remove(currentType(), row)">
            <app-icon name="trash" size="sm" />
          </button>
        }
      </div>
    </ng-template>
    <ng-template #approvalActionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View" (click)="openView(row.type, row.actions)">
          <app-icon name="eye" size="sm" />
        </button>
        @if (has(row.actions, 'approve')) {
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="approveQueued(row)">Approve</button>
        }
      </div>
    </ng-template>

    <!-- View one version -->
    @if (viewed(); as v) {
      <app-modal [title]="nameOf(v.record)" [subtitle]="v.record.versionLabel + ' · ' + v.record.status" size="lg" (close)="viewed.set(null)">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          @for (d of details(v.record); track d.label) {
            <app-detail-field [label]="d.label" [value]="d.value" />
          }
        </div>
        @if (v.record.blockers?.length) {
          <div class="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p class="text-xs font-semibold text-amber-900">Cannot be approved yet</p>
            <ul class="mt-1 pl-5 list-disc text-xs text-amber-900">
              @for (b of v.record.blockers; track $index) { <li>{{ b }}</li> }
            </ul>
          </div>
        }
        <ng-container modalFooter>
          @if (has(v.record.actions, 'delete')) {
            <button appButton variant="danger" size="sm" type="button" [disabled]="busy()" (click)="remove(v.type, v.record)">Delete Draft</button>
          }
          @if (has(v.record.actions, 'history')) {
            <button appButton variant="outline" size="sm" type="button" (click)="openHistory(v.type, v.record)">History</button>
          }
          @if (has(v.record.actions, 'revise')) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="revise(v.type, v.record)">Revise</button>
          }
          @if (has(v.record.actions, 'edit')) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openEdit(v.type, v.record)">Edit</button>
          }
          @if (has(v.record.actions, 'approve')) {
            <button appButton size="sm" type="button" [disabled]="busy()" (click)="approve(v.type, v.record)">Approve</button>
          }
        </ng-container>
      </app-modal>
    }

    <!-- Add / edit a draft -->
    <app-action-modal
      [isOpen]="editor() !== null"
      [title]="editorTitle()"
      [description]="editorDescription()"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [reverseButtons]="true"
      maxWidthClass="max-w-[640px]"
      [scrollable]="true"
      [primaryLabel]="editor()?.type === 'scheme' ? 'Save' : 'Save Draft'"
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

    <!-- History -->
    @if (history(); as h) {
      <app-modal [title]="'History · ' + h.title" size="xl" (close)="history.set(null)">
        <div class="space-y-5">
          <app-table [columns]="historyColumns()" [data]="h.versions" itemUnit="versions" [customTemplates]="{ version: versionTpl }" />
          @if (h.type === 'scheme') {
            @if (h.account) {
              <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3">
                <app-detail-field label="Allotted" [value]="money(h.account.allotted)" />
                <app-detail-field label="Reserved" [value]="money(h.account.reserved)" />
                <app-detail-field label="Used" [value]="money(h.account.used)" />
                <app-detail-field label="Available" [value]="money(h.account.available)" />
              </div>
            }
            <app-table [columns]="entryColumns" [data]="h.entries" itemUnit="ledger entries" emptyMessage="No budget movement yet." />
          }
        </div>
      </app-modal>
    }
  `
})
export class FinancePageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly popup = inject(PopupService);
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
  readonly queue = signal<FinanceApproval[]>([]);
  readonly filters = signal<MasterFilterConfig[]>([]);
  readonly filterValues = signal<Record<string, string>>({});
  private readonly listActions = signal<ApiLinks>({});
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly busy = signal(false);

  readonly viewed = signal<{ type: FinanceType; record: FinanceRecord } | null>(null);
  readonly editor = signal<Editor | null>(null);
  readonly editorError = signal('');
  readonly history = signal<(FinanceHistory & { type: FinanceType; title: string }) | null>(null);

  /** The tabs of the tables the caller may use (any method; approve = FinanceApprove). */
  readonly tabs = computed<FilterTab[]>(() =>
    TABS.filter(t => (['GET', 'POST', 'PUT'] as const).some(m => this.access.can(FINANCE_TABLES[t], m))
      // An approver also sees the courses he approves.
      || (t === 'courses' && this.access.can(FINANCE_TABLES.approvals, 'POST')))
      .map(t => ({ id: t, label: FINANCE_TAB_LABELS[t] }))
  );
  readonly tabLabel = computed(() => FINANCE_TAB_LABELS[this.tab()]);
  readonly currentType = computed<FinanceType>(() => typeOfTab(this.tab()) ?? 'scheme');
  readonly addLink = computed(() => (this.tab() === 'approvals' ? null : linkOf(this.listActions(), 'add')));

  readonly tableRows = computed<object[]>(() => {
    if (this.tab() === 'approvals') {
      return numbered(this.queue(), this.page(), PAGE_SIZE).map(q => ({ ...q, changedText: dateText(q.changedAt) }));
    }
    return numbered(this.rows(), this.page(), PAGE_SIZE).map(r =>
      isScheme(r)
        ? {
            ...r,
            budgetText: rupees(r.budget),
            emdText: rupees(r.emdAmount),
            processFeeText: rupees(r.processFee),
            availableText: r.account ? rupees(r.account.available) : '-',
            effectiveText: this.inForce(r)
          }
        : {
            ...r,
            feeText: rupees(r.classFeeC),
            hostelText: r.hostels.length ? r.hostels.map(h => `${h.residentialCategory}: ${rupees(h.hostelFeeH)}`).join(', ') : '-',
            modesText: [r.allowNonResidential ? 'NR' : '', r.allowResidential ? 'R' : ''].filter(Boolean).join(' + ') || '-',
            effectiveText: this.inForce(r)
          }
    );
  });

  readonly columns = computed<TableColumn<any>[]>(() => {
    const sNo: TableColumn = { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' };
    const version: TableColumn = { key: 'version', label: 'Version', type: 'custom' };
    const action: TableColumn = { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' };
    switch (this.tab()) {
      case 'schemes':
        return [
          sNo,
          { key: 'schemeName', label: 'Scheme', cellClass: 'font-medium text-slate-800 min-w-[180px]' },
          version,
          { key: 'budgetText', label: 'Budget', align: 'right', cellClass: 'whitespace-nowrap tabular-nums' },
          { key: 'availableText', label: 'Available', align: 'right', cellClass: 'whitespace-nowrap tabular-nums' },
          { key: 'emdText', label: 'EMD', align: 'right', cellClass: 'whitespace-nowrap tabular-nums' },
          { key: 'processFeeText', label: 'Processing Fee', align: 'right', cellClass: 'whitespace-nowrap tabular-nums' },
          { key: 'effectiveText', label: 'In Force', cellClass: 'whitespace-nowrap text-xs text-slate-600' },
          { key: 'eoiRefNo', label: 'EOI Ref No.', cellClass: 'whitespace-nowrap tabular-nums text-xs' },
          action
        ];
      case 'courses':
        return [
          sNo,
          { key: 'course', label: 'Course', type: 'custom', cellClass: 'min-w-[200px]' },
          { key: 'sectorName', label: 'Sector', cellClass: 'text-xs text-slate-700' },
          { key: 'courseCategory', label: 'Cat.', align: 'center' },
          { key: 'batchSize', label: 'Batch', align: 'center', cellClass: 'tabular-nums' },
          { key: 'modesText', label: 'Modes', align: 'center', cellClass: 'whitespace-nowrap' },
          { key: 'feeText', label: 'Class Fee C', align: 'right', cellClass: 'whitespace-nowrap tabular-nums' },
          { key: 'hostelText', label: 'Hostel Fee H', cellClass: 'text-xs tabular-nums' },
          version,
          action
        ];
      default:
        return [
          sNo,
          { key: 'name', label: 'Course', type: 'custom', cellClass: 'min-w-[200px]' },
          { key: 'version', label: 'Version', type: 'custom' },
          { key: 'summary', label: 'Summary', cellClass: 'text-xs tabular-nums min-w-[180px]' },
          { key: 'preparedBy', label: 'Prepared By', cellClass: 'whitespace-nowrap text-xs' },
          { key: 'changedText', label: 'Changed', cellClass: 'whitespace-nowrap text-xs text-slate-500' },
          { key: 'blockers', label: 'Blockers', type: 'custom', cellClass: 'min-w-[160px]' },
          action
        ];
    }
  });

  readonly historyColumns = computed<TableColumn<any>[]>(() => {
    const h = this.history();
    const money = 'tabular-nums whitespace-nowrap';
    if (h?.type === 'scheme') {
      // Every saved version: the earlier values, who saved them and when.
      return [
        { key: 'version', label: 'Version', type: 'custom' },
        { key: 'budgetText', label: 'Budget', align: 'right', cellClass: money },
        { key: 'emdText', label: 'EMD', align: 'right', cellClass: money },
        { key: 'processFeeText', label: 'Processing Fee', align: 'right', cellClass: money },
        { key: 'effectiveText', label: 'In Force', cellClass: 'whitespace-nowrap text-xs' },
        { key: 'savedText', label: 'Saved By', cellClass: 'text-xs' },
        { key: 'remark', label: 'Remark', cellClass: 'text-xs' }
      ];
    }
    return [
      { key: 'version', label: 'Version', type: 'custom' },
      { key: 'batchSize', label: 'Batch', align: 'center' },
      { key: 'feeText', label: 'Class Fee C', align: 'right', cellClass: money },
      { key: 'hostelText', label: 'Hostel Fee H', cellClass: 'text-xs tabular-nums' },
      { key: 'effectiveText', label: 'In Force', cellClass: 'whitespace-nowrap text-xs' },
      { key: 'preparedBy', label: 'Prepared By', cellClass: 'text-xs' },
      { key: 'approvedBy', label: 'Approved By', cellClass: 'text-xs' },
      { key: 'remark', label: 'Remark', cellClass: 'text-xs' }
    ];
  });

  readonly entryColumns: TableColumn<any>[] = [
    { key: 'atText', label: 'Date', cellClass: 'whitespace-nowrap text-xs' },
    { key: 'kind', label: 'Entry' },
    { key: 'amountText', label: 'Amount', align: 'right', cellClass: 'tabular-nums whitespace-nowrap' },
    { key: 'availableText', label: 'Available After', align: 'right', cellClass: 'tabular-nums whitespace-nowrap' },
    { key: 'source', label: 'Source', cellClass: 'text-xs' },
    { key: 'by', label: 'By', cellClass: 'text-xs' },
    { key: 'reason', label: 'Reason', cellClass: 'text-xs' }
  ];

  readonly editorFields = computed(() => {
    const e = this.editor();
    return e ? shownFields(e.type, e.fields, e.values, e.record !== null) : [];
  });
  readonly editorDescription = computed(() => {
    const e = this.editor();
    if (!e) return '';
    if (e.type === 'scheme') {
      return e.record
        ? `Saving makes ${e.record.versionLabel}'s next version, in force at once. ${e.record.versionLabel} stays in the history.`
        : 'In force once saved.';
    }
    return e.record ? `Draft ${e.record.versionLabel}. It is approved by another officer.` : 'A new draft. It is approved by another officer.';
  });
  readonly editorTitle = computed(() => {
    const e = this.editor();
    if (!e) return '';
    const label = e.type === 'scheme' ? 'Scheme Finance' : 'Course Finance';
    return e.record ? `Edit ${label} · ${nameOf(e.record)}` : `Add ${label}`;
  });

  private loadSeq = 0;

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

  private loadedTab: FinanceTab | null = null;
  /** The filter values of the last list call. */
  private lastFilters = '{}';

  nameOf = nameOf;

  badge(status: string) {
    return statusBadge(status);
  }

  money(v: number) {
    return rupees(v);
  }

  details(record: FinanceRecord) {
    return detailsOf(record);
  }

  has(actions: ApiLinks | null | undefined, name: string): boolean {
    return linkOf(actions, name) !== null;
  }

  private inForce(r: FinanceRecord): string {
    if (r.status === 'Draft') return 'From approval';
    return `${dateText(r.effectiveFrom)}${r.effectiveTo ? ' to ' + dateText(r.effectiveTo) : ''}`;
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
    this.queue.set([]);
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
    const endpoint = tab === 'schemes' ? this.e.SCHEMES : tab === 'courses' ? this.e.COURSES : this.e.APPROVALS;
    this.loading.set(true);
    this.loadError.set('');
    this.lastFilters = JSON.stringify(this.filterValues());
    this.api
      .call<unknown>(endpoint, { params: listParams(page, PAGE_SIZE, this.filterValues()) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (seq !== this.loadSeq) return;
          const body = unwrap<Record<string, unknown>>(res) ?? {};
          if (tab === 'approvals') this.queue.set(itemsOf<FinanceApproval>(body));
          else this.rows.set(itemsOf<FinanceRecord>(body));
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

  /** The list after a change of `saved` (a version of the tab's type): its row takes it, a new key goes on top. */
  private putRow(type: FinanceType, saved: FinanceRecord, isNew: boolean): void {
    if (this.currentType() !== type || this.tab() === 'approvals') return;
    const known = this.rows().some(r => keyOf(r) === keyOf(saved));
    this.rows.update(rows => upsertRow(rows, saved));
    if (isNew && !known) this.total.update(t => t + 1);
  }

  /** The list row of `record`'s scheme / course read again (after its revision draft was made or discarded). */
  private refreshRow(type: FinanceType, record: FinanceRecord): void {
    if (this.currentType() !== type || this.tab() === 'approvals') return;
    const row = this.rows().find(r => keyOf(r) === keyOf(record));
    const view = row && linkOf(row.actions, 'view');
    if (!view) return;
    this.api.follow<unknown>(view).pipe(map(r => unwrap<FinanceRecord>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: fresh => this.rows.update(rows => upsertRow(rows, fresh)) });
  }

  /** The approval queue after the draft changed: new stamp and the approve link the caller now has. */
  private patchQueue(type: FinanceType, saved: FinanceRecord): void {
    this.queue.update(list => list.map(q => q.type === type && q.id === saved.id
      // The caller saved it, so the caller is now its preparer.
      ? { ...q, concurrencyStamp: saved.concurrencyStamp, preparedBy: saved.preparedBy, blockers: saved.blockers ?? [], selfPrepared: true,
          changedAt: saved.updatedAt ?? q.changedAt, actions: { view: q.actions['view'], approve: saved.actions['approve'] ?? null } }
      : q));
  }

  private dropFromQueue(type: FinanceType, id: number): void {
    const before = this.queue().length;
    this.queue.update(list => list.filter(q => !(q.type === type && q.id === id)));
    if (this.queue().length < before) this.total.update(t => Math.max(0, t - 1));
  }

  // ------------------------------------------------------------------ view / history

  openView(type: FinanceType, actions: ApiLinks, name: 'view' | 'pending' = 'view'): void {
    const link = linkOf(actions, name);
    if (!link) return;
    this.api.follow<unknown>(link).pipe(map(r => unwrap<FinanceRecord>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: record => this.viewed.set({ type, record }),
      error: (err: unknown) => this.notifications.error(this.message(err, 'The record could not be opened.'))
    });
  }

  openHistory(type: FinanceType, record: FinanceRecord): void {
    const link = linkOf(record.actions, 'history');
    if (!link) return;
    this.api.follow<unknown>(link).pipe(map(r => unwrap<FinanceHistory>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: h => {
        const versions = (h.versions ?? []).map(v => (isScheme(v)
          ? {
              ...v, budgetText: rupees(v.budget), emdText: rupees(v.emdAmount), processFeeText: rupees(v.processFee),
              effectiveText: this.inForce(v), savedText: `${v.preparedBy} · ${dateText(v.createdAt)}`
            }
          : { ...v, feeText: rupees(v.classFeeC), hostelText: v.hostels.map(x => `${x.residentialCategory}: ${rupees(x.hostelFeeH)}`).join(', ') || '-', effectiveText: this.inForce(v) }));
        const entries = (h.entries ?? []).map(x => ({
          ...x, atText: dateText(x.at), amountText: rupees(x.amount), availableText: rupees(x.availableAfter), source: `${x.sourceType} ${x.sourceId}`
        }));
        this.history.set({ type, title: nameOf(record), versions: versions as FinanceRecord[], account: h.account, entries: entries as never });
      },
      error: (err: unknown) => this.notifications.error(this.message(err, 'The history could not be loaded.'))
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
        if (e.type === 'scheme') {
          // In force at once. An edit is the scheme's next version: it takes the scheme's row, on top (newest change first).
          if (this.tab() === 'schemes') this.rows.update(rows => [saved, ...removeRow(rows, saved)]);
          if (!e.record) this.total.update(t => t + 1);
          this.notifications.success(`${nameOf(saved)} ${saved.versionLabel} saved and in force.`);
          return;
        }
        if (e.record) {
          // The list row is this draft (a new course) or the version in force (a revision: unchanged).
          if (this.rows().some(r => r.id === saved.id)) this.putRow(e.type, saved, false);
          this.patchQueue(e.type, saved);
        } else {
          this.putRow(e.type, saved, true);
        }
        this.notifications.success(`${nameOf(saved)} ${saved.versionLabel} saved as a draft.`);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.editorError.set(this.message(err, e.type === 'scheme' ? 'The Scheme Finance could not be saved.' : 'The draft could not be saved.'));
      }
    });
  }

  // ------------------------------------------------------------------ approve / revise / delete

  async approve(type: FinanceType, record: FinanceRecord): Promise<void> {
    const link = linkOf(record.actions, 'approve');
    if (!link || this.busy()) return;
    const ok = await this.popup.confirm({
      title: `Approve ${record.versionLabel}`,
      message: `${nameOf(record)}: this version comes into force today${record.version > 1 ? ' and replaces the approved one' : ''}.`,
      confirmLabel: 'Approve'
    });
    if (ok) this.runApprove(type, record.id, link);
  }

  async approveQueued(item: FinanceApproval): Promise<void> {
    const link = linkOf(item.actions, 'approve');
    if (!link || this.busy()) return;
    const ok = await this.popup.confirm({
      title: `Approve ${item.versionLabel}`,
      message: `${item.name}: ${item.summary}. It comes into force today${item.isRevision ? ' and replaces the approved version' : ''}.`,
      confirmLabel: 'Approve'
    });
    if (ok) this.runApprove(item.type, item.id, link);
  }

  private runApprove(type: FinanceType, id: number, link: ApiLink): void {
    this.busy.set(true);
    this.api.follow<unknown>(link).pipe(map(r => unwrap<FinanceRecord>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: approved => {
        this.busy.set(false);
        this.putRow(type, approved, false);
        this.dropFromQueue(type, id);
        if (this.viewed()?.record.id === id) this.viewed.set({ type, record: approved });
        this.notifications.success(`${nameOf(approved)} ${approved.versionLabel} approved.`);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notifications.error(this.message(err, 'The draft could not be approved.'));
      }
    });
  }

  revise(type: FinanceType, record: FinanceRecord): void {
    const link = linkOf(record.actions, 'revise');
    if (!link || this.busy()) return;
    this.busy.set(true);
    this.api.follow<unknown>(link).pipe(map(r => unwrap<FinanceRecord>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: draft => {
        this.busy.set(false);
        this.viewed.set(null);
        this.refreshRow(type, draft);
        this.notifications.success(`${nameOf(draft)} ${draft.versionLabel} draft made. Change it and save.`);
        this.openEdit(type, draft);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notifications.error(this.message(err, 'The revision could not be made.'));
      }
    });
  }

  async remove(type: FinanceType, record: FinanceRecord): Promise<void> {
    const link = linkOf(record.actions, 'delete');
    if (!link || this.busy()) return;
    const revision = record.version > 1;
    const ok = await this.popup.confirm({
      title: revision ? `Discard ${record.versionLabel}` : 'Delete Draft',
      message: revision
        ? `${nameOf(record)}: the revision draft is discarded; the approved version stays in force.`
        : `${nameOf(record)}: the draft is deleted.`,
      confirmLabel: revision ? 'Discard' : 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    this.busy.set(true);
    this.api.follow<unknown>(link).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        if (this.viewed()?.record.id === record.id) this.viewed.set(null);
        this.dropFromQueue(type, record.id);
        if (this.rows().some(r => r.id === record.id)) {
          this.rows.update(rows => removeRow(rows, record));
          this.total.update(t => Math.max(0, t - 1));
        } else {
          this.refreshRow(type, record);
        }
        this.notifications.success(revision ? 'Revision draft discarded.' : 'Draft deleted.');
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.notifications.error(this.message(err, 'The draft could not be deleted.'));
      }
    });
  }
}
