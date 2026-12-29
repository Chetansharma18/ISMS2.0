import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, debounceTime, distinctUntilChanged, expand, map, reduce } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  MasterFilterBarComponent,
  ModalComponent,
  PageHeaderComponent,
  PageShellComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';
import type { DropdownItem } from '../../shared/components/dropdown/dropdown.component';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { humanizeRoleName } from '../../core/auth/sso-session.util';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { toModuleFilters } from '../modules/table-module.util';
import { FilterChoice, filterChoices, pageInfo, pagedItems } from '../admin-master/role-permissions.util';
import {
  AssignedRole,
  UserRoleListRow,
  formatRoleDuration,
  isInactiveRoleLabel,
  replaceUserRow,
  rolesWithout,
  toUserRoleListRow,
  toUserRoleListRows
} from './user-roles.util';

/** Rows per page of the list. */
const LIST_PAGE_SIZE = 10;
/** Users read per page for the Assign dialog's user list (the backend allows at most 100). */
const LOOKUP_PAGE_SIZE = 100;
/** Safety stop for the Assign dialog's user list: at most this many pages. */
const MAX_LOOKUP_PAGES = 50;

/**
 * User Roles (backend UserRoles, `/api/roles/users`): which user holds which role, one row per user.
 * - the filter bar is the list's `availableFilters` (GET ?filter=true): search, role, has roles; values go back as
 *   query parameters; rows are one server page at a time, most recent assignment first;
 * - assign: POST `{ userId, roleId }`; revoke: PUT `{userId}/roles` with the roles the user keeps (no DELETE);
 *   each answer is the user's saved row, put in the table without a new fetch.
 * The backend refuses inactive roles and says why (the HTTP layer shows the message).
 */
