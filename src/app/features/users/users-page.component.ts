import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  FilterEngineService,
  IconComponent,
  ListPageComponent,
  MasterFilterConfig,
  ModalComponent,
  RowAction,
  RowActionsComponent,
  SubPageComponent,
  TableColumn, DateInputComponent } from '../../shared';
import type { DropdownItem } from '../../shared/components/dropdown/dropdown.component';
import { setQueryParam, watchQueryParam } from '../../shared/utils/query-param-sync.util';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { humanizeRoleName } from '../../core/auth/sso-session.util';
import { PortalUser, formatUserDate } from '../../core/models/portal-user.normalizer';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import type { FilterChoice } from '../admin-master/role-permissions.util';
import { toPaginated } from '../../core/http/response-adapter';
import { toModuleFilters } from '../modules/table-module.util';
import { DateRange, EMPTY_DATE_RANGE } from '../../shared/utils/list-view.util';
import { UserListRow, toUserListRows, usersListParams } from './users-list.util';
import { UsersApiService } from './users-api.service';
import {
  AssignedRole,
  UserRoleListRow,
  formatRoleDuration,
  isInactiveRoleLabel,
  rolesWithout,
  toUserRoleListRow
} from './user-roles.util';
import { FormsModule } from '@angular/forms';

interface DetailField {
  label: string;
  value: string;
}

/**
 * Unified Users & Roles screen. The backend drives the list (GET /api/users): it searches, filters (role, has roles,
 * dates) and pages it, sends the filters with filter=true, each user's current roles with their validity, and the
 * actions the caller may take (assignRole, setRoles). Roles are given and taken away on `/api/roles/users`.
 */
