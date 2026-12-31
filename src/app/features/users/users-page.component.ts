import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, expand, map, reduce } from 'rxjs';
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
  SubPageComponent,
  TableColumn, DateInputComponent } from '../../shared';
import type { DropdownItem } from '../../shared/components/dropdown/dropdown.component';
import { setQueryParam, watchQueryParam } from '../../shared/utils/query-param-sync.util';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { humanizeRoleName } from '../../core/auth/sso-session.util';
import { PortalUser, formatUserDate, userMatches } from '../../core/models/portal-user.normalizer';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { FilterChoice, filterChoices, pagedItems } from '../admin-master/role-permissions.util';
import { UsersApiService } from './users-api.service';
import {
  AssignedRole,
  UserRoleListRow,
  formatRoleDuration,
  isInactiveRoleLabel,
  rolesWithout,
  toUserRoleListRow,
  toUserRoleListRows
} from './user-roles.util';
import { FormsModule } from '@angular/forms';

interface UserRow extends PortalUser {
  sNo: number;
  assignedRoles: AssignedRole[];
}

interface DetailField {
  label: string;
  value: string;
}

/** Filter value for users who have no role yet. */
const NO_ROLE = '__none__';
/** Page size when reading role assignments and role filter choices from GET /api/roles/users. */
const ROLE_PAGE_SIZE = 100;
const MAX_ROLE_PAGES = 50;

