import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActionModalComponent,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  MasterFilterBarComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  StatusBadgeComponent,
  SubPageComponent,
  SwitchComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import { scrollPageToTop } from '../../shared/utils/scroll.util';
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
  forkJoin,
  from,
  map,
  of,
  reduce,
  switchMap,
  toArray
} from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { ApiReadCacheService } from '../../core/http/api-read-cache.service';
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
import {
  TableUserRow,
  accessText,
  bulkMenuTargets,
  bulkStatusTargets,
  createBody,
  hasAllAccess,
  offersAll,
  searchRows,
  tableUsers,
  utcIso,
  withAllAccess
} from './permission-bulk.util';
import { formatIstDateTime } from '../../shared/utils/field-label.util';
import { toUserRoleListRows, type UserRoleListRow } from '../users/user-roles.util';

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
    NgTemplateOutlet,
    ActionModalComponent,
    ButtonComponent,
    DetailFieldComponent,
    SubPageComponent,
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
    @if (roleId()) {
      <!-- Embedded on a role's details: only that role's permissions -->
      <!-- No Assign button: every feature is listed, and access is given from its row -->
      <app-section-card
        collapsible
        [(open)]="embeddedOpen"
        title="Permissions"
        subtitle="What this role may do in each feature. Every change is saved at once."
      >
        <ng-container *ngTemplateOutlet="body" />
      </app-section-card>
    } @else {
      <app-page-shell>
        @if (detailTable(); as t) {
          <!-- Table details: what the table is, the roles that have it and the users who get it through them -->
          <app-sub-page
            [wrapped]="false"
            [title]="t.tableLabel"
            subtitle="Feature details"
            backLabel="Back to Role Permissions"
            (back)="closeTable()"
          >
            <div class="space-y-5">
              <app-section-card title="Feature">
                <div class="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
                  <app-detail-field label="Feature" [value]="t.tableLabel" />
                  <app-detail-field label="System Code" [value]="t.tableName" [tabular]="true" />
                  <app-detail-field label="Roles with Access" [value]="detailLoading() ? '...' : '' + activeDetailRoles()" [tabular]="true" />
                  <app-detail-field label="Users with Access" [value]="usersLoading() ? '...' : '' + detailUsers().length" [tabular]="true" />
                  <app-detail-field label="Description" [value]="descriptionOf(t) || '-'" [span]="3" />
                </div>
              </app-section-card>

              <app-section-card
                collapsible
                [(open)]="rolesOpen"
                [title]="'Assigned to Roles (' + detailRoles().length + ')'"
                subtitle="Every role with a permission on this feature, active or not."
              >
                <div class="mb-3 max-w-sm">
                  <input
                    appInput
                    size="sm"
                    type="search"
                    class="w-full"
                    aria-label="Search roles"
                    placeholder="Search role, access, menu, status or given by..."
                    [value]="roleSearch()"
                    (input)="roleSearch.set($any($event.target).value)"
                  />
                </div>
                <app-table
                  [columns]="detailRoleColumns"
                  [data]="shownRoles()"
                  [loading]="detailLoading()"
                  [pagination]="true"
                  [pageSize]="10"
                  itemUnit="roles"
                  [emptyMessage]="roleSearch().trim() ? 'No role matches the search.' : 'No role has a permission on this feature.'"
                />
              </app-section-card>

              <app-section-card
                collapsible
                [(open)]="usersOpen"
                [title]="'Assigned to Users (' + detailUsers().length + ')'"
                subtitle="Users get this feature through their roles. Only active permissions and active roles count."
              >
                <div class="mb-3 max-w-sm">
                  <input
                    appInput
                    size="sm"
                    type="search"
                    class="w-full"
                    aria-label="Search users"
                    placeholder="Search name, SSO ID, email, mobile, role or given by..."
                    [value]="userSearch()"
                    (input)="userSearch.set($any($event.target).value)"
                  />
                </div>
                <app-table
                  [columns]="detailUserColumns"
                  [data]="shownUsers()"
                  [loading]="usersLoading()"
                  [pagination]="true"
                  [pageSize]="10"
                  itemUnit="users"
                  [emptyMessage]="userSearch().trim() ? 'No user matches the search.' : 'No user gets this feature.'"
                />
              </app-section-card>
            </div>
          </app-sub-page>
        } @else {
          <!-- No Add button: picking a role lists every feature, and access is given from its row -->
          <app-page-header
            title="Role Permissions"
            [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'User Management' }, { label: 'Role Permissions' }]"
          />
          <ng-container *ngTemplateOutlet="body" />
        }
      </app-page-shell>
    }

    <ng-template #body>
      <!-- Filter bar: exactly the filters the backend returned in availableFilters (no search / status of its own) -->
      @if (visibleFilters().length > 0) {
        <app-master-filter-bar
          [showSearch]="false"
          [showStatusFilter]="false"
          [filters]="visibleFilters()"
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
        <app-section-card [title]="help.processName" subtitle="Process help: the rows below are this process's features">
          @if (canAdd() && roleFilter() && help.missingTables.length > 0) {
            <button actions appButton size="sm" type="button" (click)="openAddForProcess(help)">
              <app-icon name="plus" size="sm" />
              <span>Add missing ({{ help.missingTables.length }})</span>
            </button>
          }
          <div class="space-y-3 text-[13px]">
            <!-- The long process description stays behind the "i" button -->
            @if (help.description) {
              <div>
                <button
                  appButton
                  variant="ghost"
                  size="sm"
                  type="button"
                  [attr.aria-expanded]="processInfoOpen()"
                  [attr.aria-label]="(processInfoOpen() ? 'Hide' : 'Show') + ' what ' + help.processName + ' needs'"
                  (click)="processInfoOpen.set(!processInfoOpen())"
                >
                  <app-icon name="info-circle" size="sm" />
                  <span>{{ processInfoOpen() ? 'Hide details' : 'What this process needs' }}</span>
                </button>
                @if (processInfoOpen()) {
                  <p class="mt-2 whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">{{ help.description }}</p>
                }
              </div>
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
          title="Select a filter to view permissions"
          description="Choose a role, feature, or status, or enter a search term above to view and manage permissions."
        />
      } @else {
        <!-- Select rows of this page and switch them Active / Inactive in one go -->
        @if (canEdit() && rows().length > 0) {
          <div class="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
            @if (!selectMode()) {
              <!-- The row checkboxes appear only after "Select" -->
              <button appButton variant="outline" size="xs" type="button" (click)="startSelect()">
                <app-icon name="check" size="sm" />
                <span>Select</span>
              </button>
            } @else {
              <label class="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  class="h-4 w-4 cursor-pointer accent-primary"
                  [checked]="allOnPageSelected()"
                  [disabled]="saving()"
                  (change)="selectPage($any($event.target).checked)"
                />
                <span>Select all on this page</span>
              </label>
              <span class="font-medium text-slate-600">{{ selected().size }} selected</span>
              @if (selected().size > 0) {
                <button appButton size="xs" type="button" [disabled]="saving()" (click)="bulkStatus(true)">Set Active</button>
                <button appButton variant="outline" size="xs" type="button" [disabled]="saving()" (click)="bulkStatus(false)">Set Inactive</button>
                <button appButton variant="outline" size="xs" type="button" [disabled]="saving()" (click)="bulkMenu(true)">Show in Menu</button>
                <button appButton variant="outline" size="xs" type="button" [disabled]="saving()" (click)="bulkMenu(false)">Hide from Menu</button>
              }
              <button appButton variant="ghost" size="xs" type="button" class="ml-auto" [disabled]="saving()" (click)="endSelect()">Done</button>
            }
          </div>
        }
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
          [trackBy]="trackRow"
          [emptyMessage]="roleId() ? 'No features match the filters.' : 'No permissions found. Change the filters, or pick a role to see all its features.'"
          [customTemplates]="{ select: selectTpl, table: tableTpl, access: accessTpl, menu: menuTpl, action: actionTpl }"
        />
      }

      <!-- Row selection (bulk Active / Inactive) -->
      <ng-template #selectTpl let-row>
        <div class="flex justify-center" (click)="$event.stopPropagation()">
          <input
            type="checkbox"
            class="h-4 w-4 cursor-pointer accent-primary"
            [attr.aria-label]="'Select ' + row.tableLabel"
            [checked]="selected().has(row.key)"
            [disabled]="saving()"
            (change)="toggleSelected(row, $any($event.target).checked)"
          />
        </div>
      </ng-template>

      <!-- Table name with an "i" button that shows the table's description -->
      <ng-template #tableTpl let-row>
        <div class="min-w-[200px] max-w-[280px]">
          <div class="flex items-center gap-1">
            @if (roleId()) {
              <span class="font-medium text-slate-700">{{ row.tableLabel }}</span>
            } @else {
              <!-- Opens the table's details: what it is, the roles that have it and the users who get it -->
              <a
                href=""
                class="font-medium text-navy hover:underline"
                [attr.aria-label]="'Details of ' + row.tableLabel"
                (click)="$event.preventDefault(); $event.stopPropagation(); openTable(row)"
              >{{ row.tableLabel }}</a>
            }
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
              {{ descriptionOf(row) || 'No description for this feature.' }}
            </p>
          }
        </div>
      </ng-template>

      <!-- Access ticks: each change is saved at once -->
      <ng-template #accessTpl let-row>
        <div class="flex items-center gap-4 select-none py-1">
          <!-- "All": ticks every method the table has at once (unticking clears them all) -->
          @if (offersAll(row)) {
            <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700" [class.cursor-pointer]="canEdit()">
              <input
                type="checkbox"
                class="h-4 w-4 cursor-pointer accent-primary"
                [checked]="hasAllAccess(row)"
                [disabled]="!canEdit() || isRowSaving(row)"
                (change)="toggleAllAccess(row, $event)"
              />
              <span>All</span>
            </label>
          }
          @for (opt of accessOptions; track opt.key) {
            <!-- null from the backend = the method does not exist for this table (e.g. Add / Edit on Audit Logs) -->
            @if (row[opt.key] !== null) {
              <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700" [class.cursor-pointer]="canEdit()">
                <input
                  type="checkbox"
                  class="h-4 w-4 cursor-pointer accent-primary"
                  [checked]="row[opt.key]"
                  [disabled]="!canEdit() || isRowSaving(row)"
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
            [disabled]="!canEdit() || isRowSaving(row) || row.granted === false"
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
              [disabled]="!canEdit() || isRowSaving(row)"
              (change)="saveMenuName(row, $any($event.target).value)"
              (keydown.enter)="$any($event.target).blur()"
            />
          } @else {
            <span class="text-xs text-slate-400">Not in menu</span>
          }
        </div>
      </ng-template>

      <ng-template #actionTpl let-row>
        <div class="flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap" (click)="$event.stopPropagation()">
          @if (canEdit()) {
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              [disabled]="saving()"
              (click)="openEdit(row)"
              title="Edit Permission"
              aria-label="Edit Permission"
            >
              <app-icon name="edit" size="sm" />
            </button>
            <div
              class="inline-flex items-center"
              [title]="row.granted === false ? 'Not allowed (Click to give View access)' : row.status ? 'Status: Active (Click to deactivate)' : 'Status: Inactive (Click to activate)'"
              (click)="$event.stopPropagation()"
            >
              <app-switch
                color="status"
                [checked]="row.granted !== false && row.status"
                [label]="row.granted === false ? 'Not allowed' : row.status ? 'Active' : 'Inactive'"
                [disabled]="isRowSaving(row)"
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
        [description]="editing() ? 'Change what this role may do in the feature and how it appears in the menu.' : 'Give a role access to one or more features.'"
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
              [disabled]="!!editing() || !!roleId()"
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
                placeholder="Pick a process to fill in its features"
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
              <label class="font-medium text-slate-700">{{ editing() ? 'Feature' : 'Features*' }}</label>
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
                searchPlaceholder="Search features..."
                emptyText="No feature matches"
                placeholder="Select features"
                selectAllLabel="Select all features"
                [options]="tableOptions()"
                [(values)]="form.tables"
                [invalid]="submitted() && form.tables.length === 0"
              />
              @if (submitted() && form.tables.length === 0) {
                <p class="mt-1 text-xs font-medium text-rose-700">Select at least one feature.</p>
              } @else if (alreadyGranted().length > 0) {
                <p class="mt-1 text-xs text-amber-700">
                  Already granted to this role, will be updated: {{ alreadyGranted().join(', ') }}
                </p>
              } @else if (form.tables.length > 0) {
                <p class="mt-1 text-xs text-slate-500">A feature the role already has is updated, not added twice.</p>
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
                  <p class="mt-1 text-xs text-slate-500">Leave empty to use the feature name.</p>
                </div>
              } @else {
                <p class="text-xs text-slate-500">Each feature uses its own name. Edit a row to give it its own menu name.</p>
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
    </ng-template>
  `
})
export class PermissionMasterComponent implements OnInit {
  /**
   * Embedded on a role's details (Roles > View): shows and assigns only this role's permissions, without the page
   * frame and without the Role filter; the dialog's role is fixed. Null: the full Role Permissions screen.
   */
  readonly roleId = input<string | null>(null);
  /** Embedded on a role: the Permissions section is open (it can be collapsed). */
  readonly embeddedOpen = signal(true);

  /** The filter bar's filters: all the backend's, minus the Role filter when embedded on a role. */
  protected readonly visibleFilters = computed(() =>
    this.roleId() ? this.serverFilters().filter(f => f.key !== 'roleId') : this.serverFilters()
  );

  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly apiCache = inject(ApiReadCacheService);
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
  readonly savingRowKeys = signal<ReadonlySet<string>>(new Set());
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
  /** The process help's long description is shown ("i" button); closed by default. */
  readonly processInfoOpen = signal(false);

  /** True once a filter value is chosen; before that the backend sends no rows, only the filter definitions. */
  readonly hasActiveFilter = computed(() => Object.keys(this.queryFilters(this.filterValues())).length > 0);

  /** The role picked in the backend's `roleId` filter, or '' when none. */
  protected readonly roleFilter = computed(() => this.roleId() || (this.filterValues()['roleId'] ?? ''));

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

  private static readonly SELECT_COLUMN: TableColumn<PermissionRow> =
    { key: 'select', label: '', type: 'custom', align: 'center', width: 'w-10 min-w-[40px]' };

  // ---- Selection and bulk Active / Inactive (rows of the page shown) ----

  /**
   * Keys (`roleId/tableName`) of the selected rows; cleared whenever another page or filter is read. Keys, not ids:
   * every feature a role has no row for has id 0.
   */
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly allOnPageSelected = computed(() => {
    const rows = this.rows();
    const selected = this.selected();
    return rows.length > 0 && rows.every(r => selected.has(r.key));
  });

  toggleSelected(row: PermissionRow, on: boolean): void {
    this.selected.update(set => {
      const next = new Set(set);
      if (on) next.add(row.key);
      else next.delete(row.key);
      return next;
    });
  }

  selectPage(on: boolean): void {
    this.selected.set(on ? new Set(this.rows().map(r => r.key)) : new Set());
  }

  /** POST /api/roles/permissions: gives the role a feature it has no row for yet, with the wanted access. */
  private create$(row: PermissionRow, values: Pick<PermissionRow, 'get' | 'post' | 'put'> & { enableInMenu?: boolean }): Observable<unknown> {
    return this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.ADD, { body: createBody(row, values) });
  }

  clearSelection(): void {
    this.selected.set(new Set());
  }

  /** "Select" was pressed: the row checkboxes and bulk actions show until "Done". */
  readonly selectMode = signal(false);

  startSelect(): void {
    this.selectMode.set(true);
  }

  endSelect(): void {
    this.selectMode.set(false);
    this.clearSelection();
  }

  /**
   * Shows (or hides) the selected rows in the menu: PUT {id} with the row's values and the new menu switch. Rows
   * already in that state and features without access are skipped.
   */
  bulkMenu(inMenu: boolean): void {
    const targets = bulkMenuTargets(this.rows(), this.selected(), inMenu);
    const label = inMenu ? 'shown in the menu' : 'hidden from the menu';
    if (targets.length === 0) {
      this.notifications.info(`The selected features are already ${label}, or have no access yet.`);
      return;
    }
    if (inMenu && targets.some(r => !r.get)) this.notifications.warning('A menu link needs View access to open the screen.');
    this.runBulk(
      targets,
      row => this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.UPDATE, { id: row.id, body: toRolePermissionBody({ ...row, enableInMenu: inMenu }) }),
      label
    );
  }

  /** Saves the rows one after another (a failed one does not stop the rest), then shows the saved rows and a summary. */
  private runBulk(targets: PermissionRow[], call: (row: PermissionRow) => Observable<unknown>, doneLabel: string): void {
    this.saving.set(true);
    from(targets)
      .pipe(
        concatMap(row =>
          call(row).pipe(
            map(res => ({ ok: true as const, res })),
            // The HTTP layer shows the error; the next row is still saved.
            catchError(() => of({ ok: false as const, res: null }))
          )
        ),
        toArray(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(results => {
        const saved = results.filter(r => r.ok);
        for (const r of saved) this.applySaved(r.res);
        this.saving.set(false);
        if (saved.length > 0) this.syncOwnPermissions();
        const failed = results.length - saved.length;
        if (failed === 0) {
          this.clearSelection();
          this.notifications.success(`${saved.length} permission${saved.length === 1 ? '' : 's'} ${doneLabel}.`);
        } else {
          this.notifications.warning(`${saved.length} ${doneLabel}, ${failed} could not be changed.`);
        }
      });
  }

  /** Switches the selected rows Active (or Inactive): PATCH {id}/status per row that is not in that state yet. */
  bulkStatus(active: boolean): void {
    const targets = bulkStatusTargets(this.rows(), this.selected(), active);
    const label = active ? 'Active' : 'Inactive';
    if (targets.length === 0) {
      this.notifications.info(`The selected permissions are already ${label.toLowerCase()}.`);
      return;
    }
    this.saving.set(true);
    from(targets)
      .pipe(
        concatMap(row =>
          // A feature without a row is given View access; a saved row only changes its Active switch.
          (row.granted === false
            ? this.create$(row, { get: true, post: false, put: false })
            : this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.STATUS, { id: row.id, body: { status: active } })
          ).pipe(
            map(res => ({ ok: true as const, res })),
            // The HTTP layer shows the error; the next row is still saved.
            catchError(() => of({ ok: false as const, res: null }))
          )
        ),
        toArray(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(results => {
        const saved = results.filter(r => r.ok);
        for (const r of saved) this.applySaved(r.res);
        this.saving.set(false);
        if (saved.length > 0) this.syncOwnPermissions();
        const failed = results.length - saved.length;
        if (failed === 0) {
          this.clearSelection();
          this.notifications.success(`${saved.length} permission${saved.length === 1 ? '' : 's'} set ${label}.`);
        } else {
          this.notifications.warning(`${saved.length} set ${label}, ${failed} could not be changed.`);
        }
      });
  }

  // ---- Table details (click a table name) ----

  /** The table whose details are shown, or null (the list). */
  readonly detailTable = signal<PermissionRow | null>(null);
  readonly detailRoles = signal<DetailRoleRow[]>([]);
  readonly detailUsers = signal<DetailUserRow[]>([]);
  readonly detailLoading = signal(false);
  readonly usersLoading = signal(false);
  /** Roles whose permission on the table is switched on. */
  readonly activeDetailRoles = signal(0);
  /** The two tables of the feature details: open or closed, and their search text. */
  readonly rolesOpen = signal(true);
  readonly usersOpen = signal(true);
  readonly roleSearch = signal('');
  readonly userSearch = signal('');
  readonly shownRoles = computed(() =>
    searchRows(this.detailRoles(), ['roleName', 'access', 'menu', 'status', 'givenOn', 'givenBy', 'changedOn', 'changedBy'], this.roleSearch())
  );
  readonly shownUsers = computed(() =>
    searchRows(this.detailUsers(), ['name', 'ssoId', 'email', 'mobile', 'viaRoles', 'accessSinceText', 'accessGivenBy'], this.userSearch())
  );
  private detailSeq = 0;

  protected readonly detailRoleColumns: TableColumn<DetailRoleRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'roleName', label: 'Role' },
    { key: 'access', label: 'Access' },
    { key: 'menu', label: 'Menu' },
    { key: 'status', label: 'Status' },
    { key: 'givenOn', label: 'Access Given On', cellClass: 'tabular-nums' },
    { key: 'givenBy', label: 'Given By' },
    { key: 'changedOn', label: 'Last Changed', cellClass: 'tabular-nums' },
    { key: 'changedBy', label: 'Changed By' }
  ];

  protected readonly detailUserColumns: TableColumn<DetailUserRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'name', label: 'Name' },
    { key: 'ssoId', label: 'SSO ID' },
    { key: 'email', label: 'Email' },
    { key: 'mobile', label: 'Mobile' },
    { key: 'viaRoles', label: 'Through Roles' },
    { key: 'accessSinceText', label: 'Access Given On', cellClass: 'tabular-nums' },
    { key: 'accessGivenBy', label: 'Given By' }
  ];

  /**
   * Opens a table's details: every role with a permission on it (GET /roles/permissions?tableName=), then the users of
   * the roles whose permission is on (GET /roles/users?roleId=), each user once.
   */
  openTable(row: PermissionRow): void {
    const seq = ++this.detailSeq;
    this.detailTable.set(row);
    this.detailRoles.set([]);
    this.detailUsers.set([]);
    this.roleSearch.set('');
    this.userSearch.set('');
    this.rolesOpen.set(true);
    this.usersOpen.set(true);
    this.activeDetailRoles.set(0);
    this.detailLoading.set(true);
    this.usersLoading.set(true);
    scrollPageToTop();
    this.readTableRows(row.tableName)
      .pipe(
        switchMap(grants => {
          if (seq !== this.detailSeq) return EMPTY;
          this.detailRoles.set(
            grants.map((g, i) => ({
              sNo: i + 1,
              roleName: g.roleName || `Role ${g.roleId}`,
              access: accessText(g),
              menu: g.enableInMenu ? g.menuCallingName || g.tableLabel : 'Not in menu',
              status: g.status ? 'Active' : 'Inactive',
              givenOn: g.givenAt ? formatIstDateTime(g.givenAt) : '-',
              givenBy: g.givenBy || '-',
              changedOn: g.changedAt ? formatIstDateTime(g.changedAt) : '-',
              changedBy: g.changedBy || '-'
            }))
          );
          const active = grants.filter(g => g.status);
          this.activeDetailRoles.set(active.length);
          this.detailLoading.set(false);
          if (active.length === 0) return of([] as DetailUserRow[]);
          return forkJoin(active.map(g => this.readRoleUsers(g.roleId).pipe(map(users => [g.roleId, users] as const)))).pipe(
            map(pairs =>
              tableUsers(
                active.map(g => ({ roleId: g.roleId, roleName: g.roleName || `Role ${g.roleId}`, grantedAt: g.givenAt, grantedBy: g.givenBy })),
                new Map(pairs)
              ).map(u => ({
                ...u,
                accessSinceText: u.accessSince ? formatIstDateTime(u.accessSince) : '-',
                accessGivenBy: u.accessGivenBy || '-'
              }))
            )
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: users => {
          if (seq !== this.detailSeq) return;
          this.detailUsers.set(users);
          this.usersLoading.set(false);
        },
        error: () => {
          if (seq !== this.detailSeq) return;
          this.detailLoading.set(false);
          this.usersLoading.set(false);
        }
      });
  }

  closeTable(): void {
    this.detailSeq++;
    this.detailTable.set(null);
  }

  /**
   * Every role's row on one feature, with when the role was given it (`createdAt`) and when it last changed
   * (`updatedAt`): GET /api/roles/permissions?tableName=&page=n&pageSize=100, page after page.
   */
  private readTableRows(tableName: string): Observable<DetailGrant[]> {
    const page = (n: number) =>
      this.http
        .call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.LIST, {
          params: { tableName, page: n, pageSize: ROLE_ROWS_PAGE_SIZE },
          flags: { skipCache: true }
        })
        .pipe(map(res => ({ n, ...pagedItems(res) })));
    return page(1).pipe(
      expand(p => (p.n < p.totalPages && p.n < MAX_ROLE_ROW_PAGES ? page(p.n + 1) : EMPTY)),
      reduce((all, p) => [...all, ...p.items], [] as unknown[]),
      map(items =>
        items
          .map(item => {
            const [row] = toPageRows([item], i => toRoleTablePermission(i));
            const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            const who = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
            return row
              ? {
                ...row,
                givenAt: utcIso(raw['createdAt']),
                changedAt: utcIso(raw['updatedAt']),
                givenBy: who(raw['givenBy']),
                changedBy: who(raw['changedBy'])
              }
              : null;
          })
          .filter((r): r is DetailGrant => !!r)
          .filter(r => r.tableName.toLowerCase() === tableName.toLowerCase())
          .sort((a, b) => a.roleName.localeCompare(b.roleName))
      )
    );
  }

  /** Every user holding a role: GET /api/roles/users?roleId=&page=n&pageSize=100, page after page. */
  private readRoleUsers(roleId: number): Observable<UserRoleListRow[]> {
    const page = (n: number) =>
      this.http
        .call<unknown>(API_ENDPOINTS.USER_ROLE_ASSIGNMENTS.LIST, {
          params: { roleId, page: n, pageSize: ROLE_ROWS_PAGE_SIZE },
          flags: { skipCache: true }
        })
        .pipe(map(res => ({ n, ...pagedItems(res) })));
    return page(1).pipe(
      expand(p => (p.n < p.totalPages && p.n < MAX_ROLE_ROW_PAGES ? page(p.n + 1) : EMPTY)),
      reduce((all, p) => [...all, ...p.items], [] as unknown[]),
      map(items => toUserRoleListRows(items)),
      // A failed read leaves this role's users out instead of failing the whole list (the HTTP layer shows the error).
      catchError(() => of([] as UserRoleListRow[]))
    );
  }

  private static readonly ROLE_COLUMN: TableColumn<PermissionRow> =
    { key: 'roleName', label: 'Role', cellClass: 'min-w-[140px] font-medium text-slate-700' };

  /** The table's columns. The Role column is left out while a role is picked in the filter: every row is that role. */
  readonly columns = computed<TableColumn<PermissionRow>[]>(() => [
    ...(this.canEdit() && this.selectMode() ? [PermissionMasterComponent.SELECT_COLUMN] : []),
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    ...(this.roleFilter() ? [] : [PermissionMasterComponent.ROLE_COLUMN]),
    { key: 'table', label: 'Feature', type: 'custom' },
    { key: 'access', label: 'Access', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'menu', label: 'Menu', type: 'custom', cellClass: 'min-w-[240px]' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[160px]' }
  ]);

  /** Rows are tracked by `roleId/tableName`: every feature a role has no row for has id 0. */
  protected readonly trackRow = (row: PermissionRow): string => row.key;
  protected readonly rowClass = (row: PermissionRow): string =>
    // Solid backgrounds: the pinned columns take the row's background and must hide what scrolls under them.
    row.granted === false ? '!bg-slate-50' : row.status ? 'bg-white' : 'app-row-muted';

  // Embedded on a role: read again once the `roleId` input is known (the constructor's read is then ignored).
  ngOnInit(): void {
    if (this.roleId()) this.loadPage(1);
  }

  private readonly route = inject(ActivatedRoute);
  private readonly filterChanges$ = new Subject<Record<string, string>>();
  private pendingRoleQuery: { roleId: string; roleName: string } | null = null;

  constructor() {
    const qp = this.route.snapshot.queryParamMap;
    const roleId = qp.get('roleId')?.trim() ?? '';
    const roleName = (qp.get('roleName') ?? qp.get('role') ?? '').trim();
    if (roleId || roleName) {
      this.pendingRoleQuery = { roleId, roleName };
      if (roleId) this.filterValues.set({ roleId });
    }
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

  protected readonly offersAll = offersAll;
  protected readonly hasAllAccess = hasAllAccess;

  /** The row's "All" tick: View, Add and Edit together, saved at once (unticking clears them all). */
  toggleAllAccess(row: PermissionRow, event: Event): void {
    const next = withAllAccess(row, (event.target as HTMLInputElement).checked);
    if (next.get === row.get && next.post === row.post && next.put === row.put) return;
    this.update(row, next);
  }

  toggleAccess(row: PermissionRow, key: AccessKey, event: Event): void {
    if (!this.canEdit() || this.saving()) return;
    const checked = (event.target as HTMLInputElement).checked;
    this.update(row, { ...row, [key]: checked });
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

  /** PATCH /api/roles/permissions/{id}/status. A feature without a row is given View access (POST) instead. */
  toggleStatus(row: PermissionRow): void {
    if (this.isRowSaving(row)) return;
    this.setRowSaving(row, true);
    const call$ = row.granted === false
      ? this.create$(row, { get: true, post: false, put: false })
      : this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.STATUS, {
        id: row.id,
        body: { status: !row.status },
        flags: { skipLoading: true }
      });
    call$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => this.afterRowSave(row, res),
        error: () => this.afterFailedSave(row)
      });
  }

  // ---- internals ----

  /**
   * A row being saved: its own controls are locked (other rows stay usable), and every row while a bulk change runs.
   * By key, not id: every feature a role has no row for has id 0.
   */
  protected isRowSaving(row: PermissionRow): boolean {
    return this.saving() || this.savingRowKeys().has(row.key);
  }
  private setRowSaving(row: PermissionRow, busy: boolean): void {
    this.savingRowKeys.update(prev => {
      const next = new Set(prev);
      if (busy) next.add(row.key);
      else next.delete(row.key);
      return next;
    });
  }
  /**
   * PUT /api/roles/permissions/{id} with the row's new values. A feature the role has no row for is created (POST)
   * with them instead, active.
   */
  private update(row: PermissionRow, next: PermissionRow): void {
    if (this.isRowSaving(row)) return;
    this.setRowSaving(row, true);
    const call$ = row.granted === false
      ? this.create$(row, next)
      : this.http.call<unknown>(API_ENDPOINTS.ROLE_PERMISSIONS.UPDATE, {
        id: row.id,
        body: toRolePermissionBody(next),
        flags: { skipLoading: true }
      });
    call$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => this.afterRowSave(row, res),
        error: () => this.afterFailedSave(row)
      });
  }

  /** A row's PUT / PATCH / POST answered: show the saved row from the answer, and refresh the user's own menu and buttons. */
  private afterRowSave(row: PermissionRow, response: unknown): void {
    this.setRowSaving(row, false);
    this.applySaved(response);
    this.syncOwnPermissions();
  }


  /**
   * A save failed (the HTTP layer shows the error): redraw the row with its stored values, so a checkbox or switch
   * the user flipped goes back to what is saved.
   */
  private afterFailedSave(row: PermissionRow): void {
    this.setRowSaving(row, false);
    // By key: every feature without a row has id 0.
    this.rows.update(list => list.map(r => (r.key === row.key ? { ...row } : r)));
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
    // A feature that had no row (listed for a role, id 0) is replaced in place by its new row.
    const at = list.findIndex(r => r.id === saved.id || (r.granted === false && r.key.toLowerCase() === saved.key.toLowerCase()));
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
        : 'Every feature of this process is granted. Check the View / Add / Edit ticks against the description.'
    });
  }

  private resolveRoleQueryParam(query: { roleId: string; roleName: string }): string {
    const choices = this.roleChoices();
    if (query.roleId && choices.some(c => c.value === query.roleId)) return query.roleId;
    if (query.roleName) {
      const target = query.roleName.toLowerCase();
      const byName = choices.find(c => c.label.trim().toLowerCase() === target);
      if (byName) return byName.value;
    }
    return query.roleId;
  }

  /** The filter values to send: the non-empty ones of the filters the backend offers (`{}` before they are known). */
  private queryFilters(values: Record<string, string>): Record<string, string> {
    const known = new Set(this.serverFilters().map(f => f.key));
    const picked = Object.fromEntries(
      Object.entries(values).filter(([key, value]) => known.has(key) && value !== '' && value != null)
    );
    // Embedded on a role: always that role's rows, from the first request on.
    const roleId = this.roleId();
    return roleId ? { ...picked, roleId } : picked;
  }

  /**
   * GET /api/roles/permissions?page&pageSize&<filters>. The first request also asks for the filter definitions
   * (`filter=true`); they build the filter bar and the dialog's role and table choices.
   */
  loadPage(page: number): void {
    const seq = ++this.loadSeq;
    // A selection belongs to the page it was made on.
    this.selected.set(new Set());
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
                ? { ...f, placeholder: 'Search by feature, menu or role name...' }
                : f.key === 'tableName'
                  // The backend calls it "Table"; the screen says "Feature".
                  ? { ...f, label: 'Feature', placeholder: 'All Features', searchable: true }
                  : f.type === 'select' ? { ...f, searchable: true } : f
            );
            this.serverFilters.set(filters);
            this.roleChoices.set(filterChoices(res, 'roleId'));
            this.tableChoices.set(filterChoices(res, 'tableName'));
            this.processChoices.set(filterChoices(res, 'processId'));
            if (!this.roleId() && this.pendingRoleQuery) {
              const matchedRoleId = this.resolveRoleQueryParam(this.pendingRoleQuery);
              this.pendingRoleQuery = null;
              if (matchedRoleId) {
                this.filterValues.update(v => ({ ...v, roleId: matchedRoleId }));
                this.loadPage(1);
                return;
              }
            }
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
      // The role's list also names every feature it has no row for (granted false): those are not rows to update.
      map(items => toGrantRows(items, item => toRoleTablePermission(item, Number(roleId))).filter(r => r.granted !== false))
    );
  }

  /**
   * Reloads the signed-in user's own permissions (GET /auth/permissions) after a change, so the sidebar, menu names and
   * buttons follow at once when the changed role is the one in use.
   */
  private syncOwnPermissions(): void {
    this.apiCache.clear();
    this.tableAccess.refresh();
  }
}

/** A role on a feature's details: its access, menu, status and when it was given / last changed (IST text). */
interface DetailRoleRow {
  sNo: number;
  roleName: string;
  access: string;
  menu: string;
  status: string;
  givenOn: string;
  /** SSO ID of who gave the role the feature ("System" when seeded). */
  givenBy: string;
  changedOn: string;
  changedBy: string;
}

/** A role's permission on a feature, with when and by whom it was given and last changed. */
type DetailGrant = PermissionRow & { givenAt: string | null; changedAt: string | null; givenBy: string | null; changedBy: string | null };

/** A user on a feature's details, with when they got the feature (IST text). */
type DetailUserRow = TableUserRow & { accessSinceText: string };

/** Rows per page of the list. */
const LIST_PAGE_SIZE = 10;
/** The backend allows at most 100 rows per page. */
const ROLE_ROWS_PAGE_SIZE = 100;
/** A role has one row per table; this bounds the paging loop. */
const MAX_ROLE_ROW_PAGES = 20;