@Component({
  selector: 'app-users-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DateInputComponent, 
    NgTemplateOutlet,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    DropdownComponent,
    IconComponent,
    ListPageComponent,
    ModalComponent,
    RowActionsComponent,
    SubPageComponent
  ],
  template: `
    @if (selected(); as user) {
      <app-sub-page
        [title]="user.name || user.ssoId"
        [subtitle]="user.ssoId"
        [tabularSubtitle]="true"
        backLabel="Back to Users & Roles"
        (back)="close()"
      >
        @if (canAssignTo(user)) {
          <button headerActions appButton size="sm" type="button" (click)="openAssign(user)">
            <app-icon name="plus" size="sm" />
            <span>Add Role</span>
          </button>
        }

        <section class="space-y-2.5">
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2">Assigned Roles</h2>
          <ng-container *ngTemplateOutlet="roleChipsTpl; context: { roles: assignedRolesOf(user), user: user }" />
        </section>

        @for (section of detailSections(); track section.title) {
          <section class="space-y-3">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2">{{ section.title }}</h2>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
              @for (field of section.fields; track field.label) {
                <app-detail-field [label]="field.label" [value]="field.value || '-'" />
              }
            </div>
          </section>
        }
      </app-sub-page>
    } @else {
      <app-list-page
        title="Users & Roles"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Users & Roles' }]"
        searchPlaceholder="Search name, SSO ID, email, mobile or role..."
        [filterState]="filterState"
        [filters]="filterConfigs()"
        [columns]="columns()"
        [data]="rows()"
        [loading]="loading()"
        [totalItems]="total()"
        [page]="page()"
        [serverDateFilter]="true"
        (pageChange)="loadPage($event)"
        (dateRangeChange)="dates.set($event)"
        itemUnit="users"
        [emptyMessage]="loading() ? 'Loading users...' : 'No users found.'"
        [customTemplates]="{ name: nameTpl, roles: rolesTpl, action: actionTpl }"
      >
        @if (canAssign()) {
          <button headerActions appButton size="sm" type="button" class="shrink-0" (click)="openAssign()">
            <app-icon name="plus" size="sm" />
            <span>Assign Role</span>
          </button>
        }
      </app-list-page>
    }

    <ng-template #nameTpl let-row>
      <div class="whitespace-nowrap py-0.5 leading-tight">
        <p class="m-0 text-[13px] font-semibold text-[#25212A]">{{ row.name || '—' }}</p>
        @if (row.ssoId) {
          <p class="m-0 mt-0.5 text-[11px] font-medium text-[#625663] tabular-nums">{{ row.ssoId }}</p>
        }
      </div>
    </ng-template>

    <!-- All roles of the user in one cell; each chip has validity dates and revoke (x) when permitted -->
    <ng-template #rolesTpl let-row>
      <div class="min-w-[220px] py-0.5">
        <ng-container *ngTemplateOutlet="roleChipsTpl; context: { roles: row.assignedRoles, user: row }" />
      </div>
    </ng-template>

    <ng-template #roleChipsTpl let-roles="roles" let-user="user">
      <div class="flex flex-wrap items-center gap-1.5">
        @for (role of roles; track role.id || role.name) {
          <span
            class="inline-flex items-center gap-1 rounded-full border py-0.5 pl-2.5 text-[11px] font-medium transition-colors"
            [class.border-[#EADCE2]]="role.isActive"
            [class.bg-[#FCF0F2]]="role.isActive"
            [class.text-[#7C0E44]]="role.isActive"
            [class.border-[#E2E8F0]]="!role.isActive"
            [class.bg-[#F8FAFC]]="!role.isActive"
            [class.text-[#64748B]]="!role.isActive"
            [class.pr-2.5]="!canRevoke(user) || role.id <= 0"
            [class.pr-1]="canRevoke(user) && role.id > 0"
            [title]="roleTooltip(role)"
          >
            <span>{{ roleLabel(role.name) }}{{ role.isActive ? '' : ' (inactive)' }}</span>
            @if (roleDuration(role); as duration) {
              <span class="text-[10px] font-normal opacity-75">({{ duration }})</span>
            }
            @if (canRevoke(user) && role.id > 0) {
              <!-- ui-guard-allow: raw-button - compact inline revoke button inside role chip -->
              <button
                type="button"
                class="inline-flex h-4 w-4 items-center justify-center rounded-full text-current/70 transition-colors hover:bg-[#7C0E44]/10 hover:text-[#7C0E44] disabled:opacity-40"
                [disabled]="busy()"
                [attr.aria-label]="'Revoke ' + roleLabel(role.name) + ' from ' + (user.name || user.ssoId)"
                [title]="'Revoke ' + roleLabel(role.name)"
                (click)="$event.stopPropagation(); revoke(user, role)"
              >
                <app-icon name="close" size="xs" />
              </button>
            }
          </span>
        } @empty {
          <span class="text-xs italic text-[#89818A]">No roles assigned</span>
        }
      </div>
    </ng-template>

    <ng-template #actionTpl let-row>
      <app-row-actions [actions]="rowActions(row)" (action)="onRowAction(row, $event)" />
    </ng-template>

    <!-- Revoke confirmation -->
    <app-action-modal
      [isOpen]="!!pendingRevoke()"
      [title]="'Revoke ' + roleLabel(pendingRevoke()?.role?.name ?? '') + ' role?'"
      [description]="revokeDescription()"
      primaryVariant="danger"
      [primaryLabel]="busy() ? 'Revoking...' : 'Revoke role'"
      [showPrimaryArrow]="false"
      secondaryLabel="Cancel"
      [reverseButtons]="true"
      [showCloseButton]="true"
      [closeOnBackdrop]="!busy()"
      [disablePrimary]="busy()"
      accentBarClass="bg-rose-600"
      maxWidthClass="max-w-[440px]"
      (primaryAction)="confirmRevoke()"
      (secondaryAction)="cancelRevoke()"
      (close)="cancelRevoke()"
    />

    @if (assignOpen()) {
      <app-modal title="Assign Role" subtitle="Give a user one more role. Their current roles are kept." size="md" [showClose]="false" (close)="closeAssign()">
        <div class="space-y-4 text-[13px]">
          <div>
            <label class="block mb-1 font-medium text-slate-700" for="assign-user">User<span class="text-rose-600 font-bold ml-0.5">*</span></label>
            <app-dropdown
              inputId="assign-user"
              [searchable]="true"
              searchPlaceholder="Search name, SSO ID or email..."
              emptyText="No user matches"
              placeholder="Select user"
              [options]="userOptions()"
              [disabled]="!!assignFixedUser()"
              [value]="assignUserId()"
              (valueChange)="pickAssignUser($event)"
              [invalid]="assignSubmitted() && !assignUserId()"
            />
            @if (assignSubmitted() && !assignUserId()) {
              <p class="mt-1 text-xs font-medium text-rose-700">Select a user.</p>
            } @else if (assignUser(); as user) {
              <p class="mt-1 text-xs text-slate-500">
                Current roles: {{ user.roles.length ? roleList(user) : 'none' }}
              </p>
            }
          </div>
          <div>
            <label class="block mb-1 font-medium text-slate-700" for="assign-role">Role<span class="text-rose-600 font-bold ml-0.5">*</span></label>
            <app-dropdown
              inputId="assign-role"
              [searchable]="true"
              searchPlaceholder="Search roles..."
              emptyText="No role matches"
              placeholder="Select role"
              [options]="assignableRoles()"
              [value]="assignRoleId()"
              (valueChange)="assignRoleId.set($event)"
              [invalid]="assignSubmitted() && !assignRoleId()"
            />
            @if (assignSubmitted() && !assignRoleId()) {
              <p class="mt-1 text-xs font-medium text-rose-700">Select a role.</p>
            } @else if (assignUser() && assignableRoles().length === 0) {
              <p class="mt-1 text-xs text-slate-500">This user already has every active role.</p>
            }
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label class="block mb-1 font-medium text-slate-700" for="assign-from">From<span class="text-rose-600 font-bold ml-0.5">*</span></label>
              <app-date-input
                inputId="assign-from"
                ariaLabel="From"
                [min]="todayDate()"
                [ngModel]="assignFrom()"
                (ngModelChange)="assignFrom.set($event)"
                [invalid]="assignSubmitted() && !!assignFromError()"
              />
              @if (assignSubmitted() && assignFromError(); as err) {
                <p class="mt-1 text-xs font-medium text-rose-700">{{ err }}</p>
              }
            </div>
            <div>
              <label class="block mb-1 font-medium text-slate-700" for="assign-to">To<span class="text-rose-600 font-bold ml-0.5">*</span></label>
              <app-date-input
                inputId="assign-to"
                ariaLabel="To"
                [min]="assignFrom() || todayDate()"
                [ngModel]="assignTo()"
                (ngModelChange)="assignTo.set($event)"
                [invalid]="assignSubmitted() && !!assignToError()"
              />
              @if (assignSubmitted() && assignToError(); as err) {
                <p class="mt-1 text-xs font-medium text-rose-700">{{ err }}</p>
              }
            </div>
          </div>
        </div>
        <ng-container modalFooter>
          <button appButton variant="outline" type="button" [disabled]="busy()" (click)="closeAssign()">Cancel</button>
          <button appButton type="button" [loading]="busy()" (click)="submitAssign()">Assign</button>
        </ng-container>
      </app-modal>
    }
  `
})
export class UsersPageComponent {
  private readonly api = inject(UsersApiService);
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly filterEngine = inject(FilterEngineService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private pendingUserId: string | null = null;

  readonly filterState = this.filterEngine.createState({ scopeKey: 'users-page' });
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly selected = signal<PortalUser | null>(null);

  /**
   * The backend searches, filters and pages the list (GET /api/users): the page shown, the total, the filters it
   * offers (availableFilters, with filter=true) and each row's actions (view, assignRole, setRoles).
   */
  readonly rows = signal<UserListRow[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly listFilters = signal<MasterFilterConfig[] | null>(null);
  /** Created / Updated date range of the list (sent to the backend). */
  readonly dates = signal<DateRange>(EMPTY_DATE_RANGE);
  private listSeq = 0;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSearch = '';

  /** Every user, for the Assign Role dialog's user picker only (read when the dialog opens without a user). */
  readonly users = signal<PortalUser[]>([]);
  private usersLoaded = false;

  /** The header's Assign Role: the caller may give roles at all (the rows say for which users). */
  readonly canAssign = computed(() => this.tableAccess.can('UserRoles', 'POST'));

  readonly filterConfigs = computed<MasterFilterConfig[]>(() => this.listFilters() ?? []);

  /** The roles the backend offers in its Role filter ("(inactive)" marks the ones that cannot be assigned). */
  readonly roleChoices = computed<FilterChoice[]>(() =>
    (this.listFilters()?.find(f => f.key === 'roleId')?.choices ?? []).map(c => ({ value: c.value, label: c.label }))
  );

  readonly columns = computed<TableColumn<UserListRow>[]>(() => [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'name', label: 'Name / SSO ID', type: 'custom' },
    { key: 'email', label: 'Email', cellClass: 'whitespace-nowrap text-slate-700' },
    { key: 'mobile', label: 'Mobile', cellClass: 'whitespace-nowrap tabular-nums text-slate-700', format: v => (v as string) || '-' },
    { key: 'designation', label: 'Designation', cellClass: 'text-slate-700', format: (_v, row) => [row.designation, row.department].filter(Boolean).join(', ') || '-' },
    { key: 'roles', label: 'Roles', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'lastLogin', label: 'Last Login', cellClass: 'whitespace-nowrap text-slate-600', format: v => formatUserDate(v as string | null) },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-28' }
  ]);

  readonly detailSections = computed<{ title: string; fields: DetailField[] }[]>(() => {
    const u = this.selected();
    if (!u) return [];
    return [
      {
        title: 'Account',
        fields: [
          { label: 'User ID', value: String(u.id || '') },
          { label: 'SSO ID', value: u.ssoId },
          { label: 'User type', value: u.userType },
          { label: 'Created', value: formatUserDate(u.createdAt) },
          { label: 'Last login', value: formatUserDate(u.lastLogin) },
          { label: 'Last updated', value: formatUserDate(u.updatedAt) }
        ]
      },
      {
        title: 'Contact',
        fields: [
          { label: 'Login email', value: u.email },
          { label: 'Mobile', value: u.mobile },
          { label: 'Official email', value: u.mailOfficial },
          { label: 'Personal email', value: u.mailPersonal }
        ]
      },
      {
        title: 'Work',
        fields: [
          { label: 'Designation', value: u.designation },
          { label: 'Department', value: u.department },
          { label: 'Employee number', value: u.employeeNumber }
        ]
      },
      {
        title: 'Personal and address',
        fields: [
          { label: 'Gender', value: u.gender },
          { label: 'Date of birth', value: u.dateOfBirth },
          { label: 'Address', value: u.postalAddress },
          { label: 'City', value: u.city },
          { label: 'State', value: u.state },
          { label: 'PIN code', value: u.postalCode }
        ]
      }
    ];
  });

  constructor() {
    watchQueryParam(this.route, 'user', this.destroyRef, id => {
      this.pendingUserId = id;
      if (!id) {
        this.selected.set(null);
        return;
      }
      if (String(this.selected()?.id ?? '') === id) return;
      const found = this.rows().find(u => String(u.id) === id);
      // A user not on the page shown: read on its own.
      this.open(found ?? ({ id: Number(id) } as PortalUser), false);
    });

    // Every search / filter / date change asks the backend for page 1 (typing waits 350 ms).
    effect(() => {
      const search = this.filterState.searchQuery();
      this.filterState.filterValues();
      this.dates();
      if (this.searchTimer) clearTimeout(this.searchTimer);
      const typed = search !== this.lastSearch;
      this.lastSearch = search;
      if (typed) this.searchTimer = setTimeout(() => untracked(() => this.loadPage(1)), 350);
      else untracked(() => this.loadPage(1));
    });
    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
    });
  }

  /** One page of GET /api/users with the current search, filters and dates. A slower earlier answer is dropped. */
  loadPage(page = 1, refreshFilters = false): void {
    const seq = ++this.listSeq;
    const askFilters = refreshFilters || this.listFilters() === null;
    const params = usersListParams(page, this.pageSize, this.filterState.searchQuery(), this.filterState.filterValues(), this.dates(), askFilters);
    this.loading.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.USERS.LIST, { params, flags: { skipCache: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (seq !== this.listSeq) return;
          const result = toPaginated<unknown>(res);
          if (askFilters) this.listFilters.set(toModuleFilters(res) ?? []);
          this.rows.set(toUserListRows(result.items, result.page, this.pageSize));
          this.total.set(result.total);
          this.page.set(result.page);
          this.loading.set(false);
          const sel = this.selected();
          const fresh = sel ? this.rows().find(r => r.id === sel.id) : null;
          if (sel && fresh) this.selected.set({ ...sel, roles: fresh.roles, ...{ assignedRoles: fresh.assignedRoles, actions: fresh.actions } } as PortalUser);
        },
        error: () => {
          if (seq === this.listSeq) this.loading.set(false);
        }
      });
  }

  private rowOf(user: PortalUser): UserListRow | null {
    const own = user as Partial<UserListRow>;
    if (own.actions) return own as UserListRow;
    return this.rows().find(r => r.id === user.id) ?? null;
  }

  /** The row's icon buttons: View always, Add Role when the backend offers assignRole. */
  protected rowActions(row: UserListRow): RowAction[] {
    return [
      { key: 'view', icon: 'eye', label: 'View' },
      ...(this.canAssignTo(row) ? [{ key: 'assign', icon: 'plus', label: 'Add Role' } as RowAction] : [])
    ];
  }

  protected onRowAction(row: UserListRow, key: string): void {
    if (key === 'view') this.open(row);
    else if (key === 'assign') this.openAssign(row);
  }

  /** Add Role for this user: the backend's assignRole action on the user's row. */
  protected canAssignTo(user: PortalUser): boolean {
    return !!this.rowOf(user)?.actions['assignRole'];
  }

  /** Revoke (x) on a role: the backend's setRoles action on the user's row. */
  protected canRevoke(user: PortalUser): boolean {
    return !!this.rowOf(user)?.actions['setRoles'];
  }

  protected assignedRolesOf(user: PortalUser): AssignedRole[] {
    return this.rowOf(user)?.assignedRoles ?? user.roles.map(r => ({ id: r.id, name: r.name, isActive: true }));
  }

  protected roleLabel(name: string): string {
    return humanizeRoleName(name);
  }

  protected roleDuration(role: AssignedRole): string {
    return formatRoleDuration(role);
  }

  protected roleTooltip(role: AssignedRole): string {
    const base = role.isActive ? this.roleLabel(role.name) : `${this.roleLabel(role.name)} (role is inactive)`;
    const duration = this.roleDuration(role);
    return duration ? `${base} • ${duration}` : base;
  }

  protected roleList(user: PortalUser): string {
    return this.assignedRolesOf(user).map(r => humanizeRoleName(r.name)).join(', ');
  }

  /** Shows the row at once, then the full record from GET /api/users/{id} (keeping the row's roles and actions). */
  open(user: PortalUser, updateUrl = true): void {
    this.selected.set(user);
    if (updateUrl && user.id) setQueryParam(this.router, this.route, 'user', String(user.id));
    if (!user.id) return;
    this.api
      .get(user.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: full => {
          const current = this.selected();
          if (current?.id !== user.id) return;
          const row = this.rowOf(current);
          this.selected.set(row ? ({ ...full, assignedRoles: row.assignedRoles, actions: row.actions, sNo: row.sNo } as PortalUser) : full);
        },
        error: () => {}
      });
  }

  close(): void {
    this.selected.set(null);
    setQueryParam(this.router, this.route, 'user', null);
  }

  /** After assigning or revoking: the open user takes the saved roles, and the page is read again from the backend. */
  private applySavedRoleRow(response: unknown): UserRoleListRow | null {
    const saved = toUserRoleListRow(response);
    if (!saved.userId) return null;
    const sel = this.selected();
    if (sel?.id === saved.userId) {
      this.selected.set({ ...sel, roles: saved.roles.map(r => ({ id: r.id, name: r.name })), assignedRoles: saved.roles } as PortalUser);
    }
    this.loadPage(this.page(), true);
    return saved;
  }

  // ---- assign role ----

  readonly assignOpen = signal(false);
  readonly assignSubmitted = signal(false);
  readonly assignUserId = signal('');
  readonly assignRoleId = signal('');
  readonly assignFrom = signal('');
  readonly assignTo = signal('');
  readonly assignFixedUser = signal<PortalUser | null>(null);

  readonly userOptions = computed<DropdownItem[]>(() => {
    const fixed = this.assignFixedUser();
    const list = fixed ? [fixed] : this.users();
    return [...list]
      .sort((a, b) => (a.name || a.ssoId).localeCompare(b.name || b.ssoId))
      .map(u => ({ value: String(u.id), label: `${u.name || u.ssoId} (${u.ssoId}${u.email ? ', ' + u.email : ''})` }));
  });

  protected assignUser(): PortalUser | null {
    const id = Number(this.assignUserId());
    if (!id) return null;
    return this.assignFixedUser()?.id === id
      ? this.assignFixedUser()
      : this.users().find(u => u.id === id) ?? null;
  }

  readonly assignableRoles = computed<DropdownItem[]>(() => {
    this.assignUserId();
    const user = this.assignUser();
    const held = new Set((user ? this.assignedRolesOf(user) : []).map(r => String(r.id)));
    return this.roleChoices()
      .filter(r => !isInactiveRoleLabel(r.label) && !held.has(r.value))
      .map(r => ({ value: r.value, label: humanizeRoleName(r.label) }));
  });

  protected todayDate(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  protected assignFromError(): string | null {
    const from = this.assignFrom();
    if (!from) return 'Select a start date.';
    if (from < this.todayDate()) return 'Start date cannot be in the past.';
    return null;
  }

  protected assignToError(): string | null {
    const to = this.assignTo();
    if (!to) return 'Select an end date.';
    if (to < this.todayDate()) return 'End date cannot be in the past.';
    if (this.assignFrom() && to < this.assignFrom()) return 'End date must be on or after start date.';
    return null;
  }

  openAssign(user?: PortalUser): void {
    this.assignFixedUser.set(user ?? null);
    this.assignUserId.set(user ? String(user.id) : '');
    this.assignRoleId.set('');
    this.assignFrom.set('');
    this.assignTo.set('');
    this.assignSubmitted.set(false);
    this.assignOpen.set(true);
    // The user picker: every user, read once (the list itself is paged on the backend).
    if (!user && !this.usersLoaded) {
      this.usersLoaded = true;
      this.api.loadAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: users => this.users.set(users),
        error: () => (this.usersLoaded = false)
      });
    }
  }

  pickAssignUser(userId: string): void {
    this.assignUserId.set(userId);
    this.assignRoleId.set('');
  }

  closeAssign(): void {
    if (this.busy()) return;
    this.assignOpen.set(false);
  }

  submitAssign(): void {
    this.assignSubmitted.set(true);
    const user = this.assignUser();
    const roleId = Number(this.assignRoleId());
    if (!user || !roleId || this.assignFromError() || this.assignToError()) return;
    const validFrom = new Date(`${this.assignFrom()}T00:00:00`).toISOString();
    const validTo = new Date(`${this.assignTo()}T23:59:59.999`).toISOString();
    const roleName = this.roleChoices().find(r => r.value === String(roleId))?.label ?? 'Role';
    this.busy.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.ASSIGN, {
        body: { userId: user.id, roleId, validFrom, validTo }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.assignOpen.set(false);
          this.applySavedRoleRow(res);
          this.tableAccess.refresh();
          this.notifications.success(`${humanizeRoleName(roleName)} assigned to ${user.name || user.ssoId}.`);
        },
        error: () => this.busy.set(false)
      });
  }

  // ---- revoke role ----

  readonly pendingRevoke = signal<{ user: PortalUser; role: AssignedRole } | null>(null);

  revoke(user: PortalUser, role: AssignedRole): void {
    this.pendingRevoke.set({ user, role });
  }

  cancelRevoke(): void {
    if (!this.busy()) this.pendingRevoke.set(null);
  }

  confirmRevoke(): void {
    const pending = this.pendingRevoke();
    if (!pending || this.busy()) return;
    const { user, role } = pending;
    const currentRow: UserRoleListRow = {
      userId: user.id,
      ssoId: user.ssoId,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      roles: this.assignedRolesOf(user),
      sNo: 0
    };
    this.busy.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.SET_ROLES, {
        id: user.id,
        body: { roleIds: rolesWithout(currentRow, role.id) }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.pendingRevoke.set(null);
          this.applySavedRoleRow(res);
          this.tableAccess.refresh();
          this.notifications.success(`${humanizeRoleName(role.name)} revoked from ${user.name || user.ssoId}.`);
        },
        error: () => this.busy.set(false)
      });
  }

  protected revokeDescription(): string {
    const pending = this.pendingRevoke();
    if (!pending) return '';
    const who = pending.user.name || pending.user.ssoId;
    const others = this.assignedRolesOf(pending.user)
      .filter(r => r.id !== pending.role.id)
      .map(r => humanizeRoleName(r.name));
    const remaining = others.length ? `They will keep: ${others.join(', ')}.` : 'They will have no role left.';
    return `${who} (${pending.user.ssoId}) will lose access given by the ${humanizeRoleName(pending.role.name)} role. ${remaining}`;
  }
}
