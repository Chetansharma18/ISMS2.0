import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { MasterFilterBarComponent, SectionCardComponent, StatusBadgeComponent, TableColumn, TableComponent } from '../../shared';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { pagedItems } from '../admin-master/role-permissions.util';
import { toUserRoleListRows } from './user-roles.util';
import { RoleUserFilter, RoleUserRow, filterRoleUsers, roleUserCounts, roleUserRows } from './role-users.util';

/** The backend allows at most 100 rows per page; this bounds the paging loop (10,000 users). */
const PAGE_SIZE = 100;
const MAX_PAGES = 100;

const FILTERS: MasterFilterConfig[] = [
  {
    key: 'status',
    label: 'Status',
    type: 'select',
    choices: [
      { value: 'Active', label: 'Active now' },
      { value: 'Scheduled', label: 'Starts later' }
    ]
  },
  {
    key: 'duration',
    label: 'Duration',
    type: 'select',
    choices: [
      { value: 'limited', label: 'Time-bound' },
      { value: 'none', label: 'No time limit' }
    ]
  }
];

/**
 * Roles > View: every user holding the role (GET /api/roles/users?roleId=, all pages), with when and by whom the role
 * was given, its duration (valid from / to) and whether it holds now. Searched and filtered on the screen.
 * The backend leaves out roles whose duration has ended, so "Expired" never shows here.
 */
@Component({
  selector: 'app-role-users-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MasterFilterBarComponent, SectionCardComponent, StatusBadgeComponent, TableComponent],
  template: `
    <app-section-card
      collapsible
      [(open)]="open"
      [title]="'Users with this Role (' + counts().total + ')'"
      [subtitle]="subtitle()"
    >
      <app-master-filter-bar
        [(searchQuery)]="search"
        searchPlaceholder="Search name, SSO ID, email, mobile or given by..."
        [showStatusFilter]="false"
        [filters]="filters"
        [(filterValues)]="filterValues"
        [totalCount]="rows().length"
        [filteredCount]="shown().length"
        itemUnit="users"
        (resetFilters)="reset()"
      />
      <app-table
        [columns]="columns"
        [data]="shown()"
        [loading]="loading()"
        [pagination]="true"
        [pageSize]="10"
        itemUnit="users"
        [emptyMessage]="rows().length === 0 ? 'No user has this role yet.' : 'No user matches the search or filters.'"
        [customTemplates]="{ status: statusTpl }"
      />

      <ng-template #statusTpl let-row>
        <app-status-badge [variant]="row.status === 'Active' ? 'success' : 'warning'">
          {{ row.status === 'Active' ? 'Active' : 'Starts later' }}
        </app-status-badge>
      </ng-template>
    </app-section-card>
  `
})
export class RoleUsersPanelComponent implements OnInit {
  private readonly http = inject(HttpService);
  private readonly destroyRef = inject(DestroyRef);

  /** The role whose users are listed (its id). */
  readonly roleId = input.required<string>();

  readonly open = signal(true);
  readonly loading = signal(true);
  readonly rows = signal<RoleUserRow[]>([]);
  readonly search = signal('');
  readonly filterValues = signal<Record<string, string>>({});
  protected readonly filters = FILTERS;

  readonly shown = computed(() => {
    const values = this.filterValues();
    const filter: RoleUserFilter = {
      search: this.search(),
      status: (values['status'] ?? '') as RoleUserFilter['status'],
      duration: (values['duration'] ?? '') as RoleUserFilter['duration']
    };
    return filterRoleUsers(this.rows(), filter);
  });

  readonly counts = computed(() => roleUserCounts(this.rows()));

  /** "3 active now, 1 starts later, 2 time-bound" (only the parts that apply). */
  readonly subtitle = computed(() => {
    if (this.loading()) return 'Loading the users of this role...';
    const c = this.counts();
    if (c.total === 0) return 'Nobody holds this role yet.';
    const parts = [`${c.active} active now`];
    if (c.scheduled > 0) parts.push(`${c.scheduled} start later`);
    if (c.timeBound > 0) parts.push(`${c.timeBound} time-bound`);
    return parts.join(', ') + '. When and by whom the role was given, and for how long.';
  });

  protected readonly columns: TableColumn<RoleUserRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'name', label: 'Name' },
    { key: 'ssoId', label: 'SSO ID' },
    { key: 'email', label: 'Email' },
    { key: 'mobile', label: 'Mobile' },
    { key: 'givenOn', label: 'Given On', cellClass: 'tabular-nums' },
    { key: 'givenBy', label: 'Given By' },
    { key: 'duration', label: 'Duration', cellClass: 'tabular-nums' },
    { key: 'remaining', label: 'Time Left' },
    { key: 'status', label: 'Status', type: 'custom' }
  ];

  ngOnInit(): void {
    this.load();
  }

  reset(): void {
    this.search.set('');
    this.filterValues.set({});
  }

  /** Every user of the role, page after page (the backend sends at most 100 per page). */
  private load(): void {
    const roleId = this.roleId();
    const page = (n: number) =>
      this.http
        .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.LIST, {
          params: { roleId, page: n, pageSize: PAGE_SIZE },
          flags: { skipCache: true, skipLoading: true }
        })
        .pipe(map(res => ({ n, ...pagedItems(res) })));
    this.loading.set(true);
    page(1)
      .pipe(
        expand(p => (p.n < p.totalPages && p.n < MAX_PAGES ? page(p.n + 1) : EMPTY)),
        reduce((all, p) => [...all, ...p.items], [] as unknown[]),
        map(items => roleUserRows(toUserRoleListRows(items), Number(roleId))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: rows => {
          this.rows.set(rows);
          this.loading.set(false);
        },
        // The HTTP layer shows the error; the table shows it is empty.
        error: () => this.loading.set(false)
      });
  }
}
