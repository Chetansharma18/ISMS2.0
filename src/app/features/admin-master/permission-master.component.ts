import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  MasterFilterBarComponent,
  PageHeaderComponent,
  PageShellComponent,
  SwitchComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';
import type { DropdownItem } from '../../shared/components/dropdown/dropdown.component';
import { EMPTY, Observable, expand, forkJoin, map, of, reduce, switchMap } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type { RoleTablePermission } from '../../core/models/admin-masters.model';
import { toRoleTablePermission } from '../../core/models/role.normalizer';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { humanizeTableName } from '../../core/permissions/permitted-tables.util';
import { NotificationService } from '../../core/services/notification.service';
import {
  FilterChoice,
  PermissionRow,
  filterChoices,
  filterPermissionRows,
  pagedItems,
  toGrantRows,
  toRolePermissionBody
} from './role-permissions.util';

type Access = Pick<RoleTablePermission, 'get' | 'post' | 'put' | 'delete'>;
type AccessKey = keyof Access;

const ACCESS_OPTIONS: { key: AccessKey; label: string }[] = [
  { key: 'get', label: 'View' },
  { key: 'post', label: 'Add' },
  { key: 'put', label: 'Edit' }
];

interface PermissionForm extends Access {
  roleId: string;
  tables: string[];
  status: boolean;
  enableInMenu: boolean;
  menuCallingName: string;
}

const emptyForm = (roleId = ''): PermissionForm => ({
  roleId,
  tables: [],
  get: true,
  post: false,
  put: false,
  delete: false,
  status: true,
  enableInMenu: false,
  menuCallingName: ''
});

/**
 * Role Permissions, on the backend's RolePermissions endpoint (`/api/roles/permissions`, or the table's `apiEndpoint`
 * from GET /auth/permissions):
 * - roles and tables to choose: the list's `availableFilters` (GET ?filter=true);
 * - rows: GET ?roleId= for the role chosen in the filter bar (all pages);
 * - add: POST per table (a table the role already has is updated with PUT {id} instead);
 * - edit, the access ticks and the menu fields: PUT {id}; the Active switch: PATCH {id}/status;
 * - there is no delete: a permission is switched off with its Active switch.
 * A change to the signed-in user's own role shows in their sidebar after the permissions reload.
 */