@Component({
  selector: 'app-user-roles-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    EmptyStateComponent,
    IconComponent,
    InputDirective,
    MasterFilterBarComponent,
    ModalComponent,
    PageHeaderComponent,
    PageShellComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header title="User Roles" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'User Roles' }]">
        @if (canAssign()) {
          <button appButton size="sm" type="button" class="shrink-0" (click)="openAssign()">
            <app-icon name="plus" size="sm" />
            <span>Assign Role</span>
          </button>
        }
      </app-page-header>

      <!-- Filter bar: exactly the filters the backend returned in availableFilters -->
      @if (serverFilters().length > 0) {
        <app-master-filter-bar
          [showSearch]="false"
          [showStatusFilter]="false"
          [filters]="serverFilters()"
          [filterValues]="filterValues()"
          (filterValuesChange)="setFilters($event)"
          [totalCount]="totalCount()"
          [filteredCount]="totalCount()"
          itemUnit="users"
          (resetFilters)="setFilters({})"
        />
      }

      @if (!loading() && totalCount() === 0 && rows().length === 0) {
        <app-empty-state
          icon="users"
          title="No users found"
          [description]="hasActiveFilter() ? 'No user matches these filters. Change or reset them.' : 'No user has signed in yet.'"
        />
      } @else {
        <app-table
          [columns]="columns()"
          [data]="rows()"
          [loading]="loading()"
          [pagination]="true"
          [pageSize]="pageSize"
          [totalItems]="totalCount()"
          [page]="page()"
          (pageChange)="loadPage($event)"
          itemUnit="users"
          emptyMessage="No users found."
          [customTemplates]="{ user: userTpl, role: roleTpl, action: actionTpl }"
        />
      }
    </app-page-shell>

    <ng-template #userTpl let-row>
      <div class="whitespace-nowrap py-0.5 leading-tight">
        <p class="m-0 text-[13px] font-semibold text-[#25212A]">{{ row.name || '—' }}</p>
        @if (row.ssoId) {
          <p class="m-0 mt-0.5 text-[11px] font-medium text-[#625663] tabular-nums">{{ row.ssoId }}</p>
        }
      </div>
    </ng-template>

    <!-- All roles of the user in one cell; each chip has its own revoke (x) -->
    <ng-template #roleTpl let-row>
      <div class="flex min-w-[220px] flex-wrap items-center gap-1.5 py-0.5">
        @for (role of row.roles; track role.id) {
          <span
            class="inline-flex items-center gap-1 rounded-full border py-0.5 pl-2.5 text-[11px] font-medium transition-colors"
            [class.border-[#EADCE2]]="role.isActive"
            [class.bg-[#FCF0F2]]="role.isActive"
            [class.text-[#7C0E44]]="role.isActive"
            [class.border-[#E2E8F0]]="!role.isActive"
            [class.bg-[#F8FAFC]]="!role.isActive"
            [class.text-[#64748B]]="!role.isActive"
            [class.pr-2.5]="!canRevoke()"
            [class.pr-1]="canRevoke()"
            [title]="roleTooltip(role)"
          >
            <span>{{ roleLabel(role.name) }}{{ role.isActive ? '' : ' (inactive)' }}</span>
            @if (roleDuration(role); as duration) {
              <span class="text-[10px] font-normal opacity-75">({{ duration }})</span>
            }
            @if (canRevoke()) {
              <button
                type="button"
                class="inline-flex h-4 w-4 items-center justify-center rounded-full text-current/70 transition-colors hover:bg-[#7C0E44]/10 hover:text-[#7C0E44] disabled:opacity-40"
                [disabled]="busy()"
                [attr.aria-label]="'Revoke ' + roleLabel(role.name) + ' from ' + (row.name || row.ssoId)"
                [title]="'Revoke ' + roleLabel(role.name)"
                (click)="$event.stopPropagation(); revoke(row, role)"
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
      <div class="flex items-center justify-center whitespace-nowrap">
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
            <label class="block mb-1 font-medium text-slate-700" for="assign-user">User*</label>
            <app-dropdown
              inputId="assign-user"
              [searchable]="true"
              searchPlaceholder="Search name, SSO ID or email..."
              emptyText="No user matches"
              [placeholder]="lookupLoading() ? 'Loading users...' : 'Select user'"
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
            <label class="block mb-1 font-medium text-slate-700" for="assign-role">Role*</label>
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
              <label class="block mb-1 font-medium text-slate-700" for="assign-from">From*</label>
              <input
                appInput
                id="assign-from"
                type="date"
                [min]="todayDate()"
                [value]="assignFrom()"
                (input)="assignFrom.set($any($event.target).value)"
                [invalid]="assignSubmitted() && !!assignFromError()"
              />
              @if (assignSubmitted() && assignFromError(); as err) {
                <p class="mt-1 text-xs font-medium text-rose-700">{{ err }}</p>
              }
            </div>
            <div>
              <label class="block mb-1 font-medium text-slate-700" for="assign-to">To*</label>
              <input
                appInput
                id="assign-to"
                type="date"
                [min]="assignFrom() || todayDate()"
                [value]="assignTo()"
                (input)="assignTo.set($any($event.target).value)"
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
export class UserRolesPageComponent {
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  // ---- list ----

  /** The filter bar: the backend's `availableFilters`, read once with the first page. */
  readonly serverFilters = signal<MasterFilterConfig[]>([]);
  /** Selected filter values by the backend's filter key; sent back as query parameters. */
  readonly filterValues = signal<Record<string, string>>({});
  /** Roles from the `roleId` filter options (inactive ones marked "(inactive)"). */
  readonly roleChoices = signal<FilterChoice[]>([]);
  readonly rows = signal<UserRoleListRow[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  protected readonly pageSize = LIST_PAGE_SIZE;
  readonly loading = signal(true);
  readonly busy = signal(false);
  private loadSeq = 0;
  private readonly filterChanges$ = new Subject<Record<string, string>>();

  readonly hasActiveFilter = computed(() => Object.keys(this.queryFilters(this.filterValues())).length > 0);

  // Buttons follow the signed-in user's rights on the UserRoles table: Add = POST, revoke (set roles) = PUT.
  readonly canAssign = computed(() => this.tableAccess.can('UserRoles', 'POST'));
  readonly canRevoke = computed(() => this.tableAccess.can('UserRoles', 'PUT'));

  readonly columns = computed<TableColumn<UserRoleListRow>[]>(() => [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'user', label: 'User / SSO ID', type: 'custom', width: 'w-52' },
    { key: 'email', label: 'Email', cellClass: 'whitespace-nowrap text-[#625663]', format: (_v, row) => row.email || '—' },
    { key: 'role', label: 'Roles', type: 'custom' },
    ...(this.canAssign() ? [{ key: 'action', label: 'Action', type: 'custom' as const, align: 'center' as const, width: 'min-w-[130px]' }] : [])
  ]);

  constructor() {
    this.loadPage(1);
    // A changed filter value reads page 1 again once the user pauses typing.
    this.filterChanges$
      .pipe(
        debounceTime(400),
        map(values => JSON.stringify(this.queryFilters(values))),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.loadPage(1));
  }

  /** The filter bar changed (a value picked, typed or reset). */
  setFilters(values: Record<string, string>): void {
    this.filterValues.set(values);
    this.filterChanges$.next(values);
  }

  /**
   * GET /api/roles/users?page&pageSize&<filters>. The first request also asks for the filter definitions
   * (`filter=true`); they build the filter bar and the role choices.
   */
  loadPage(page: number): void {
    const seq = ++this.loadSeq;
    const askFilters = this.serverFilters().length === 0;
    this.loading.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.LIST, {
        params: { page, pageSize: LIST_PAGE_SIZE, ...this.queryFilters(this.filterValues()), ...(askFilters ? { filter: true } : {}) },
        flags: { skipCache: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (seq !== this.loadSeq) return;
          if (askFilters) {
            // Every dropdown the backend sends is searchable (the role list is long).
            this.serverFilters.set(
              (toModuleFilters(res) ?? []).map(f =>
                f.key === 'search'
                  ? { ...f, placeholder: 'Search user, SSO ID, email or role...' }
                  : f.type === 'select' ? { ...f, searchable: true } : f
              )
            );
            this.roleChoices.set(filterChoices(res, 'roleId'));
          }
          const info = pageInfo(res, page, LIST_PAGE_SIZE);
          this.rows.set(toUserRoleListRows(pagedItems(res).items, (info.page - 1) * info.pageSize));
          this.page.set(info.page);
          this.totalCount.set(info.totalCount);
          this.loading.set(false);
        },
        error: () => {
          if (seq === this.loadSeq) this.loading.set(false);
        }
      });
  }

  /** The filter values to send: the non-empty ones of the filters the backend offers. */
  private queryFilters(values: Record<string, string>): Record<string, string> {
    const known = new Set(this.serverFilters().map(f => f.key));
    return Object.fromEntries(Object.entries(values).filter(([k, v]) => known.has(k) && v !== '' && v != null));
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

  protected roleList(user: UserRoleListRow): string {
    return user.roles.map(r => humanizeRoleName(r.name)).join(', ');
  }

  /** A saved user row (the POST / PUT answer) shown at once, without a new fetch. */
  private applySaved(response: unknown): UserRoleListRow | null {
    const saved = toUserRoleListRow(response);
    if (!saved.userId) return null;
    this.rows.update(list => replaceUserRow(list, saved));
    this.lookupUsers.update(list => replaceUserRow(list, saved));
    return saved;
  }

  // ---- assign ----

  readonly assignOpen = signal(false);
  readonly assignSubmitted = signal(false);
  readonly assignUserId = signal('');
  readonly assignRoleId = signal('');
  readonly assignFrom = signal('');
  readonly assignTo = signal('');
  /** The user the dialog was opened for from a row ("Add role"); the user dropdown is then fixed. */
  readonly assignFixedUser = signal<UserRoleListRow | null>(null);
  /** Users for the dialog's dropdown (with their roles): every page of GET /api/roles/users, read on first open. */
  readonly lookupUsers = signal<UserRoleListRow[]>([]);
  readonly lookupLoading = signal(false);
  private lookupLoaded = false;

  readonly userOptions = computed<DropdownItem[]>(() => {
    const fixed = this.assignFixedUser();
    const users = fixed ? [fixed] : this.lookupUsers();
    return [...users]
      .sort((a, b) => (a.name || a.ssoId).localeCompare(b.name || b.ssoId))
      .map(u => ({ value: String(u.userId), label: `${u.name || u.ssoId} (${u.ssoId}${u.email ? ', ' + u.email : ''})` }));
  });

  protected assignUser(): UserRoleListRow | null {
    const id = Number(this.assignUserId());
    if (!id) return null;
    return this.assignFixedUser()?.userId === id
      ? this.assignFixedUser()
      : this.lookupUsers().find(u => u.userId === id) ?? this.rows().find(u => u.userId === id) ?? null;
  }

  /** Active roles the chosen user does not have yet. */
  readonly assignableRoles = computed<DropdownItem[]>(() => {
    this.assignUserId();
    const held = new Set((this.assignUser()?.roles ?? []).map(r => String(r.id)));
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

  openAssign(row?: UserRoleListRow): void {
    this.assignFixedUser.set(row ?? null);
    this.assignUserId.set(row ? String(row.userId) : '');
    this.assignRoleId.set('');
    this.assignFrom.set('');
    this.assignTo.set('');
    this.assignSubmitted.set(false);
    this.assignOpen.set(true);
    if (!row) this.loadLookupUsers();
  }

  pickAssignUser(userId: string): void {
    this.assignUserId.set(userId);
    this.assignRoleId.set('');
  }

  closeAssign(): void {
    if (this.busy()) return;
    this.assignOpen.set(false);
  }

  /** POST /api/roles/users `{ userId, roleId, validFrom, validTo }`; the answer is the user's saved row. */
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
        body: { userId: user.userId, roleId, validFrom, validTo }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.assignOpen.set(false);
          const saved = this.applySaved(res);
          // A user not on this page (assigned from the dialog's own list) shows on page 1, newest first.
          if (saved && !this.rows().some(r => r.userId === saved.userId)) this.loadPage(1);
          this.tableAccess.refresh();
          this.notifications.success(`${humanizeRoleName(roleName)} assigned to ${user.name || user.ssoId}.`);
        },
        error: () => this.busy.set(false)
      });
  }

  /** Every user with their roles for the Assign dialog: GET /api/roles/users page after page (once per visit). */
  private loadLookupUsers(): void {
    if (this.lookupLoaded || this.lookupLoading()) return;
    this.lookupLoading.set(true);
    const read = (n: number) =>
      this.http
        .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.LIST, { params: { page: n, pageSize: LOOKUP_PAGE_SIZE }, flags: { skipLoading: true } })
        .pipe(map(res => ({ n, ...pagedItems(res) })));
    read(1)
      .pipe(
        expand(p => (p.n < p.totalPages && p.n < MAX_LOOKUP_PAGES ? read(p.n + 1) : EMPTY)),
        reduce((all, p) => [...all, ...p.items], [] as unknown[]),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: items => {
          this.lookupUsers.set(toUserRoleListRows(items));
          this.lookupLoaded = true;
          this.lookupLoading.set(false);
        },
        error: () => this.lookupLoading.set(false)
      });
  }

  // ---- revoke ----

  /** The role waiting for the user to confirm its revoke (the confirmation dialog is open while set). */
  readonly pendingRevoke = signal<{ row: UserRoleListRow; role: AssignedRole } | null>(null);

  revoke(row: UserRoleListRow, role: AssignedRole): void {
    this.pendingRevoke.set({ row, role });
  }

  cancelRevoke(): void {
    if (!this.busy()) this.pendingRevoke.set(null);
  }

  /** PUT /api/roles/users/{userId}/roles with the roles the user keeps; the answer is the user's saved row. */
  confirmRevoke(): void {
    const pending = this.pendingRevoke();
    if (!pending || this.busy()) return;
    const { row, role } = pending;
    this.busy.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.SET_ROLES, { id: row.userId, body: { roleIds: rolesWithout(row, role.id) } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.pendingRevoke.set(null);
          this.applySaved(res);
          this.tableAccess.refresh();
          this.notifications.success(`${humanizeRoleName(role.name)} revoked from ${row.name || row.ssoId}.`);
        },
        // The HTTP layer shows the reason; the dialog stays open to retry or cancel.
        error: () => this.busy.set(false)
      });
  }

  protected revokeDescription(): string {
    const pending = this.pendingRevoke();
    if (!pending) return '';
    const who = pending.row.name || pending.row.ssoId;
    const others = pending.row.roles.filter(r => r.id !== pending.role.id).map(r => humanizeRoleName(r.name));
    const remaining = others.length ? `They will keep: ${others.join(', ')}.` : 'They will have no role left.';
    return `${who} (${pending.row.ssoId}) will lose access given by the ${humanizeRoleName(pending.role.name)} role. ${remaining}`;
  }
}
