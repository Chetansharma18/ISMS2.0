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
  SectionCardComponent,
  StatusBadgeComponent,
  SwitchComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';
import type { DropdownItem } from '../../shared/components/dropdown/dropdown.component';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  expand,
  from,
  map,
  of,
  reduce,
  switchMap,
  toArray
} from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type { RoleTablePermission } from '../../core/models/admin-masters.model';
import { toRoleTablePermission } from '../../core/models/role.normalizer';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { humanizeTableName } from '../../core/permissions/permitted-tables.util';
import { NotificationService } from '../../core/services/notification.service';
import { toModuleFilters } from '../modules/table-module.util';
import {
  FilterChoice,
  PermissionRow,
  ProcessHelp,
  cleanMenuName,
  filterChoices,
  pageInfo,
  pagedItems,
  processHelpOf,
  toGrantRows,
  toPageRows,
  toRolePermissionBody
} from './role-permissions.util';

type Access = Pick<RoleTablePermission, 'get' | 'post' | 'put' | 'delete'>;
type AccessKey = keyof Access;

const ACCESS_OPTIONS: { key: AccessKey; label: string }[] = [
  { key: 'get', label: 'View' },
  { key: 'post', label: 'Add' },
  { key: 'put', label: 'Edit' }
];

/** One-click access presets of the Add / Edit dialog. */
interface AccessPreset {
  label: string;
  get: boolean;
  post: boolean;
  put: boolean;
}
const ACCESS_PRESETS: AccessPreset[] = [
  { label: 'View only', get: true, post: false, put: false },
  { label: 'View + Add', get: true, post: true, put: false },
  { label: 'Full access', get: true, post: true, put: true }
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
 * Role Permissions, on the backend's RolePermissions endpoint (`/api/roles/permissions`):
 * - the filter bar is the list's `availableFilters` (GET ?filter=true), whatever filters the backend sends;
 *   their values go back as query parameters, so a filter added on the backend shows up here by itself;
 * - rows: one server page at a time (newest change first), re-read on every page or filter change;
 * - roles and tables for the dialog: the `roleId` and `tableName` filter options;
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
    SectionCardComponent,
    StatusBadgeComponent,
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

      <!-- Filter bar: exactly the filters the backend returned in availableFilters (no search / status of its own) -->
      @if (serverFilters().length > 0) {
        <app-master-filter-bar
          [showSearch]="false"
          [showStatusFilter]="false"
          [filters]="serverFilters()"
          [filterValues]="filterValues()"
          (filterValuesChange)="setFilters($event)"
          [totalCount]="totalCount()"
          [filteredCount]="totalCount()"
          itemUnit="permissions"
          (resetFilters)="setFilters({})"
        />
      }

      <!-- Process help (Process Description Master): what the process needs, its tables, and the next step -->
      @if (processHelp(); as help) {
        <app-section-card [title]="help.processName" subtitle="Process help: the rows below are this process's tables">
          @if (canAdd() && roleFilter() && help.missingTables.length > 0) {
            <button actions appButton size="sm" type="button" (click)="openAddForProcess(help)">
              <app-icon name="plus" size="sm" />
              <span>Add missing ({{ help.missingTables.length }})</span>
            </button>
          }
          <div class="space-y-3 text-[13px]">
            @if (help.description) {
              <p class="whitespace-pre-line text-slate-700">{{ help.description }}</p>
            }
            <div class="flex flex-wrap items-center gap-2">
              @for (table of help.tables; track table.tableId; let i = $index) {
                <app-status-badge
                  [variant]="table.granted === null ? 'neutral' : table.granted ? 'success' : 'warning'"
                  [title]="table.description || table.tableName"
                >
                  {{ i + 1 }}. {{ table.label }}{{ table.granted === false ? ' (not granted)' : '' }}
                </app-status-badge>
              }
            </div>
            @if (help.nextStep) {
              <p class="flex items-start gap-1.5 font-medium text-slate-800">
                <app-icon name="info-circle" size="sm" />
                <span>Next: {{ help.nextStep }}</span>
              </p>
            }
          </div>
        </app-section-card>
      }

      <!-- The backend sends rows only once a filter is chosen -->
      @if (!hasActiveFilter() && !loading()) {
        <app-empty-state
          icon="shield-check"
          title="Choose a filter"
          description="Pick a role, a table or a status, or search, to see and change table permissions."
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
          itemUnit="permissions"
          [rowClass]="rowClass"
          emptyMessage="No permissions found. Change the filters or use Add Permission."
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
            <p class="mt-0.5 whitespace-normal text-xs leading-4 text-slate-500">
              {{ descriptionOf(row) || 'No description for this table.' }}
            </p>
          }
        </div>
      </ng-template>

      <!-- Access ticks: each change is saved at once -->
      <ng-template #accessTpl let-row>
        <div class="flex items-center gap-4 select-none py-1">
          @for (opt of accessOptions; track opt.key) {
            <!-- null from the backend = the method does not exist for this table (e.g. Add / Edit on Audit Logs) -->
            @if (row[opt.key] !== null) {
              <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700" [class.cursor-pointer]="canEdit()">
                <input
                  type="checkbox"
                  class="h-4 w-4 cursor-pointer accent-primary"
                  [checked]="row[opt.key]"
                  [disabled]="!canEdit() || isRowSaving(row.id)"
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
            [disabled]="!canEdit() || isRowSaving(row.id)"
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
              [disabled]="!canEdit() || isRowSaving(row.id)"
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
                [disabled]="isRowSaving(row.id)"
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
              [searchable]="true"
              searchPlaceholder="Search roles..."
              emptyText="No role matches"
              [options]="roleOptions()"
              [disabled]="!!editing()"
              [invalid]="submitted() && !form.roleId"
              [value]="form.roleId"
              (valueChange)="pickDialogRole($event)"
            />
            @if (submitted() && !form.roleId) {
              <p class="mt-1 text-xs font-medium text-rose-700">Select a role.</p>
            }
          </div>

          <!-- Optional: a process fills in its tables and shows what it needs -->
          @if (!editing() && processOptions().length > 0) {
            <div>
              <label class="block mb-1 font-medium text-slate-700" for="perm-process">Process <span class="font-normal text-slate-500">(optional)</span></label>
              <app-dropdown
                inputId="perm-process"
                class="w-full"
                placeholder="Pick a process to fill in its tables"
                [searchable]="true"
                searchPlaceholder="Search processes..."
                emptyText="No process matches"
                [clearable]="true"
                [options]="processOptions()"
                [value]="dialogProcessId()"
                (valueChange)="pickDialogProcess($event)"
              />
              @if (dialogProcess(); as help) {
                @if (help.description) {
                  <p class="mt-1.5 max-h-32 overflow-y-auto whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">{{ help.description }}</p>
                }
              }
            </div>
          }

          <div>
            <div class="mb-1 flex items-center justify-between">
              <label class="font-medium text-slate-700">{{ editing() ? 'Table' : 'Tables*' }}</label>
              @if (!editing()) {
                <span class="text-xs text-slate-500">{{ form.tables.length }} selected</span>
              }
            </div>
            @if (editing(); as row) {
              <p class="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-medium text-slate-800">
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
                <p class="mt-1 text-xs font-medium text-rose-700">Select at least one table.</p>
              } @else if (alreadyGranted().length > 0) {
                <p class="mt-1 text-xs text-amber-700">
                  Already granted to this role, will be updated: {{ alreadyGranted().join(', ') }}
                </p>
              } @else if (form.tables.length > 0) {
                <p class="mt-1 text-xs text-slate-500">A table the role already has is updated, not added twice.</p>
              }
            }
          </div>

          <div>
            <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label class="font-medium text-slate-700">Access*</label>
              <!-- One-click presets (not for a table that lacks a method, e.g. Audit Logs) -->
              <div class="flex flex-wrap items-center gap-1.5" [class.hidden]="!presetsApply()">
                @for (preset of accessPresets; track preset.label) {
                  <button
                    appButton
                    [variant]="isPreset(preset) ? 'primary' : 'outline'"
                    size="xs"
                    type="button"
                    (click)="applyPreset(preset)"
                  >
                    {{ preset.label }}
                  </button>
                }
              </div>
            </div>
            <div
              class="flex flex-wrap items-center gap-6 rounded-lg border bg-slate-50/70 p-3"
              [class.border-rose-500]="submitted() && !hasAccess()"
              [class.border-slate-200]="!(submitted() && !hasAccess())"
            >
              @for (opt of accessOptions; track opt.key) {
                <!-- A method that does not exist for the edited table (null) has no checkbox -->
                @if (methodExists(opt.key)) {
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input type="checkbox" class="h-4 w-4 cursor-pointer accent-primary" [(ngModel)]="form[opt.key]" />
                    <span>{{ opt.label }}</span>
                  </label>
                }
              }
            </div>
            @if (submitted() && !hasAccess()) {
              <p class="mt-1 text-xs font-medium text-rose-700">Tick at least one access right.</p>
            } @else if (form.enableInMenu && !form.get) {
              <p class="mt-1 text-xs text-amber-700">A menu link needs View access to open the screen.</p>
            }
          </div>

          <div class="rounded-lg border border-slate-200 p-3 space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="font-medium text-slate-800">Show in menu</p>
                <p class="text-xs text-slate-500">Adds a sidebar link for this role.</p>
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
                  <p class="mt-1 text-xs text-slate-500">Leave empty to use the table name.</p>
                </div>
              } @else {
                <p class="text-xs text-slate-500">Each table uses its table name. Edit a row to give it its own menu name.</p>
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
  /** The filter bar: the backend's `availableFilters`, read once with the first page. */
  readonly serverFilters = signal<MasterFilterConfig[]>([]);
  /** Selected filter values by the backend's filter key; sent back as query parameters. */
  readonly filterValues = signal<Record<string, string>>({});
  /** The rows of the page shown. */
  readonly rows = signal<PermissionRow[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  protected readonly pageSize = LIST_PAGE_SIZE;
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly savingRowIds = signal<ReadonlySet<number>>(new Set());
  /** Ignores answers to requests that a newer page or filter change replaced. */
  private loadSeq = 0;

  readonly modalOpen = signal(false);
  readonly editing = signal<PermissionRow | null>(null);
  readonly submitted = signal(false);
  form: PermissionForm = emptyForm();

  /** Row whose table description is open ("i" button). */
  readonly infoOpen = signal<string | null>(null);
  /** Table descriptions from the signed-in user's GET /auth/permissions. */
  private readonly descriptions = computed(() => {
    const map = new Map<string, string>();
    for (const t of this.tableAccess.tables()) if (t.description) map.set(t.tableName.toLowerCase(), t.description);
    return map;
  });

  /** Help of the process picked in the `processId` filter (from the list answer), or null. */
  readonly processHelp = signal<ProcessHelp | null>(null);

  /** True once a filter value is chosen; before that the backend sends no rows, only the filter definitions. */
  readonly hasActiveFilter = computed(() => Object.keys(this.queryFilters(this.filterValues())).length > 0);

  /** The role picked in the backend's `roleId` filter, or '' when none. */
  protected readonly roleFilter = computed(() => this.filterValues()['roleId'] ?? '');

  /** "Add missing": the Add dialog for the chosen role with the process's tables it does not have yet. */
  openAddForProcess(help: ProcessHelp): void {
    this.openAdd();
    // The help on the page is current: use it instead of the read openAdd started.
    this.dialogProcessId.set(String(help.id));
    this.dialogProcess.set(help);
    this.form.tables = this.knownTables(help.missingTables);
  }

  // ---- Add / Edit dialog helpers ----

  protected readonly accessPresets = ACCESS_PRESETS;
  /** Processes to pick from in the dialog: the list's `processId` filter options. */
  readonly processChoices = signal<FilterChoice[]>([]);
  readonly processOptions = computed<DropdownItem[]>(() => this.processChoices().map(p => ({ value: p.value, label: p.label })));
  /** The process picked in the dialog ('' when none) and its help (description, tables, what the role lacks). */
  readonly dialogProcessId = signal('');
  readonly dialogProcess = signal<ProcessHelp | null>(null);
  /** The rows the role picked in the dialog already has (lower-case table name -> row), read when the role is picked. */
  private readonly dialogGranted = signal<Map<string, PermissionRow>>(new Map());

  /** Tables picked in the dialog that the role already has: they are updated, not added twice. */
  protected alreadyGranted(): string[] {
    const granted = this.dialogGranted();
    return this.form.tables.filter(t => granted.has(t.toLowerCase())).map(humanizeTableName);
  }

  /** The dialog's role: remembers it and reads what the role already has (and the process help for it). */
  pickDialogRole(roleId: string): void {
    this.form.roleId = roleId;
    this.dialogGranted.set(new Map());
    if (!roleId) return;
    this.readRoleRows(roleId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(rows => {
        if (this.form.roleId !== roleId) return;
        this.dialogGranted.set(new Map(rows.map(r => [r.tableName.toLowerCase(), r])));
      });
    if (this.dialogProcessId()) this.pickDialogProcess(this.dialogProcessId());
  }

  /**
   * The dialog's process: reads its help (GET ?processId=&roleId=&pageSize=1) and fills in its tables, only the ones
   * the role lacks when a role is picked. Clearing it leaves the picked tables as they are.
   */
  pickDialogProcess(processId: string): void {
    this.dialogProcessId.set(processId);
    if (!processId) {
      this.dialogProcess.set(null);
      return;
    }
    const roleId = this.form.roleId;
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.LIST, {
        params: { processId, ...(roleId ? { roleId } : {}), page: 1, pageSize: 1 },
        flags: { skipCache: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        if (this.dialogProcessId() !== processId) return;
        const help = processHelpOf(res);
        if (help) this.form.tables = this.knownTables(roleId ? help.missingTables : help.tables.map(t => t.tableName));
        this.dialogProcess.set(help);
      });
  }

  protected isPreset(p: AccessPreset): boolean {
    return this.form.get === p.get && this.form.post === p.post && this.form.put === p.put;
  }

  protected applyPreset(p: AccessPreset): void {
    this.form = { ...this.form, get: p.get, post: p.post, put: p.put };
  }

  /** The names among `names` that are grantable tables, in the spelling of the table options. */
  private knownTables(names: readonly string[]): string[] {
    const byLower = new Map(this.tableChoices().map(t => [t.value.toLowerCase(), t.value]));
    return names.map(n => byLower.get(n.toLowerCase())).filter((n): n is string => !!n);
  }

  /** Roles for the dialog's role dropdown (value: role id). */
  readonly roleOptions = computed<DropdownItem[]>(() => this.roleChoices().map(r => ({ value: r.value, label: r.label })));

  /** Tables to choose from (the backend's table options), marking the ones the dialog's role already has. */
  readonly tableOptions = computed<DropdownItem[]>(() => {
    const granted = this.dialogGranted();
    return this.tableChoices()
      .map(t => ({ value: t.value, label: humanizeTableName(t.label) }))
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(t => (granted.has(t.value.toLowerCase()) ? { ...t, label: `${t.label} (already granted)` } : t));
  });

  // Buttons follow the signed-in user's own rights on the RolePermissions table. There is no delete on
  // /api/roles/permissions: a permission is switched off with its Active switch.
  readonly canAdd = computed(() => this.tableAccess.can('RolePermissions', 'POST'));

  /**
   * True when the method exists for the dialog's row: an edited row's null flag (from the backend) has no checkbox.
   * In Add every method is offered; the backend stores null itself for a table without it.
   */
  protected methodExists(key: AccessKey): boolean {
    const row = this.editing();
    return !row || row[key] !== null;
  }

  /** The presets only make sense when every method exists for the row. */
  protected presetsApply(): boolean {
    return this.accessOptions.every(o => this.methodExists(o.key));
  }
  readonly canEdit = computed(() => this.tableAccess.can('RolePermissions', 'PUT'));

  private static readonly ROLE_COLUMN: TableColumn<PermissionRow> =
    { key: 'roleName', label: 'Role', cellClass: 'min-w-[140px] font-medium text-slate-700' };

  /** The table's columns. The Role column is left out while a role is picked in the filter: every row is that role. */
  readonly columns = computed<TableColumn<PermissionRow>[]>(() => [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    ...(this.roleFilter() ? [] : [PermissionMasterComponent.ROLE_COLUMN]),
    { key: 'table', label: 'Table', type: 'custom' },
    { key: 'access', label: 'Access', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'menu', label: 'Menu', type: 'custom', cellClass: 'min-w-[240px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[160px]' }
  ]);

  protected readonly rowClass = (row: PermissionRow): string => (row.status ? 'bg-white' : 'opacity-60 !bg-slate-100/70');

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

  private readonly filterChanges$ = new Subject<Record<string, string>>();

  /** The filter bar changed (a value picked, typed or reset). */
  setFilters(values: Record<string, string>): void {
    this.filterValues.set(values);
    this.filterChanges$.next(values);
  }

  protected hasAccess(): boolean {
    return this.form.get || this.form.post || this.form.put;
  }

  protected menuNamePlaceholder(): string {
    const table = this.editing()?.tableName ?? this.form.tables[0];
    return table ? humanizeTableName(table) : 'Menu name';
  }

  openAdd(): void {
    this.form = emptyForm();
    this.dialogProcessId.set('');
    this.dialogProcess.set(null);
    this.dialogGranted.set(new Map());
    // Start with the role (and process) picked in the filter bar.
    if (this.roleFilter()) this.pickDialogRole(this.roleFilter());
    const process = this.filterValues()['processId'];
    if (process) this.pickDialogProcess(process);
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
    if (this.form.enableInMenu && this.form.menuCallingName.trim()) {
      const cleaned = cleanMenuName(this.form.menuCallingName);
      if ('error' in cleaned) {
        this.notifications.warning(cleaned.error);
        return;
      }
      this.form.menuCallingName = cleaned.name ?? '';
    }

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
          // One call after another. forkJoin sent them all at once and, when one failed, cancelled the others while
          // their bodies were still being sent (the backend logged "Unexpected end of request content").
          return from(this.form.tables).pipe(
            concatMap(tableName => {
              const current = byTable.get(tableName.toLowerCase());
              const call$ = current
                ? this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.UPDATE, { id: current.id, body: fields })
                : this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.ADD, { body: { roleId: Number(roleId), tableName, ...fields } });
              // The HTTP layer shows the error toast; the next table is still saved.
              return call$.pipe(
                map(res => ({ ok: true as const, res })),
                catchError(() => of({ ok: false as const, res: null }))
              );
            }),
            toArray()
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: results => {
          // Each answer is the saved row: put it in the table as it is (no new fetch).
          const saved = results.filter(r => r.ok);
          for (const r of saved) this.applySaved(r.res);
          this.saving.set(false);
          if (saved.length > 0) this.syncOwnPermissions();
          const failed = results.length - saved.length;
          if (failed > 0) {
            // The dialog stays open so the failed tables can be saved again.
            if (saved.length > 0) this.notifications.warning(`${saved.length} saved, ${failed} could not be saved.`);
            return;
          }
          this.modalOpen.set(false);
          this.editing.set(null);
          this.notifications.success(saved.length === 1 ? 'Permission saved.' : `${saved.length} permissions saved.`);
        },
        // The error toast is shown by the HTTP layer; the rows were not changed.
        error: () => this.saving.set(false)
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
    const cleaned = cleanMenuName(value);
    if ('error' in cleaned) {
      this.notifications.warning(cleaned.error);
      // Redraw the row so the box shows the saved name again.
      this.rows.update(list => list.map(r => (r.id === row.id ? { ...r } : r)));
      return;
    }
    if ((cleaned.name ?? '') === (row.menuCallingName ?? '').trim()) return;
    this.update(row, { ...row, menuCallingName: cleaned.name });
  }

  /** PATCH /api/roles/permissions/{id}/status. */
  toggleStatus(row: PermissionRow): void {
    if (this.isRowSaving(row.id)) return;
    this.setRowSaving(row.id, true);
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.STATUS, {
        id: row.id,
        body: { status: !row.status },
        flags: { skipLoading: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => this.afterRowSave(row.id, res),
        error: () => this.afterFailedSave(row)
      });
  }

  // ---- internals ----

  protected isRowSaving(id: number): boolean {
    return this.savingRowIds().has(id);
  }

  private setRowSaving(id: number, busy: boolean): void {
    this.savingRowIds.update(prev => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** PUT /api/roles/permissions/{id} with the row's new values. */
  private update(row: PermissionRow, next: PermissionRow): void {
    if (this.isRowSaving(row.id)) return;
    this.setRowSaving(row.id, true);
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.UPDATE, {
        id: row.id,
        body: toRolePermissionBody(next),
        flags: { skipLoading: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => this.afterRowSave(row.id, res),
        error: () => this.afterFailedSave(row)
      });
  }

  private afterRowSave(rowId: number, response: unknown): void {
    this.setRowSaving(rowId, false);
    this.applySaved(response);
    this.syncOwnPermissions();
  }

  /** A PUT / PATCH answered: show the saved row from the answer, and refresh the user's own menu and buttons. */
  private afterSave(response: unknown): void {
    this.saving.set(false);
    this.applySaved(response);
    this.syncOwnPermissions();
  }

  /**
   * A save failed (the HTTP layer shows the error): redraw the row with its stored values, so a checkbox or switch
   * the user flipped goes back to what is saved.
   */
  private afterFailedSave(row: PermissionRow): void {
    this.setRowSaving(row.id, false);
    this.rows.update(list => list.map(r => (r.id === row.id ? { ...row } : r)));
  }

  /**
   * Puts one saved row (the PUT / PATCH / POST answer, a RolePermissionDetailDto) in the table without a new fetch:
   * a row already shown is replaced in place (keeping its S. No.), a new one goes on top of page 1, the way the
   * backend orders it (newest change first). An answer that is not a row changes nothing.
   */
  private applySaved(response: unknown): void {
    const [saved] = toPageRows([response], item => toRoleTablePermission(item));
    if (!saved || !saved.id) return;
    const list = this.rows();
    const at = list.findIndex(r => r.id === saved.id);
    if (at >= 0) {
      const current = list[at];
      // The answer may leave out the role name; keep the one shown.
      const merged = { ...saved, sNo: current.sNo, roleName: saved.roleName || current.roleName };
      this.rows.set(list.map((r, i) => (i === at ? merged : r)));
      return;
    }
    // Without a filter the screen shows no rows (the backend sends none), so a new row is not shown either.
    if (!this.hasActiveFilter()) return;
    // A process is picked: the new row counts only if it is one of the process's tables (and its help is ticked off).
    const help = this.processHelp();
    if (help) {
      const name = saved.tableName.toLowerCase();
      if (!help.tables.some(t => t.tableName.toLowerCase() === name)) return;
      if (String(saved.roleId) === this.roleFilter()) this.markGranted(help, name);
    }
    this.totalCount.update(n => n + 1);
    if (this.page() !== 1) return;
    const roleName = saved.roleName || this.roleChoices().find(r => r.value === String(saved.roleId))?.label || '';
    this.rows.set([{ ...saved, roleName }, ...list].slice(0, LIST_PAGE_SIZE).map((r, i) => ({ ...r, sNo: i + 1 })));
  }

  /** A process table the chosen role now has: ticked in the help, and the next step updated (no new fetch). */
  private markGranted(help: ProcessHelp, lowerTableName: string): void {
    const missingTables = help.missingTables.filter(t => t.toLowerCase() !== lowerTableName);
    this.processHelp.set({
      ...help,
      tables: help.tables.map(t => (t.tableName.toLowerCase() === lowerTableName ? { ...t, granted: true } : t)),
      missingTables,
      nextStep: missingTables.length > 0
        ? `Add a permission for: ${missingTables.join(', ')}. Then tick the rights the description asks for.`
        : 'Every table of this process is granted. Check the View / Add / Edit ticks against the description.'
    });
  }

  /** The filter values to send: the non-empty ones of the filters the backend offers (`{}` before they are known). */
  private queryFilters(values: Record<string, string>): Record<string, string> {
    const known = new Set(this.serverFilters().map(f => f.key));
    return Object.fromEntries(
      Object.entries(values).filter(([key, value]) => known.has(key) && value !== '' && value != null)
    );
  }

  /**
   * GET /api/roles/permissions?page&pageSize&<filters>. The first request also asks for the filter definitions
   * (`filter=true`); they build the filter bar and the dialog's role and table choices.
   */
  loadPage(page: number): void {
    const seq = ++this.loadSeq;
    const askFilters = this.serverFilters().length === 0;
    this.loading.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.LIST, {
        params: {
          page,
          pageSize: LIST_PAGE_SIZE,
          ...this.queryFilters(this.filterValues()),
          ...(askFilters ? { filter: true } : {})
        },
        flags: { skipCache: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (seq !== this.loadSeq) return;
          if (askFilters) {
            // Every dropdown the backend sends is searchable (role and table lists are long).
            const filters = (toModuleFilters(res) ?? []).map(f =>
              f.key === 'search'
                ? { ...f, placeholder: 'Search by table, menu or role name...' }
                : f.type === 'select' ? { ...f, searchable: true } : f
            );
            this.serverFilters.set(filters);
            this.roleChoices.set(filterChoices(res, 'roleId'));
            this.tableChoices.set(filterChoices(res, 'tableName'));
            this.processChoices.set(filterChoices(res, 'processId'));
          }
          this.processHelp.set(processHelpOf(res));
          const info = pageInfo(res, page, LIST_PAGE_SIZE);
          const start = (info.page - 1) * info.pageSize;
          this.rows.set(toPageRows(pagedItems(res).items, item => toRoleTablePermission(item), start));
          this.page.set(info.page);
          this.totalCount.set(info.totalCount);
          this.loading.set(false);
        },
        error: () => {
          if (seq === this.loadSeq) this.loading.set(false);
        }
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

/** Rows per page of the list. */
const LIST_PAGE_SIZE = 10;
/** The backend allows at most 100 rows per page. */
const ROLE_ROWS_PAGE_SIZE = 100;
/** A role has one row per table; this bounds the paging loop. */
const MAX_ROLE_ROW_PAGES = 20;