@Component({
  selector: 'app-permission-master',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    EmptyStateComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SwitchComponent,
    TableComponent,
    MasterFilterBarComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        title="Role Permissions"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'User Management' }, { label: 'Role Permissions' }]"
      >
        @if (canAdd()) {
          <button appButton size="sm" type="button" class="shrink-0" (click)="openAdd()">
            <app-icon name="plus" size="sm" />
            <span>Add Permission</span>
          </button>
        }
      </app-page-header>

      <!-- The masters' shared filter bar: search, grant status and role -->
      <app-master-filter-bar
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search by table or menu name..."
        [(status)]="statusFilter"
        [filters]="filterConfigs()"
        [filterValues]="filterValues()"
        (filterValuesChange)="setFilterValues($event)"
        [totalCount]="roleRows().length"
        [filteredCount]="visibleRows().length"
        itemUnit="permissions"
        (resetFilters)="resetFilters()"
      />

      @if (roleFilter() === 'all') {
        <app-empty-state
          icon="shield-check"
          title="Select a role"
          description="Choose a role in the filter above to see and change its table permissions."
        />
      } @else {
        <app-table
          [columns]="columns"
          [data]="visibleRows()"
          [loading]="loading() || permissionsLoading()"
          [pagination]="true"
          [pageSize]="10"
          itemUnit="permissions"
          [rowClass]="rowClass"
          emptyMessage="No permissions found. Use Add Permission to grant this role access to a table."
          [customTemplates]="{ table: tableTpl, access: accessTpl, menu: menuTpl, action: actionTpl }"
        />
      }

      <!-- Table name with an "i" button that shows the table's description -->
      <ng-template #tableTpl let-row>
        <div class="min-w-[200px] max-w-[280px]">
          <div class="flex items-center gap-1">
            <span class="font-medium text-slate-700">{{ row.tableLabel }}</span>
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              [title]="descriptionOf(row) || 'No description'"
              [attr.aria-label]="'About ' + row.tableLabel"
              [attr.aria-expanded]="infoOpen() === row.key"
              (click)="$event.stopPropagation(); toggleInfo(row.key)"
            >
              <app-icon name="info-circle" size="sm" />
            </button>
          </div>
          @if (infoOpen() === row.key) {
            <p class="m-0 mt-0.5 whitespace-normal text-xs leading-4 text-slate-500">
              {{ descriptionOf(row) || 'No description for this table.' }}
            </p>
          }
        </div>
      </ng-template>

      <!-- Access ticks: each change is saved at once -->
      <ng-template #accessTpl let-row>
        <div class="flex items-center gap-4 select-none py-1">
          @for (opt of accessOptions; track opt.key) {
            @if (row[opt.key] !== null && (opt.key === 'get' || !isReadOnlyTable(row.tableName))) {
              <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700" [class.cursor-pointer]="canEdit()">
                <input
                  type="checkbox"
                  class="h-4 w-4 cursor-pointer accent-primary"
                  [checked]="row[opt.key]"
                  [disabled]="!canEdit() || saving()"
                  (change)="toggleAccess(row, opt.key, $event)"
                />
                <span>{{ opt.label }}</span>
              </label>
            }
          }
        </div>
      </ng-template>

      <!-- Menu: the "Show in menu" switch and the menu name, both saved at once (the name when the field is left) -->
      <ng-template #menuTpl let-row>
        <div class="flex items-center gap-2 min-w-[230px]" (click)="$event.stopPropagation()">
          <app-switch
            [checked]="row.enableInMenu"
            [label]="row.enableInMenu ? 'Shown in menu' : 'Not in menu'"
            [disabled]="!canEdit() || saving()"
            (toggled)="toggleMenu(row, $event)"
          />
          @if (row.enableInMenu) {
            <input
              appInput
              size="sm"
              class="w-full min-w-0"
              maxlength="150"
              [attr.aria-label]="'Menu name for ' + row.tableLabel"
              [value]="row.menuCallingName ?? ''"
              [placeholder]="row.tableLabel"
              [disabled]="!canEdit() || saving()"
              (change)="saveMenuName(row, $any($event.target).value)"
              (keydown.enter)="$any($event.target).blur()"
            />
          } @else {
            <span class="text-xs text-slate-400">Not in menu</span>
          }
        </div>
      </ng-template>

      <ng-template #actionTpl let-row>
        <div class="flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap">
          @if (canEdit()) {
            <div
              class="inline-flex items-center"
              [title]="row.status ? 'Status: Active (Click to deactivate)' : 'Status: Inactive (Click to activate)'"
              (click)="$event.stopPropagation()"
            >
              <app-switch
                [checked]="row.status"
                [label]="row.status ? 'Active' : 'Inactive'"
                [disabled]="saving()"
                (toggled)="toggleStatus(row)"
              />
            </div>
          }
        </div>
      </ng-template>

      <!-- Add / edit -->
      <app-action-modal
        [isOpen]="modalOpen()"
        [title]="editing() ? 'Edit Permission' : 'Add Permission'"
        [description]="editing() ? 'Change what this role may do on the table and how it appears in the menu.' : 'Grant a role access to one or more tables.'"
        [showCloseButton]="true"
        [closeOnBackdrop]="false"
        [reverseButtons]="true"
        [showAccentBar]="false"
        [disablePrimary]="saving()"
        [primaryLabel]="saving() ? 'Saving...' : 'Save'"
        secondaryLabel=""
        maxWidthClass="max-w-[560px]"
        (primaryAction)="submit()"
        (secondaryAction)="closeModal()"
        (close)="closeModal()"
      >
        <div class="mt-4 space-y-4 text-[13px]">
          <div>
            <label class="block mb-1 font-medium text-slate-700" for="perm-role">Role*</label>
            <app-dropdown
              inputId="perm-role"
              class="w-full"
              placeholder="Select role"
              [options]="roleOptions()"
              [disabled]="!!editing()"
              [invalid]="submitted() && !form.roleId"
              [(value)]="form.roleId"
            />
            @if (submitted() && !form.roleId) {
              <p class="m-0 mt-1 text-xs font-medium text-rose-700">Select a role.</p>
            }
          </div>

          <div>
            <div class="mb-1 flex items-center justify-between">
              <label class="font-medium text-slate-700">{{ editing() ? 'Table' : 'Tables*' }}</label>
              @if (!editing()) {
                <span class="text-xs text-slate-500">{{ form.tables.length }} selected</span>
              }
            </div>
            @if (editing(); as row) {
              <p class="m-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800">
                {{ row.tableLabel }} <span class="text-xs text-slate-500">({{ row.tableName }})</span>
              </p>
            } @else {
              <app-dropdown
                multiple
                [searchable]="true"
                searchPlaceholder="Search tables..."
                emptyText="No table matches"
                placeholder="Select tables"
                selectAllLabel="Select all tables"
                [options]="tableOptions()"
                [(values)]="form.tables"
                [invalid]="submitted() && form.tables.length === 0"
              />
              @if (submitted() && form.tables.length === 0) {
                <p class="m-0 mt-1 text-xs font-medium text-rose-700">Select at least one table.</p>
              } @else if (form.tables.length > 0 && alreadyGranted().length > 0) {
                <p class="m-0 mt-1 text-xs text-slate-500">
                  Already granted to this role, will be updated: {{ alreadyGranted().join(', ') }}
                </p>
              }
            }
          </div>

          <div>
            <label class="block mb-1.5 font-medium text-slate-700">Access*</label>
            <div
              class="flex flex-wrap items-center gap-6 rounded-lg border bg-slate-50/70 p-3"
              [class.border-rose-500]="submitted() && !hasAccess()"
              [class.border-slate-200]="!(submitted() && !hasAccess())"
            >
              @for (opt of accessOptions; track opt.key) {
                <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" class="h-4 w-4 cursor-pointer accent-primary" [(ngModel)]="form[opt.key]" />
                  <span>{{ opt.label }}</span>
                </label>
              }
            </div>
            @if (submitted() && !hasAccess()) {
              <p class="m-0 mt-1 text-xs font-medium text-rose-700">Tick at least one access right.</p>
            } @else if (form.enableInMenu && !form.get) {
              <p class="m-0 mt-1 text-xs text-amber-700">A menu link needs View access to open the screen.</p>
            }
          </div>

          <div class="rounded-lg border border-slate-200 p-3 space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="m-0 font-medium text-slate-800">Show in menu</p>
                <p class="m-0 text-xs text-slate-500">Adds a sidebar link for this role.</p>
              </div>
              <app-switch [checked]="form.enableInMenu" label="Show in menu" (toggled)="form.enableInMenu = $event" />
            </div>
            @if (form.enableInMenu) {
              @if (editing() || form.tables.length <= 1) {
                <div>
                  <label class="block mb-1 font-medium text-slate-700" for="perm-menu-name">Menu name</label>
                  <input
                    appInput
                    id="perm-menu-name"
                    class="w-full"
                    maxlength="150"
                    [placeholder]="menuNamePlaceholder()"
                    [(ngModel)]="form.menuCallingName"
                  />
                  <p class="m-0 mt-1 text-xs text-slate-500">Leave empty to use the table name.</p>
                </div>
              } @else {
                <p class="m-0 text-xs text-slate-500">Each table uses its table name. Edit a row to give it its own menu name.</p>
              }
            }
          </div>

          @if (editing()) {
            <div class="flex items-center justify-between gap-3">
              <span class="font-medium text-slate-700">Active</span>
              <app-switch [checked]="form.status" label="Active" (toggled)="form.status = $event" />
            </div>
          }
        </div>
      </app-action-modal>
    </app-page-shell>
  `
})
export class PermissionMasterComponent {
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly accessOptions = ACCESS_OPTIONS;

  /** Roles a permission can be given to: the list's `roleId` filter options (GET /api/roles/permissions?filter=true). */
  readonly roleChoices = signal<FilterChoice[]>([]);
  /** Tables a permission can be given on: the list's `tableName` filter options. */
  readonly tableChoices = signal<FilterChoice[]>([]);
  /** The chosen role's rows, from GET /api/roles/permissions?roleId=. */
  readonly roleRows = signal<PermissionRow[]>([]);
  readonly loading = signal(true);
  /** True while the chosen role's permissions are read. */
  readonly permissionsLoading = signal(false);
  readonly saving = signal(false);
  readonly searchQuery = signal('');
  /** Filter bar: 'ALL', 'Active' or 'Inactive' (the grant's Active switch). */
  readonly statusFilter = signal('ALL');
  /** Filter bar dropdowns; `role` holds a role name. */
  readonly filterValues = signal<Record<string, string>>({});
  readonly filterConfigs = computed<MasterFilterConfig[]>(() => [
    { key: 'role', label: 'Role', placeholder: 'Select role', options: this.roleChoices().map(r => r.label) }
  ]);
  /** The role chosen in the filter bar, as a role id ('all' when none). */
  readonly roleFilter = computed(() => {
    const name = this.filterValues()['role'];
    return (name && this.roleChoices().find(r => r.label === name)?.value) || 'all';
  });

  readonly modalOpen = signal(false);
  readonly editing = signal<PermissionRow | null>(null);
  readonly submitted = signal(false);
  form: PermissionForm = emptyForm();

  readonly visibleRows = computed(() => {
    const status = this.statusFilter();
    return filterPermissionRows(this.roleRows(), 'all', this.searchQuery())
      .filter(row => status === 'ALL' || (status === 'Active' ? row.status : !row.status))
      .map((row, i) => ({ ...row, sNo: i + 1 }));
  });

  /** Row whose table description is open ("i" button). */
  readonly infoOpen = signal<string | null>(null);
  /** Table descriptions from the signed-in user's GET /auth/permissions. */
  private readonly descriptions = computed(() => {
    const map = new Map<string, string>();
    for (const t of this.tableAccess.tables()) if (t.description) map.set(t.tableName.toLowerCase(), t.description);
    return map;
  });

  resetFilters(): void {
    this.searchQuery.set('');
    this.statusFilter.set('ALL');
    this.setFilterValues({});
  }

  /** The filter bar's dropdowns; choosing a role reads its rows (GET /api/roles/permissions?roleId=). */
  setFilterValues(values: Record<string, string>): void {
    const before = this.roleFilter();
    this.filterValues.set(values);
    const roleId = this.roleFilter();
    if (roleId === before) return;
    if (roleId === 'all') this.roleRows.set([]);
    else this.loadRoleRows(String(roleId));
  }

  /** Roles for the dialog's role dropdown (value: role id). */
  readonly roleOptions = computed<DropdownItem[]>(() => this.roleChoices().map(r => ({ value: r.value, label: r.label })));

  /** Tables to choose from (the backend's table options), marking the ones the chosen role already has. */
  readonly tableOptions = computed<DropdownItem[]>(() => {
    const granted = this.form.roleId === this.roleFilter()
      ? new Set(this.roleRows().map(r => r.tableName.toLowerCase()))
      : new Set<string>();
    return this.tableChoices()
      .map(t => ({ value: t.value, label: humanizeTableName(t.label) }))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(t => ({ value: t.value, label: granted.has(t.value.toLowerCase()) ? `${t.label} (Already permitted)` : t.label }));
  });

  // Buttons follow the signed-in user's own rights on the RolePermissions table. There is no delete on
  // /api/roles/permissions: a permission is switched off with its Active switch.
  readonly canAdd = computed(() => this.tableAccess.can('RolePermissions', 'POST'));

  isReadOnlyTable(tableName: string): boolean {
    return tableName.trim().toLowerCase() === 'auditlogs';
  }
  readonly canEdit = computed(() => this.tableAccess.can('RolePermissions', 'PUT'));

  readonly columns: TableColumn<PermissionRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'table', label: 'Table', type: 'custom' },
    { key: 'access', label: 'Access', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'menu', label: 'Menu', type: 'custom', cellClass: 'min-w-[240px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[160px]' }
  ];

  protected readonly rowClass = (row: PermissionRow): string => (row.status ? 'bg-white' : 'opacity-60 !bg-slate-100/70');

  constructor() {
    this.loadChoices();
  }

  protected hasAccess(): boolean {
    return this.form.get || this.form.post || this.form.put;
  }

  /** Tables picked in the add dialog that the chosen role already has (they are updated, not duplicated). */
  protected alreadyGranted(): string[] {
    if (this.form.roleId !== this.roleFilter()) return [];
    const granted = new Set(this.roleRows().map(r => r.tableName.toLowerCase()));
    return this.form.tables.filter(t => granted.has(t.toLowerCase())).map(humanizeTableName);
  }

  protected menuNamePlaceholder(): string {
    const table = this.editing()?.tableName ?? this.form.tables[0];
    return table ? humanizeTableName(table) : 'Menu name';
  }

  openAdd(): void {
    const filtered = this.roleFilter() !== 'all' ? String(this.roleFilter()) : '';
    this.form = emptyForm(filtered);
    this.editing.set(null);
    this.submitted.set(false);
    this.modalOpen.set(true);
  }

  openEdit(row: PermissionRow): void {
    this.form = {
      roleId: String(row.roleId),
      tables: [row.tableName],
      get: row.get,
      post: row.post,
      put: row.put,
      delete: false,
      status: row.status,
      enableInMenu: row.enableInMenu,
      menuCallingName: row.menuCallingName ?? ''
    };
    this.editing.set(row);
    this.submitted.set(false);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    if (this.saving()) return;
    this.modalOpen.set(false);
    this.editing.set(null);
  }

  /**
   * Add: POST /api/roles/permissions per table; a table the role already has is updated with PUT {id} instead.
   * Edit: PUT /api/roles/permissions/{id}.
   */
  submit(): void {
    this.submitted.set(true);
    if (!this.form.roleId || this.form.tables.length === 0 || !this.hasAccess()) return;

    const roleId = this.form.roleId;
    const single = this.form.tables.length === 1;
    const editing = this.editing();
    const fields = toRolePermissionBody({
      status: editing ? this.form.status : true,
      get: this.form.get,
      post: this.form.post,
      put: this.form.put,
      enableInMenu: this.form.enableInMenu,
      menuCallingName: this.form.enableInMenu && single ? this.form.menuCallingName : null
    });

    this.saving.set(true);
    // Rows the role holds now (read fresh), so an existing table is updated, never duplicated.
    const existing$: Observable<PermissionRow[]> = editing ? of([editing]) : this.readRoleRows(roleId);
    existing$
      .pipe(
        switchMap(existing => {
          const byTable = new Map(existing.map(r => [r.tableName.toLowerCase(), r]));
          const calls = this.form.tables.map(tableName => {
            const current = byTable.get(tableName.toLowerCase());
            return current
              ? this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.UPDATE, { id: current.id, body: fields })
              : this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.ADD, { body: { roleId: Number(roleId), tableName, ...fields } });
          });
          return forkJoin(calls);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: done => {
          this.afterChange(roleId);
          this.modalOpen.set(false);
          this.editing.set(null);
          this.notifications.success(done.length === 1 ? 'Permission saved.' : `${done.length} permissions saved.`);
        },
        // The error toast is shown by the HTTP layer; reload so the rows show what is really stored.
        error: () => this.afterChange(roleId, false)
      });
  }

  toggleAccess(row: PermissionRow, key: AccessKey, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = { ...row, [key]: checked };
    if (!next.get && !next.post && !next.put) {
      (event.target as HTMLInputElement).checked = true;
      this.notifications.warning('A permission needs at least one access right. Switch it off with Active instead.');
      return;
    }
    this.update(row, next);
  }

  protected descriptionOf(row: PermissionRow): string {
    return this.descriptions().get(row.tableName.toLowerCase()) ?? '';
  }

  toggleInfo(key: string): void {
    this.infoOpen.update(open => (open === key ? null : key));
  }

  /** The row's "Show in menu" switch, saved at once. */
  toggleMenu(row: PermissionRow, enableInMenu: boolean): void {
    if (enableInMenu === row.enableInMenu) return;
    if (enableInMenu && !row.get) this.notifications.warning('A menu link needs View access to open the screen.');
    this.update(row, { ...row, enableInMenu });
  }

  /** The row's menu name, saved when the field is left; empty uses the table name. */
  saveMenuName(row: PermissionRow, value: string): void {
    const name = value.trim().slice(0, 150);
    if (name === (row.menuCallingName ?? '').trim()) return;
    this.update(row, { ...row, menuCallingName: name || null });
  }

  /** PATCH /api/roles/permissions/{id}/status. */
  toggleStatus(row: PermissionRow): void {
    this.saving.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.STATUS, { id: row.id, body: { status: !row.status } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.afterChange(String(row.roleId)),
        error: () => this.afterChange(String(row.roleId), false)
      });
  }

  // ---- internals ----

  /** PUT /api/roles/permissions/{id} with the row's new values. */
  private update(row: PermissionRow, next: PermissionRow): void {
    this.saving.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.UPDATE, { id: row.id, body: toRolePermissionBody(next) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.afterChange(String(row.roleId)),
        error: () => this.afterChange(String(row.roleId), false)
      });
  }

  /** After a save: reload the role's rows and the signed-in user's own permissions. */
  private afterChange(roleId: string, changed = true): void {
    this.saving.set(false);
    if (roleId === this.roleFilter()) this.loadRoleRows(roleId);
    if (changed) this.syncOwnPermissions();
  }

  /** Roles and tables for the filter and the dialog: `availableFilters` of GET /api/roles/permissions?filter=true. */
  private loadChoices(): void {
    this.loading.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.LIST, { params: { filter: true, page: 1, pageSize: 1 }, flags: { skipCache: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.roleChoices.set(filterChoices(res, 'roleId'));
          this.tableChoices.set(filterChoices(res, 'tableName'));
          this.loading.set(false);
        },
        error: () => this.loading.set(false)
      });
  }

  private loadRoleRows(roleId: string): void {
    this.permissionsLoading.set(true);
    this.readRoleRows(roleId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: rows => {
          this.permissionsLoading.set(false);
          if (roleId === this.roleFilter()) this.roleRows.set(rows);
        },
        error: () => this.permissionsLoading.set(false)
      });
  }

  /** Every row of a role: GET /api/roles/permissions?roleId=&page=n&pageSize=100, page after page. */
  private readRoleRows(roleId: string): Observable<PermissionRow[]> {
    const page = (n: number) =>
      this.http
        .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.LIST, {
          params: { roleId, page: n, pageSize: ROLE_ROWS_PAGE_SIZE },
          flags: { skipCache: true }
        })
        .pipe(map(res => ({ n, ...pagedItems(res) })));
    return page(1).pipe(
      expand(p => (p.n < p.totalPages && p.n < MAX_ROLE_ROW_PAGES ? page(p.n + 1) : EMPTY)),
      reduce((all, p) => [...all, ...p.items], [] as unknown[]),
      map(items => toGrantRows(items, item => toRoleTablePermission(item, Number(roleId))))
    );
  }

  /**
   * Reloads the signed-in user's own permissions (GET /auth/permissions) after a change, so the sidebar, menu names and
   * buttons follow at once when the changed role is the one in use.
   */
  private syncOwnPermissions(): void {
    this.tableAccess.refresh();
  }
}

/** The backend allows at most 100 rows per page. */
const ROLE_ROWS_PAGE_SIZE = 100;
/** A role has one row per table; this bounds the paging loop. */
const MAX_ROLE_ROW_PAGES = 20;