/**
 * Unified Users & Roles screen: combines registered portal users (`/api/users`) with role assignment,
 * validity periods, and revocation (`/api/roles/users`) in one table and one sidebar item.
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
        @if (canAssign()) {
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
        subtitle="View registered portal users, their SSO profile details, designations, and manage assigned roles."
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Users & Roles' }]"
        searchPlaceholder="Search name, SSO ID, email, mobile or role..."
        [filterState]="filterState"
        [searchFields]="searchFields"
        [(searchField)]="searchField"
        [filters]="filterConfigs()"
        [columns]="columns()"
        [data]="rows()"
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
            [class.pr-2.5]="!canRevoke() || role.id <= 0"
            [class.pr-1]="canRevoke() && role.id > 0"
            [title]="roleTooltip(role)"
          >
            <span>{{ roleLabel(role.name) }}{{ role.isActive ? '' : ' (inactive)' }}</span>
            @if (roleDuration(role); as duration) {
              <span class="text-[10px] font-normal opacity-75">({{ duration }})</span>
            }
            @if (canRevoke() && role.id > 0) {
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
      <div class="flex items-center justify-center gap-1.5 whitespace-nowrap">
        <button appButton variant="outline" size="xs" type="button" (click)="$event.stopPropagation(); open(row)">
          <app-icon name="eye" size="xs" />
          <span>View</span>
        </button>
        @if (canAssign()) {
          <button appButton variant="outline" size="xs" type="button" (click)="$event.stopPropagation(); openAssign(row)">
            <app-icon name="plus" size="xs" />
            <span>Add Role</span>
          </button>
        }
      </div>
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
  readonly users = signal<PortalUser[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly selected = signal<PortalUser | null>(null);
  readonly roleAssignments = signal<ReadonlyMap<number, AssignedRole[]>>(new Map());
  readonly roleChoices = signal<FilterChoice[]>([]);

  readonly canAssign = computed(() => this.tableAccess.can('UserRoles', 'POST'));
  readonly canRevoke = computed(() => this.tableAccess.can('UserRoles', 'PUT'));

  readonly roleNames = computed(() => [...new Set(this.users().flatMap(u => u.roles.map(r => r.name)))].sort());
  readonly filterConfigs = computed<MasterFilterConfig[]>(() => [
    {
      key: 'role',
      label: 'Role',
      placeholder: 'All roles',
      searchable: true,
      choices: [...this.roleNames().map(r => ({ value: r, label: this.roleLabel(r) })), { value: NO_ROLE, label: 'No role' }]
    },
    {
      key: 'hasRoles',
      label: 'Has roles',
      placeholder: 'All users',
      choices: [
        { value: 'with', label: 'With roles' },
        { value: 'without', label: 'Without roles' }
      ]
    }
  ]);

  /** "Search by" choices (Created By / Updated By are added by the list page for Audit Log readers). */
  protected readonly searchFields = [
    { value: 'name', label: 'Name' },
    { value: 'ssoId', label: 'SSO ID' },
    { value: 'email', label: 'Email' },
    { value: 'mobile', label: 'Mobile' }
  ];
  /** The chosen Search by field; '' = every field (name, SSO ID, email, mobile, role). */
  protected readonly searchField = signal('');

  readonly rows = computed<UserRow[]>(() => {
    const roleFilter = this.filterState.filterValues()['role'] || '';
    const hasRoles = this.filterState.filterValues()['hasRoles'] || '';
    const q = this.filterState.searchQuery();
    const field = this.searchField();
    const term = q.trim().toLowerCase();
    const assignments = this.roleAssignments();
    return this.users()
      .filter(u => (!roleFilter ? true : roleFilter === NO_ROLE ? u.roles.length === 0 : u.roles.some(r => r.name === roleFilter)))
      .filter(u => (!hasRoles ? true : hasRoles === 'with' ? u.roles.length > 0 : u.roles.length === 0))
      .filter(u =>
        field && term
          ? String((u as unknown as Record<string, unknown>)[field] ?? '').toLowerCase().includes(term)
          : userMatches(u, q)
      )
      .map((u, i) => ({
        ...u,
        sNo: i + 1,
        assignedRoles: assignments.get(u.id) ?? u.roles.map(r => ({ id: r.id, name: r.name, isActive: true }))
      }));
  });

  readonly columns = computed<TableColumn<UserRow>[]>(() => [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'name', label: 'Name / SSO ID', type: 'custom' },
    { key: 'email', label: 'Email', cellClass: 'whitespace-nowrap text-slate-700' },
    { key: 'mobile', label: 'Mobile', cellClass: 'whitespace-nowrap tabular-nums text-slate-700', format: v => (v as string) || '-' },
    { key: 'designation', label: 'Designation', cellClass: 'text-slate-700', format: (_v, row) => [row.designation, row.department].filter(Boolean).join(', ') || '-' },
    { key: 'roles', label: 'Roles', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'lastLogin', label: 'Last Login', cellClass: 'whitespace-nowrap text-slate-600', format: v => formatUserDate(v as string | null) },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: this.canAssign() ? 'min-w-[175px]' : 'w-28' }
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
      const found = this.users().find(u => String(u.id) === id);
      if (found) this.open(found, false);
    });

    this.api
      .loadAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: users => {
          this.users.set(users);
          this.loading.set(false);
          if (this.pendingUserId) {
            const found = users.find(u => String(u.id) === this.pendingUserId);
            if (found) this.open(found, false);
          }
        },
        error: () => this.loading.set(false)
      });

    if (this.tableAccess.can('UserRoles', 'GET')) {
      this.loadRoleAssignments();
    }
  }

  private loadRoleAssignments(): void {
    const read = (n: number) =>
      this.http
        .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.LIST, {
          params: { page: n, pageSize: ROLE_PAGE_SIZE, ...(n === 1 ? { filter: true } : {}) },
          flags: { skipCache: true, skipLoading: true }
        })
        .pipe(map(res => ({ n, res, ...pagedItems(res) })));

    read(1)
      .pipe(
        expand(p => (p.n < p.totalPages && p.n < MAX_ROLE_PAGES ? read(p.n + 1) : EMPTY)),
        reduce((all, p) => {
          if (p.n === 1) this.roleChoices.set(filterChoices(p.res, 'roleId'));
          return [...all, ...p.items];
        }, [] as unknown[]),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: items => {
          const mapByUser = new Map<number, AssignedRole[]>();
          for (const row of toUserRoleListRows(items)) {
            mapByUser.set(row.userId, row.roles);
          }
          this.roleAssignments.set(mapByUser);
        },
        error: () => {}
      });
  }

  protected assignedRolesOf(user: PortalUser): AssignedRole[] {
    return this.roleAssignments().get(user.id) ?? user.roles.map(r => ({ id: r.id, name: r.name, isActive: true }));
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

  /** Shows the row at once, then the full record from GET /api/users/{id}. */
  open(user: PortalUser, updateUrl = true): void {
    this.selected.set(user);
    if (updateUrl && user.id) setQueryParam(this.router, this.route, 'user', String(user.id));
    if (!user.id) return;
    this.api
      .get(user.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: full => {
          if (this.selected()?.id === user.id) this.selected.set(full);
        },
        error: () => {}
      });
  }

  close(): void {
    this.selected.set(null);
    setQueryParam(this.router, this.route, 'user', null);
  }

  private applySavedRoleRow(response: unknown): UserRoleListRow | null {
    const saved = toUserRoleListRow(response);
    if (!saved.userId) return null;
    this.roleAssignments.update(current => {
      const next = new Map(current);
      next.set(saved.userId, saved.roles);
      return next;
    });
    const nextPortalRoles = saved.roles.map(r => ({ id: r.id, name: r.name }));
    this.users.update(list => list.map(u => (u.id === saved.userId ? { ...u, roles: nextPortalRoles } : u)));
    const sel = this.selected();
    if (sel?.id === saved.userId) {
      this.selected.set({ ...sel, roles: nextPortalRoles });
    }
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
    if (this.roleChoices().length === 0 && this.tableAccess.can('UserRoles', 'GET')) {
      this.loadRoleAssignments();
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
