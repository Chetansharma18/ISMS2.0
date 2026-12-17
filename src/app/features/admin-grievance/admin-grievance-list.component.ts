import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  FilterTabsComponent,
  IconComponent,
  PageHeaderComponent,
  PageShellComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../orders/order-api';
import { GrievanceDetailComponent } from '../grievance/grievance-detail.component';
import {
  GrievanceDetail,
  GrievanceListItem,
  GrievanceOfficer,
  GrievanceOptions,
  GrievancePage,
  grievanceListParams,
  grievanceStatusTabs,
  grievanceStatusVariant
} from '../grievance/grievance.models';

/**
 * Grievance Management (`/admin/grievance`, GrievanceManagement): every grievance raised on the portal, filtered by
 * status, scheme, issue type, priority and officer; each ticket (`?id=`) is assigned, answered, resolved or closed.
 * Which steps show is decided by the backend (`actions` of the ticket). Backend: /api/grievances.
 */
@Component({
  selector: 'app-admin-grievance-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ButtonComponent,
    DropdownComponent,
    FilterTabsComponent,
    IconComponent,
    PageHeaderComponent,
    PageShellComponent,
    StatusBadgeComponent,
    TableComponent,
    GrievanceDetailComponent
  ],
  template: `
    @if (selected(); as ticket) {
      <app-grievance-detail [ticket]="ticket" [options]="options()" [desk]="true" backLabel="Back to Grievance Management"
        (back)="closeTicket()" (changed)="selected.set($event)" />
    } @else {
      <app-page-shell>
        <app-page-header
          title="Grievance Management"
          [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Grievance Management' }]"
          [searchable]="true"
          searchPlaceholder="Search ticket no., raiser, title, description, scheme..."
          [searchQuery]="search"
          (searchQueryChange)="onSearch($event)"
        />

        @if (error()) { <p class="mb-3 text-sm text-rose-700" role="alert">{{ error() }}</p> }

        <div class="mb-3 grid grid-cols-12 gap-3 items-end">
          <div class="col-span-12 sm:col-span-6 lg:col-span-4">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="dg-scheme">Scheme</label>
            <app-dropdown inputId="dg-scheme" size="sm" [options]="schemeOptions()" [value]="schemeFilter" [clearable]="true" [searchable]="true"
              placeholder="All" (valueChange)="schemeFilter = $event; load(1)" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-2">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="dg-type">Issue Type</label>
            <app-dropdown inputId="dg-type" size="sm" [options]="issueTypeOptions()" [value]="issueTypeFilter" [clearable]="true" placeholder="All"
              (valueChange)="issueTypeFilter = $event; load(1)" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-2">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="dg-priority">Priority</label>
            <app-dropdown inputId="dg-priority" size="sm" [options]="priorityOptions()" [value]="priorityFilter" [clearable]="true" placeholder="All"
              (valueChange)="priorityFilter = $event; load(1)" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-3">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="dg-assigned">Assigned To</label>
            <app-dropdown inputId="dg-assigned" size="sm" [options]="assignedOptions()" [value]="assignedFilter" [clearable]="true" [searchable]="true"
              placeholder="Anyone" (valueChange)="assignedFilter = $event; load(1)" />
          </div>
        </div>

        <app-filter-tabs class="mb-3" [options]="statusTabs()" [value]="status()" (valueChange)="setStatus($event)" />

        <app-table [columns]="columns" [data]="page()?.items ?? []" [loading]="loading()" itemUnit="grievances" [pagination]="true"
          [pageSize]="page()?.pageSize ?? 20" [totalItems]="page()?.totalCount ?? 0" [page]="page()?.page ?? 1" (pageChange)="load($event)"
          emptyMessage="No grievances match."
          [customTemplates]="{ ticketNo: ticketTpl, createdAt: dateTpl, title: titleTpl, status: statusTpl, action: actionTpl }" />
      </app-page-shell>
    }

    <ng-template #ticketTpl let-row><span class="font-medium text-slate-800 tabular-nums whitespace-nowrap">{{ row.ticketNo }}</span></ng-template>
    <ng-template #dateTpl let-row><span class="whitespace-nowrap">{{ row.createdAt | date: 'dd/MM/yyyy hh:mm a' }}</span></ng-template>
    <ng-template #titleTpl let-row>
      <span class="block font-medium text-slate-800">{{ row.title }}</span>
      <span class="block text-[11px] text-slate-500 line-clamp-2">{{ row.schemeName || 'General' }} · {{ row.issueType }} · {{ row.description }}</span>
    </ng-template>
    <ng-template #statusTpl let-row><app-status-badge [variant]="statusVariant(row.status)">{{ row.statusLabel }}</app-status-badge></ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open grievance" (click)="openTicket(row.id)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>
  `
})
export class AdminGrievanceListComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.GRIEVANCES;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly statusVariant = grievanceStatusVariant;
  readonly options = signal<GrievanceOptions | null>(null);
  readonly officers = signal<GrievanceOfficer[]>([]);
  readonly page = signal<GrievancePage | null>(null);
  readonly selected = signal<GrievanceDetail | null>(null);
  readonly status = signal('All');
  readonly loading = signal(false);
  readonly error = signal('');
  search = '';
  schemeFilter = '';
  issueTypeFilter = '';
  priorityFilter = '';
  assignedFilter = '';

  readonly schemeOptions = computed<DropdownItem[]>(() => [
    { value: '0', label: 'General' },
    ...(this.options()?.schemes ?? []).map(s => ({ value: String(s.id), label: s.name }))
  ]);
  readonly issueTypeOptions = computed<DropdownItem[]>(() => (this.options()?.issueTypes ?? []).map(t => ({ value: t.value, label: t.label })));
  readonly priorityOptions = computed<DropdownItem[]>(() => (this.options()?.priorities ?? []).map(p => ({ value: p.value, label: p.label })));
  readonly assignedOptions = computed<DropdownItem[]>(() => [
    { value: 'me', label: 'Me' },
    { value: 'none', label: 'Not assigned' },
    ...this.officers().map(o => ({ value: o.ssoId, label: o.name }))
  ]);
  readonly statusTabs = computed(() => grievanceStatusTabs(this.options()?.statuses ?? [], this.page()?.byStatus));

  readonly columns: TableColumn<GrievanceListItem>[] = [
    { key: 'ticketNo', label: 'Ticket No.', type: 'custom' },
    { key: 'createdAt', label: 'Raised On', type: 'custom' },
    { key: 'raisedByName', label: 'Raised By' },
    { key: 'title', label: 'Grievance', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'priority', label: 'Priority', align: 'center' },
    { key: 'assignedToName', label: 'Assigned To' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Open', type: 'custom', align: 'center', width: 'w-px' }
  ];

<<<<<<< HEAD
=======
  readonly statusDropdownOptions = [
    { value: 'ALL', label: 'All Status' },
    ...this.statusOptions.map(st => ({ value: st, label: st }))
  ];

  readonly isFiltered = computed(() =>
    this.selectedScheme() !== 'ALL' ||
    this.selectedIssueType() !== 'ALL' ||
    this.selectedStatus() !== 'ALL'
  );

  readonly grievanceColumns: TableColumn<AdminGrievance>[] = [
    { key: 'sNo', label: 'Sr No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'userName', label: 'User Name', cellClass: 'font-normal text-sky-700 min-w-[120px]' },
    { key: 'schemeName', label: 'Scheme', type: 'custom', cellClass: 'font-normal min-w-[170px]' },
    { key: 'submittedAt', label: 'Date & Time', align: 'center', type: 'custom', width: 'w-24' },
    { key: 'title', label: 'Title', cellClass: 'font-normal text-slate-800 min-w-[120px]' },
    { key: 'description', label: 'Description', cellClass: 'font-normal text-slate-700 min-w-[180px]' },
    { key: 'issueType', label: 'Issue Type', align: 'center', cellClass: 'whitespace-nowrap font-normal text-slate-700' },
    { key: 'attachment', label: 'Attachment', align: 'center', type: 'custom' },
    { key: 'status', label: 'Status', align: 'center', type: 'status', badgeVariantMap: GRIEVANCE_STATUS_BADGE, width: 'w-28 min-w-[100px]' },
    { key: 'viewAction', label: 'View', align: 'center', width: 'w-16', type: 'custom' }
  ];

  // Admin rows are keyed by their serial number.
  private readonly repo = inject(DataEngineService).for<AdminGrievance>('ADMIN_GRIEVANCES', { idKey: 'sNo' });

  readonly grievances = signal<AdminGrievance[]>([]);

  readonly schemeOptions = computed(() => {
    const set = new Set<string>(DEFAULT_GRIEVANCE_SCHEMES);
    for (const g of this.grievances()) {
      if (g.schemeName) set.add(g.schemeName);
    }
    return Array.from(set);
  });

  getSchemeCount(scheme: string): number {
    return this.grievances().filter(g => g.schemeName === scheme).length;
  }

  resetFilters(): void {
    this.selectedScheme.set('ALL');
    this.selectedIssueType.set('ALL');
    this.selectedStatus.set('ALL');
  }

  readonly filteredGrievances = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const scheme = this.selectedScheme();
    const issue = this.selectedIssueType();
    const status = this.selectedStatus();

    return this.grievances().filter(g => {
      if (scheme !== 'ALL' && g.schemeName !== scheme) return false;
      if (issue !== 'ALL' && g.issueType !== issue) return false;
      if (status !== 'ALL' && g.status !== status) return false;
      if (q) {
        const matches =
          (g.userName && g.userName.toLowerCase().includes(q)) ||
          (g.schemeName && g.schemeName.toLowerCase().includes(q)) ||
          (g.title && g.title.toLowerCase().includes(q)) ||
          (g.description && g.description.toLowerCase().includes(q)) ||
          (g.issueType && g.issueType.toLowerCase().includes(q)) ||
          (g.status && g.status.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  });

>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  constructor() {
    this.api
      .call<unknown>(this.e.OPTIONS)
      .pipe(map(r => unwrap<GrievanceOptions>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: o => this.options.set(o),
        error: (err: unknown) => this.error.set(err instanceof ApiError ? err.message : 'The grievance options could not be loaded.')
      });
    // The officer filter needs GrievanceManagement POST; without it the list only offers "Me" and "Not assigned".
    this.api.call<unknown>(this.e.OFFICERS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.officers.set(itemsOf<GrievanceOfficer>(r)),
      error: () => {}
    });
    this.load(1);
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(q => {
      const id = Number(q.get('id'));
      if (id > 0) this.fetchTicket(id);
      else this.selected.set(null);
    });
  }

  onSearch(value: string): void {
    this.search = value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), 350);
  }

  setStatus(status: string): void {
    this.status.set(status);
    this.load(1);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set('');
    const params = grievanceListParams({
      status: this.status(),
      search: this.search,
      schemeId: this.schemeFilter === '' ? null : Number(this.schemeFilter),
      issueType: this.issueTypeFilter,
      priority: this.priorityFilter,
      assigned: this.assignedFilter,
      page,
      pageSize: 20
    });
    this.api
      .call<unknown>(this.e.DESK, { params })
      .pipe(map(r => unwrap<GrievancePage>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.page.set(p);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(err instanceof ApiError ? err.message : 'The grievances could not be loaded.');
        }
      });
  }

  openTicket(id: number): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { id } });
  }

  closeTicket(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
    this.load(this.page()?.page ?? 1);
  }

  private fetchTicket(id: number): void {
    this.api
      .call<unknown>(this.e.GET, { id })
      .pipe(map(r => unwrap<GrievanceDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => this.selected.set(t),
        error: (err: unknown) => {
          this.notifications.error(err instanceof ApiError ? err.message : 'The grievance could not be opened.');
          void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
        }
      });
  }
}
