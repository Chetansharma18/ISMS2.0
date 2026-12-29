import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, map } from 'rxjs';
import {
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  MasterFilterBarComponent,
  ModalComponent,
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
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { HttpService } from '../../core/http/http.service';
import { humanizeRoleName } from '../../core/auth/sso-session.util';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { toModuleFilters } from '../modules/table-module.util';
import { ListViewToolsComponent } from '../../shared/components/list-view-tools/list-view-tools.component';
import {
  AUDIT_LOG_TABLE,
  AuditField,
  DateRange,
  EMPTY_DATE_RANGE,
  auditAwareColumns,
  auditFieldsIn,
  dateRangeQuery,
  isDateRangeActive,
  visibleColumns,
  withAuditColumns
} from '../../shared/utils/list-view.util';
import { pageInfo, pagedItems } from '../admin-master/role-permissions.util';
import {
  DepartmentUserDetail,
  DepartmentUserRow,
  DepartmentUserStatus,
  OicDetail,
  OicFormErrors,
  OicFormOptions,
  OicFormValues,
  SSO_ID_PATTERN,
  UserLookup,
  blocksOf,
  detailToRow,
  districtsOf,
  emptyOicForm,
  locationText,
  lookupAction,
  ssoView,
  statusVariant,
  toCreateRequest,
  oicFormErrors,
  oicFormFrom,
  toDepartmentUserDetail,
  toDepartmentUserRow,
  toOicDetail,
  toOicFormOptions,
  toOicRequest,
  toUserLookup,
  upsertOic
} from './department-user.util';

/** Backend table that grants this screen (TableList). */
const TABLE = 'departmentUserManagement';
const LIST_PAGE_SIZE = 10;

/**
 * Department Users (backend `/api/department-users`), in two sections:
 * 1. Add (header button) opens a dialog: find a person by SSO ID. In ISMS already: add them (optionally with a role, given now). Not signed in yet: add them
 *    with a role; they become active and get it on their first SSO sign-in (Pending until then). Already added: open
 *    them to map schemes. Below, the department users list
 *    (filters = the backend's `availableFilters`, one server page at a time, newest change first).
 * 2. The selected user's Scheme & District Maps: scheme / state / district / block. The dropdowns come
 *    from one call (GET oic/form) when the OIC form first opens. Saves answer the saved record, shown without a refetch.
 * No delete: users and mappings are switched off.
 */
@Component({
  selector: 'app-department-users-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ListViewToolsComponent,
    ButtonComponent,
    DetailFieldComponent,
    DropdownComponent,
    EmptyStateComponent,
    IconComponent,
    InputDirective,
    MasterFilterBarComponent,
    ModalComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    StatusBadgeComponent,
    SwitchComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      @if (viewingId() === null) {
      <app-page-header
        title="Department Users"
        subtitle="Onboard departmental officers via SSO ID, assign system roles, and manage their scheme and district mappings."
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Department Users' }]"
      >
        @if (canAdd()) {
          <button appButton size="sm" type="button" (click)="openAdd()">
            <app-icon name="plus" size="sm" />
            <span>Add</span>
          </button>
        }
      </app-page-header>

      <!-- Department users -->
      <div>
          @if (serverFilters().length > 0) {
            <app-master-filter-bar
              [showSearch]="false"
              [showStatusFilter]="false"
              [filters]="serverFilters()"
              [filterValues]="filterValues()"
              (filterValuesChange)="setFilters($event)"
              [totalCount]="totalCount()"
              [filteredCount]="totalCount()"
              itemUnit="department users"
              (resetFilters)="resetAll()"
            >
              <!-- Created / Updated date range (sent to the backend) and the optional columns -->
              <app-list-view-tools
                [columns]="availableColumns()"
                [(shown)]="shownColumns"
                [dateRange]="dateRange()"
                (dateRangeChange)="setDateRange($event)"
                [showDateFilter]="seenAuditFields().has('createdAt') || dateActive()"
                storageKey="department-users"
              />
            </app-master-filter-bar>
          }
          @if (!loading() && rows().length === 0) {
            <app-empty-state
              icon="users"
              title="No department users"
              [description]="hasActiveFilter() ? 'No department user matches these filters.' : 'Use Add to find a person by SSO ID and add them.'"
            />
          } @else {
            <app-table
              [columns]="displayColumns()"
              [data]="rows()"
              [loading]="loading()"
              [pagination]="true"
              [pageSize]="pageSize"
              [totalItems]="totalCount()"
              [page]="page()"
              (pageChange)="loadPage($event)"
              itemUnit="department users"
              emptyMessage="No department users."
              [customTemplates]="{ user: userTpl, charge: chargeTpl, status: statusTpl, action: actionTpl }"
            />
          }
      </div>

      } @else {
      <!-- ===== One user's Scheme & District Map, on its own page (?user=id) ===== -->
      <app-page-header
        [title]="'Scheme & District Map' + (selected()?.name || selected()?.ssoId ? ': ' + (selected()?.name || selected()?.ssoId) : '')"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Department Users', url: '/admin/department-users' }, { label: 'Scheme & District Map' }]"
        [showBack]="true"
        backTitle="Back to Department Users"
        (back)="closeUser()"
      />
      @if (selected(); as d) {
        <app-section-card [title]="d.name || d.ssoId" [subtitle]="d.ssoId + (d.email ? ' · ' + d.email : '')">
          <div actions class="flex items-center gap-3">
            @if (d.status === 'Pending') {
              <app-status-badge variant="warning">
                Pending first sign-in{{ d.role ? ' · ' + roleName(d.role.name) : '' }}
              </app-status-badge>
            } @else {
              <app-switch
                [checked]="d.isActive"
                [label]="d.isActive ? 'Active' : 'Inactive'"
                [disabled]="!canEdit() || busy()"
                (toggled)="setUserStatus(d, $event)"
              />
            }
            <button appButton size="sm" type="button" [disabled]="!canAdd()" [title]="canAdd() ? '' : noMapRight" (click)="openOic(d)">
              <app-icon name="plus" size="sm" />
              <span>Map Scheme & District</span>
            </button>
          </div>
          @if (detailLoading()) {
            <p class="text-sm text-slate-500">Loading...</p>
          } @else if (d.oicDetails.length === 0) {
            <app-empty-state icon="clipboard" title="Not mapped yet" description="Map the scheme and the state, district or block this officer handles.">
              <button appButton size="sm" type="button" class="mt-3" [disabled]="!canAdd()" (click)="openOic(d)">
                <app-icon name="plus" size="sm" />
                <span>Map</span>
              </button>
              @if (!canAdd()) {
                <p class="mt-2 text-xs text-amber-800">{{ noMapRight }}</p>
              }
            </app-empty-state>
          } @else {
            <app-table
              [columns]="oicColumns()"
              [data]="d.oicDetails"
              itemUnit="maps"
              emptyMessage="No scheme & district maps."
              [customTemplates]="{ scheme: oicSchemeTpl, location: oicLocationTpl, oicStatus: oicStatusTpl, oicAction: oicActionTpl }"
            />
          }
        </app-section-card>
      } @else if (detailLoading()) {
        <p class="text-sm text-slate-500">Loading...</p>
      }
      }
    </app-page-shell>

    <!-- Add: find the person by SSO ID; their details, the role and Add below -->
    @if (addOpen()) {
      <app-modal
        title="Add Department User"
        subtitle="Enter the person's Rajasthan SSO ID and search. A person already in ISMS shows their ISMS details. A new user (never signed in to ISMS) is looked up in Rajasthan SSO with your SSO session: add them with a role and they become active when they first sign in."
        size="lg"
        [closeOnBackdrop]="false"
        (close)="closeAdd()"
      >
        <form class="flex flex-col gap-2 sm:flex-row sm:items-start" (ngSubmit)="lookup()">
          <div class="flex-1">
            <label class="sr-only" for="dept-sso">SSO ID</label>
            <input
              id="dept-sso"
              name="ssoId"
              appInput
              type="text"
              maxlength="100"
              autocomplete="off"
              placeholder="Enter SSO ID"
              [ngModel]="ssoQuery()"
              (ngModelChange)="ssoQuery.set($event); lookupError.set(''); found.set(null)"
              [invalid]="!!lookupError()"
            />
            @if (lookupError()) {
              <p class="mt-1 text-xs font-medium text-rose-700">{{ lookupError() }}</p>
            }
          </div>
          <button appButton type="submit" [loading]="lookupBusy()" class="shrink-0">
            <app-icon name="search" size="sm" />
            <span>Search</span>
          </button>
        </form>

        @if (found(); as user) {
          <div class="mt-4 rounded-lg border border-slate-200 p-4">
            @if (user.exists) {
              <div class="mb-3 flex flex-wrap items-center gap-2">
                <app-status-badge variant="success">Already in ISMS</app-status-badge>
                <span class="text-xs text-slate-500">This person has signed in to ISMS before. Details are from their ISMS account.</span>
              </div>
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <app-detail-field label="Name" [value]="user.name" />
                <app-detail-field label="SSO ID" [value]="user.ssoId" [tabular]="true" />
                <app-detail-field label="Roles" [value]="rolesText(user.roles)" />
                <app-detail-field label="Personal email (SSO)" [value]="user.email || '-'" />
                <app-detail-field label="Personal mobile (SSO)" [value]="user.mobile || '-'" [tabular]="true" />
                <app-detail-field label="SSO designation / department" [value]="joined([user.designation, user.department], ' / ')" />
              </div>
            } @else {
              <div class="mb-3 flex flex-wrap items-center gap-2">
                <app-status-badge variant="info">New user</app-status-badge>
                <span class="text-xs text-slate-500">
                  <span class="tabular-nums">{{ user.ssoId }}</span> has never signed in to ISMS.
                  @if (user.departmentUserId) {
                    Already added{{ user.departmentUserRole ? ' with the role ' + roleName(user.departmentUserRole.name) : '' }}: they become active when they first sign in.
                  } @else {
                    Choose a role and add them: they become active with this role when they first sign in. You can map their schemes now.
                  }
                </span>
              </div>

              @switch (ssoView(user)) {
                @case ('details') {
                  <p class="mb-2 text-xs font-semibold text-slate-700">Details from Rajasthan SSO (view only)</p>
                  @if (user.ssoProfile; as p) {
                    <div class="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
                      <app-detail-field label="Name" [value]="p.name || '-'" />
                      <app-detail-field label="SSO ID" [value]="p.ssoId || user.ssoId" [tabular]="true" />
                      <app-detail-field label="User type" [value]="p.userType || '-'" />
                      <app-detail-field label="Designation" [value]="p.designation || '-'" />
                      <app-detail-field label="Department" [value]="p.department || '-'" />
                      <app-detail-field label="Employee number" [value]="p.employeeNumber || '-'" [tabular]="true" />
                      <app-detail-field label="Official email" [value]="p.officialEmail || '-'" />
                      <app-detail-field label="Personal email" [value]="p.personalEmail || '-'" />
                      <app-detail-field label="Mobile" [value]="p.mobile || '-'" [tabular]="true" />
                      <app-detail-field label="Gender" [value]="p.gender || '-'" />
                      <app-detail-field label="City / State" [value]="joined([p.city, p.state], ' / ')" />
                    </div>
                  }
                }
                @case ('not-found') {
                  <div class="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900" role="status">
                    <app-icon name="clock" size="sm" class="mt-0.5" />
                    <div>
                      <p class="font-semibold">Rajasthan SSO did not find this SSO ID.</p>
                      <p>{{ user.ssoMessage }}</p>
                      <p class="mt-1 text-xs">You can still add it with a role. Check the spelling: the role is given only when someone signs in with exactly this SSO ID (capital or small letters do not matter).</p>
                    </div>
                  </div>
                }
                @case ('warning') {
                  <div class="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900" role="status">
                    <app-icon name="clock" size="sm" class="mt-0.5" />
                    <div>
                      <p class="font-semibold">Details could not be fetched from Rajasthan SSO.</p>
                      <p>{{ user.ssoMessage }}</p>
                      <p class="mt-1 text-xs">You can still add the SSO ID with a role: their details appear and the role is given when they first sign in.</p>
                    </div>
                  </div>
                }
              }
            }
            <div class="mt-4 flex flex-wrap items-end justify-end gap-2">
              @switch (action(user)) {
                @case ('open') {
                  <app-status-badge [variant]="badge(user.departmentUserStatus ?? 'Inactive')">
                    Department user · {{ statusLabel(user.departmentUserStatus ?? 'Inactive') }}
                  </app-status-badge>
                  <button appButton size="sm" variant="outline" type="button" (click)="closeAdd(); openUser(user.departmentUserId!)">
                    <app-icon name="arrow-right" size="sm" />
                    <span>Open Scheme & District Map</span>
                  </button>
                }
                @case ('none') {}
                @default {
                  @if (canAdd()) {
                    <div class="w-full sm:w-72">
                      <label class="mb-1 block text-xs font-medium text-slate-700" for="dept-role">
                        {{ user.exists ? 'Give role now (optional)' : 'Role on first sign-in*' }}
                      </label>
                      <app-dropdown
                        inputId="dept-role"
                        [searchable]="true"
                        [clearable]="user.exists"
                        placeholder="Select role"
                        [options]="roleOptions(user)"
                        [value]="roleId()"
                        (valueChange)="roleId.set($event); addError.set('')"
                        [invalid]="!!addError()"
                      />
                    </div>
                    <button appButton size="sm" type="button" [loading]="busy()" (click)="addFound(user)">
                      <app-icon name="plus" size="sm" />
                      <span>{{ user.exists ? 'Add as department user' : 'Add (active on first sign-in)' }}</span>
                    </button>
                  }
                }
              }
            </div>
            @if (addError()) {
              <p class="mt-1 text-right text-xs font-medium text-rose-700" role="alert">{{ addError() }}</p>
            }
          </div>
        }
      </app-modal>
    }

    <!-- list cells -->
    <ng-template #userTpl let-row>
      <div class="min-w-[190px] space-y-0.5">
        <p class="m-0 font-semibold text-[#25212A]">{{ row.name || '-' }}</p>
        <span class="inline-flex items-center rounded border border-[#EADCE2] bg-[#FCF8FA] px-1.5 py-0.5 text-[11px] font-medium text-[#7C0E44] tabular-nums">
          {{ row.ssoId }}
        </span>
      </div>
    </ng-template>
    <ng-template #chargeTpl let-row>
      <div class="min-w-[180px] text-xs space-y-0.5">
        <p class="m-0 font-medium text-[#25212A]">{{ row.activeOicCount }} active of {{ row.oicCount }} map{{ row.oicCount === 1 ? '' : 's' }}</p>
        @if (row.schemes.length || row.districts.length) {
          <p class="m-0 text-[#625663]">{{ names(row.schemes.concat(row.districts)) }}</p>
        }
      </div>
    </ng-template>
    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row.status)">{{ statusLabel(row.status) }}</app-status-badge>
    </ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center whitespace-nowrap">
        <button appButton variant="outline" size="xs" type="button" (click)="$event.stopPropagation(); openUser(row.id)">
          <app-icon name="edit" size="xs" />
          <span>Scheme & District Map</span>
        </button>
      </div>
    </ng-template>

    <!-- OIC cells -->
    <ng-template #oicSchemeTpl let-o>{{ o.scheme?.name || 'All schemes' }}</ng-template>
    <ng-template #oicLocationTpl let-o>{{ location(o) }}</ng-template>
    <ng-template #oicStatusTpl let-o>
      <app-switch
        [checked]="o.isActive"
        [label]="o.isActive ? 'Active' : 'Inactive'"
        [disabled]="!canEdit() || busy()"
        (toggled)="setOicStatus(o, $event)"
      />
    </ng-template>
    <ng-template #oicActionTpl let-o>
      @if (canEdit()) {
        <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit" aria-label="Edit scheme & district map" (click)="openOic(selected()!, o)">
          <app-icon name="edit" size="sm" />
        </button>
      }
    </ng-template>

    <!-- OIC form -->
    @if (oicOpen()) {
      <app-modal
        [title]="editingOic() ? 'Edit Scheme & District Map' : 'Add Scheme & District Map'"
        [subtitle]="(selected()?.name || selected()?.ssoId || '') + ' · ' + (selected()?.ssoId || '')"
        size="lg"
        [showClose]="false"
        (close)="closeOic()"
      >
        @if (optionsLoading()) {
          <p class="text-sm text-slate-500">Loading options...</p>
        } @else {
          <div class="grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2">

            <p class="sm:col-span-2 font-semibold text-slate-800">In charge of</p>
            <div>
              <label class="mb-1 block font-medium text-slate-700" for="oic-scheme">Scheme</label>
              <app-dropdown inputId="oic-scheme" [searchable]="true" [clearable]="true" placeholder="All schemes"
                [options]="schemeOptions()" [value]="form().schemeId" (valueChange)="patch('schemeId', $event)" [invalid]="!!err('schemeId')" />
              @if (err('schemeId')) { <p class="mt-1 text-xs font-medium text-rose-700">{{ err('schemeId') }}</p> }
            </div>
            <div>
              <label class="mb-1 block font-medium text-slate-700" for="oic-state">State</label>
              <app-dropdown inputId="oic-state" [searchable]="true" [clearable]="true" placeholder="Select state"
                [options]="stateOptions()" [value]="form().stateId" (valueChange)="pickState($event)" [invalid]="!!err('stateId')" />
              @if (err('stateId')) { <p class="mt-1 text-xs font-medium text-rose-700">{{ err('stateId') }}</p> }
            </div>
            <div>
              <label class="mb-1 block font-medium text-slate-700" for="oic-district">District</label>
              <app-dropdown inputId="oic-district" [searchable]="true" [clearable]="true" placeholder="Whole state"
                [options]="districtOptions()" [value]="form().districtId" (valueChange)="pickDistrict($event)" [invalid]="!!err('districtId')" />
              @if (err('districtId')) { <p class="mt-1 text-xs font-medium text-rose-700">{{ err('districtId') }}</p> }
            </div>
            <div>
              <label class="mb-1 block font-medium text-slate-700" for="oic-block">Block</label>
              <app-dropdown inputId="oic-block" [searchable]="true" [clearable]="true"
                [placeholder]="form().districtId ? 'Whole district' : 'Select a district first'" [disabled]="!form().districtId"
                [options]="blockOptions()" [value]="form().blockId" (valueChange)="patch('blockId', $event)" [invalid]="!!err('blockId')" />
              @if (err('blockId')) { <p class="mt-1 text-xs font-medium text-rose-700">{{ err('blockId') }}</p> }
            </div>
            <div class="sm:col-span-2">
              <span class="mb-1 block font-medium text-slate-700">Status</span>
              <div class="flex items-center gap-2">
                <app-switch [checked]="form().isActive" label="Status" (toggled)="patch('isActive', $event)" />
                <span class="text-slate-700">{{ form().isActive ? 'Active' : 'Inactive' }}</span>
              </div>
            </div>
          </div>
        }
        <ng-container modalFooter>
          <button appButton variant="outline" type="button" [disabled]="busy()" (click)="closeOic()">Cancel</button>
          <button appButton type="button" [loading]="busy()" [disabled]="optionsLoading()" (click)="saveOic()">
            {{ editingOic() ? 'Save changes' : 'Add map' }}
          </button>
        </ng-container>
      </app-modal>
    }
  `
})
export class DepartmentUsersPageComponent {
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly canAdd = computed(() => this.tableAccess.can(TABLE, 'POST'));
  readonly canEdit = computed(() => this.tableAccess.can(TABLE, 'PUT'));
  /** Why the Map buttons are off. */
  protected readonly noMapRight =
    'Your role cannot add maps: it needs the Add right on Department User Management (Role And Table Permissions).';
  readonly busy = signal(false);

  // ---------------------------------------------------------------- section 1: lookup

  readonly ssoQuery = signal('');
  readonly lookupBusy = signal(false);
  readonly lookupError = signal('');
  readonly found = signal<UserLookup | null>(null);

  /** GET lookup?ssoId: the person (exists = false when they have not signed in yet), and their department record. */
  lookup(): void {
    const sso = this.ssoQuery().trim();
    if (!SSO_ID_PATTERN.test(sso)) {
      this.lookupError.set('Enter a valid SSO ID (letters, digits, dot, underscore or hyphen).');
      return;
    }
    this.lookupBusy.set(true);
    this.found.set(null);
    this.roleId.set('');
    this.addError.set('');
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.LOOKUP, { params: { ssoId: sso }, flags: { skipErrorToast: true, skipCache: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.lookupBusy.set(false);
          this.found.set(toUserLookup(res));
        },
        error: (err: unknown) => {
          this.lookupBusy.set(false);
          this.lookupError.set(err instanceof ApiError ? err.message : 'The SSO ID could not be checked. Please try again.');
        }
      });
  }

  /**
   * POST { ssoId, roleId }: in ISMS already -> active now (the role, if chosen, given now); not yet -> pending with the
   * role (required), active on the first sign-in. The new record opens in section 2 (map schemes) and tops the list.
   */
  addFound(user: UserLookup): void {
    if (this.busy()) return;
    const request = toCreateRequest(user, this.roleId());
    if ('error' in request) {
      this.addError.set(request.error);
      return;
    }
    this.busy.set(true);
    this.addError.set('');
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.ADD, { body: request, flags: { skipErrorToast: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          const detail = toDepartmentUserDetail(res);
          this.found.set({
            ...user, roles: detail.roles, departmentUserId: detail.id, departmentUserActive: detail.isActive,
            departmentUserStatus: detail.status, departmentUserRole: detail.role
          });
          this.addOpen.set(false);
          this.showDetail(detail);
          this.openUser(detail.id);
          this.rows.update(list => [detailToRow(detail, 1), ...list.filter(r => r.id !== detail.id)].map((r, i) => ({ ...r, sNo: i + 1 })));
          this.totalCount.update(n => n + 1);
          this.notifications.success(
            detail.status === 'Pending'
              ? `${detail.ssoId} added. They become active with the role on their first sign-in. You can map their schemes now.`
              : `${detail.name || detail.ssoId} added. Now add their scheme & district map.`
          );
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.addError.set(err instanceof ApiError ? err.message : 'The department user could not be added. Please try again.');
        }
      });
  }

  readonly addOpen = signal(false);

  /** Opens the Add dialog empty. */
  openAdd(): void {
    this.ssoQuery.set('');
    this.found.set(null);
    this.lookupError.set('');
    this.roleId.set('');
    this.addError.set('');
    this.addOpen.set(true);
  }

  closeAdd(): void {
    if (!this.busy()) this.addOpen.set(false);
  }

  /** The role chosen for the Add (id as text). */
  readonly roleId = signal('');
  readonly addError = signal('');

  protected roleOptions(user: UserLookup): DropdownItem[] {
    return user.assignableRoles.map(r => ({ value: String(r.id), label: humanizeRoleName(r.name) }));
  }

  protected action(user: UserLookup) {
    return lookupAction(user);
  }

  protected ssoView(user: UserLookup) {
    return ssoView(user);
  }

  protected badge(status: DepartmentUserStatus) {
    return statusVariant(status);
  }

  protected statusLabel(status: DepartmentUserStatus): string {
    return status === 'Pending' ? 'Pending first sign-in' : status;
  }

  protected roleName(name: string): string {
    return humanizeRoleName(name);
  }

  protected rolesText(roles: string[]): string {
    return roles.length ? roles.map(humanizeRoleName).join(', ') : 'No role yet';
  }

  // ---------------------------------------------------------------- section 1: list

  readonly serverFilters = signal<MasterFilterConfig[]>([]);
  readonly filterValues = signal<Record<string, string>>({});
  readonly rows = signal<DepartmentUserRow[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  protected readonly pageSize = LIST_PAGE_SIZE;
  readonly loading = signal(true);
  private loadSeq = 0;
  private readonly filterChanges$ = new Subject<Record<string, string>>();
  readonly hasActiveFilter = computed(() => Object.keys(this.queryFilters(this.filterValues())).length > 0 || this.dateActive());
  /** Created / Updated date range, sent as createdFrom / createdTo / updatedFrom / updatedTo. */
  readonly dateRange = signal<DateRange>(EMPTY_DATE_RANGE);
  readonly dateActive = computed(() => isDateRangeActive(this.dateRange()));
  /** Keys of the optional columns (Created At / By, Updated At / By) the user ticked in "Columns". */
  readonly shownColumns = signal<string[]>([]);
  /**
   * The audit values the list has shown so far; kept when a filter leaves no rows, so the date filter, its Clear
   * button and the ticked columns stay on screen.
   */
  readonly seenAuditFields = signal<ReadonlySet<AuditField>>(new Set());
  /** Created By / Updated By: only for a role that may read the Audit Log (the backend sends them only then). */
  readonly canSeeAuditActors = computed(() => this.tableAccess.loaded() && this.tableAccess.can(AUDIT_LOG_TABLE, 'GET'));
  readonly availableColumns = computed(() =>
    auditAwareColumns(withAuditColumns(this.columns()), this.seenAuditFields(), this.canSeeAuditActors())
  );
  readonly displayColumns = computed(() => visibleColumns(this.availableColumns(), this.shownColumns()));

  readonly columns = computed<TableColumn<DepartmentUserRow>[]>(() => [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'user', label: 'User / SSO ID', type: 'custom' },
    {
      key: 'roles',
      label: 'Roles',
      format: (_v, row) =>
        row.roles.length ? row.roles.map(humanizeRoleName).join(', ') : row.role ? `${humanizeRoleName(row.role.name)} (on first sign-in)` : '-'
    },
    { key: 'charge', label: 'Scheme & District Map', type: 'custom' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[140px]' }
  ]);

  readonly oicColumns = computed<TableColumn<OicDetail>[]>(() => [
    { key: 'scheme', label: 'Scheme', type: 'custom' },
    { key: 'location', label: 'State / District / Block', type: 'custom' },
    { key: 'oicStatus', label: 'Status', type: 'custom', align: 'center' },
    ...(this.canEdit() ? [{ key: 'oicAction', label: 'Action', type: 'custom' as const, align: 'center' as const }] : [])
  ]);

  constructor() {
    this.loadPage(1);
    // ?user=id: one user's Scheme & District Map on its own page; without it, the list.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('user'));
      if (Number.isInteger(id) && id > 0) {
        this.viewingId.set(id);
        // Already shown (just added): no second read.
        if (this.selected()?.id !== id) this.select(id);
      } else {
        this.viewingId.set(null);
        this.selected.set(null);
      }
    });
    this.filterChanges$
      .pipe(debounceTime(400), map(v => JSON.stringify(this.queryFilters(v))), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadPage(1));
  }

  setFilters(values: Record<string, string>): void {
    this.filterValues.set(values);
    this.filterChanges$.next(values);
  }

  setDateRange(range: DateRange): void {
    this.dateRange.set(range);
    this.loadPage(1);
  }

  /** Reset: the backend filters and the date range. */
  resetAll(): void {
    this.dateRange.set(EMPTY_DATE_RANGE);
    this.setFilters({});
  }

  /** GET list (page, filters); the first call also asks for the filter definitions. */
  loadPage(page: number): void {
    const seq = ++this.loadSeq;
    const askFilters = this.serverFilters().length === 0;
    this.loading.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.LIST, {
        params: {
          page,
          pageSize: LIST_PAGE_SIZE,
          ...this.queryFilters(this.filterValues()),
          ...dateRangeQuery(this.dateRange()),
          ...(askFilters ? { filter: true } : {})
        },
        flags: { skipCache: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (seq !== this.loadSeq) return;
          if (askFilters) this.serverFilters.set((toModuleFilters(res) ?? []).map(f => (f.type === 'select' ? { ...f, searchable: true } : f)));
          const info = pageInfo(res, page, LIST_PAGE_SIZE);
          const offset = (info.page - 1) * info.pageSize;
          const rows = pagedItems(res).items.map((raw, i) => toDepartmentUserRow(raw, offset + i));
          this.rows.set(rows);
          const seen = this.seenAuditFields();
          const found = auditFieldsIn(rows).filter(k => !seen.has(k));
          if (found.length) this.seenAuditFields.set(new Set([...seen, ...found]));
          this.page.set(info.page);
          this.totalCount.set(info.totalCount);
          this.loading.set(false);
        },
        error: () => {
          if (seq === this.loadSeq) this.loading.set(false);
        }
      });
  }

  private queryFilters(values: Record<string, string>): Record<string, string> {
    const known = new Set(this.serverFilters().map(f => f.key));
    return Object.fromEntries(Object.entries(values).filter(([k, v]) => known.has(k) && v !== '' && v != null));
  }

  /** The non-empty parts joined, or the fallback when there are none. */
  protected joined(parts: string[], separator: string, fallback = '-'): string {
    return parts.filter(p => !!p).join(separator) || fallback;
  }

  protected names(items: { name: string }[]): string {
    return items.map(i => i.name).join(', ');
  }

  // ---------------------------------------------------------------- section 2: the selected user

  readonly selected = signal<DepartmentUserDetail | null>(null);
  readonly detailLoading = signal(false);

  /** The user whose Scheme & District Map page is open (from ?user=), or null on the list. */
  readonly viewingId = signal<number | null>(null);

  /** Opens a user's Scheme & District Map page (the list stays loaded for Back). */
  openUser(id: number): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { user: id } });
  }

  closeUser(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  /** GET {id}: the user with every OIC mapping. */
  select(id: number): void {
    this.detailLoading.set(true);
    if (this.selected()?.id !== id) this.selected.set({ ...(this.selected() ?? emptyDetail()), id, oicDetails: [] });
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.GET, { id, flags: { skipCache: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.detailLoading.set(false);
          this.showDetail(toDepartmentUserDetail(res));
        },
        error: () => {
          // Not found / no access (the error toast says why): back to the list.
          this.detailLoading.set(false);
          this.selected.set(null);
          this.closeUser();
        }
      });
  }

  private showDetail(detail: DepartmentUserDetail): void {
    this.selected.set(detail);
    this.syncRow(detail);
  }

  /** The list row of this user, refreshed from the saved detail (no refetch). */
  private syncRow(detail: DepartmentUserDetail): void {
    this.rows.update(list => list.map(r => (r.id === detail.id ? { ...detailToRow(detail, r.sNo), createdAt: r.createdAt, updatedAt: r.updatedAt } : r)));
  }

  setUserStatus(d: DepartmentUserDetail, isActive: boolean): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.SET_STATUS, { id: d.id, body: { isActive } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.showDetail(toDepartmentUserDetail(res));
          this.notifications.success(`${d.name || d.ssoId} is now ${isActive ? 'active' : 'inactive'}.`);
        },
        error: () => this.busy.set(false)
      });
  }

  // ---------------------------------------------------------------- section 2: OIC form

  readonly oicOpen = signal(false);
  readonly editingOic = signal<OicDetail | null>(null);
  readonly form = signal<OicFormValues>(emptyOicForm());
  readonly errors = signal<OicFormErrors>({});
  readonly submitted = signal(false);
  readonly options = signal<OicFormOptions | null>(null);
  readonly optionsLoading = signal(false);

  private toItems = (items: { id: number; name: string }[]): DropdownItem[] => items.map(i => ({ value: String(i.id), label: i.name }));
  readonly schemeOptions = computed(() => this.toItems(this.options()?.schemes ?? []));
  readonly stateOptions = computed(() => this.toItems(this.options()?.states ?? []));
  readonly districtOptions = computed(() => {
    const o = this.options();
    return o ? this.toItems(districtsOf(o, this.form().stateId)) : [];
  });
  readonly blockOptions = computed(() => {
    const o = this.options();
    return o ? this.toItems(blocksOf(o, this.form().districtId)) : [];
  });

  openOic(user: DepartmentUserDetail, oic?: OicDetail): void {
    this.editingOic.set(oic ?? null);
    this.form.set(oic ? oicFormFrom(oic) : emptyOicForm());
    this.errors.set({});
    this.submitted.set(false);
    this.oicOpen.set(true);
    this.loadOptions();
  }

  closeOic(): void {
    if (!this.busy()) this.oicOpen.set(false);
  }

  /** GET oic/form once per visit: every dropdown of the form. */
  private loadOptions(): void {
    if (this.options() || this.optionsLoading()) return;
    this.optionsLoading.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.OIC_FORM, { flags: { skipCache: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.options.set(toOicFormOptions(res));
          this.optionsLoading.set(false);
        },
        error: () => {
          this.optionsLoading.set(false);
          this.oicOpen.set(false);
        }
      });
  }

  patch<K extends keyof OicFormValues>(key: K, value: OicFormValues[K]): void {
    this.form.update(f => ({ ...f, [key]: value }));
    if (this.submitted()) this.errors.set(oicFormErrors(this.form()));
  }

  /** A new state clears a district (and block) of another state. */
  pickState(stateId: string): void {
    const o = this.options();
    const district = o?.districts.find(d => String(d.id) === this.form().districtId);
    const keep = !!district && (!stateId || String(district.stateId) === stateId);
    this.form.update(f => ({ ...f, stateId, districtId: keep ? f.districtId : '', blockId: keep ? f.blockId : '' }));
  }

  /** A district fills in its state and clears a block of another district. */
  pickDistrict(districtId: string): void {
    const district = this.options()?.districts.find(d => String(d.id) === districtId);
    this.form.update(f => ({
      ...f,
      districtId,
      stateId: district?.stateId ? String(district.stateId) : f.stateId,
      blockId: districtId === f.districtId ? f.blockId : ''
    }));
  }

  protected err(key: keyof OicFormValues): string {
    return this.errors()[key] ?? '';
  }

  /** POST {id}/oic or PUT {id}/oic/{oicId}; the answer is the saved mapping, put in the table without a refetch. */
  saveOic(): void {
    const user = this.selected();
    if (!user || this.busy()) return;
    this.submitted.set(true);
    const errors = oicFormErrors(this.form());
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) return;
    const editing = this.editingOic();
    const endpoint = editing ? API_ENDPOINTS.DEPARTMENT_USERS.UPDATE_OIC : API_ENDPOINTS.DEPARTMENT_USERS.ADD_OIC;
    this.busy.set(true);
    this.http
      .call<unknown>(endpoint, { id: editing ? `${user.id}/${editing.id}` : user.id, body: toOicRequest(this.form()), flags: { skipErrorToast: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.oicOpen.set(false);
          this.applyOic(toOicDetail(res));
          this.notifications.success(editing ? 'Scheme & district map saved.' : 'Scheme & district map added.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.showServerErrors(err);
        }
      });
  }

  setOicStatus(o: OicDetail, isActive: boolean): void {
    const user = this.selected();
    if (!user || this.busy()) return;
    this.busy.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.DEPARTMENT_USERS.SET_OIC_STATUS, { id: `${user.id}/${o.id}`, body: { isActive } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.busy.set(false);
          this.applyOic(toOicDetail(res));
        },
        error: () => this.busy.set(false)
      });
  }

  private applyOic(saved: OicDetail): void {
    const user = this.selected();
    if (!user) return;
    const detail = { ...user, oicDetails: upsertOic(user.oicDetails, saved) };
    this.showDetail(detail);
  }

  /** Field messages under their fields; anything else as a notification. */
  private showServerErrors(err: unknown): void {
    if (!(err instanceof ApiError)) {
      this.notifications.error('The scheme & district map could not be saved. Please try again.');
      return;
    }
    const known = new Set<string>(Object.keys(emptyOicForm()));
    const byField: OicFormErrors = {};
    for (const e of err.fieldErrors) {
      const key = e.field.charAt(0).toLowerCase() + e.field.slice(1);
      if (known.has(key)) byField[key as keyof OicFormValues] ??= e.message;
    }
    if (Object.keys(byField).length > 0) this.errors.set(byField);
    else this.notifications.error(err.message);
  }

  protected location(o: OicDetail): string {
    return locationText(o);
  }
}

function emptyDetail(): DepartmentUserDetail {
  return { id: 0, userId: null, ssoId: '', name: '', email: '', mobile: '', roles: [], isActive: true, status: 'Active', role: null, activatedAt: '', oicDetails: [] };
}
