import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ButtonComponent,
  DetailFieldComponent,
  FilterEngineService,
  IconComponent,
  ListPageComponent,
  MasterFilterConfig,
  SubPageComponent,
  TableColumn
} from '../../shared';
import { humanizeRoleName } from '../../core/auth/sso-session.util';
import { PortalUser, formatUserDate, userMatches } from '../../core/models/portal-user.normalizer';
import { UsersApiService } from './users-api.service';

interface UserRow extends PortalUser {
  sNo: number;
}

interface DetailField {
  label: string;
  value: string;
}

/** Filter value for users who have no role yet. */
const NO_ROLE = '__none__';

/**
 * Users (backend `/api/users`): every user with their SSO profile details and roles, read-only.
 * Roles are given and taken away on the User Roles screen.
 */
@Component({
  selector: 'app-users-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, DetailFieldComponent, IconComponent, ListPageComponent, SubPageComponent],
  template: `
    @if (selected(); as user) {
      <app-sub-page
        [title]="user.name || user.ssoId"
        [subtitle]="user.ssoId"
        [tabularSubtitle]="true"
        backLabel="Back to Users"
        (back)="selected.set(null)"
      >
        <div class="flex flex-wrap gap-1.5">
          @for (role of user.roles; track role.name) {
            <span class="inline-flex items-center rounded-full border border-[#EADCE2] bg-[#FCF0F2] px-2.5 py-0.5 text-xs font-medium text-[#7C0E44] whitespace-nowrap">
              {{ roleLabel(role.name) }}
            </span>
          } @empty {
            <span class="text-xs italic text-[#89818A]">No roles assigned</span>
          }
        </div>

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
        title="Users"
        subtitle="View registered portal users, their SSO profile details, designations, and assigned roles."
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Users' }]"
        searchPlaceholder="Search name, SSO ID, email, mobile or role..."
        [filterState]="filterState"
        [searchFields]="searchFields"
        [(searchField)]="searchField"
        [filters]="filterConfigs()"
        [columns]="columns"
        [data]="rows()"
        itemUnit="users"
        [emptyMessage]="loading() ? 'Loading users...' : 'No users found.'"
        [customTemplates]="{ name: nameTpl, roles: rolesTpl, action: actionTpl }"
      />
    }

    <ng-template #nameTpl let-row>
      <div class="whitespace-nowrap py-0.5 leading-tight">
        <p class="m-0 text-[13px] font-semibold text-[#25212A]">{{ row.name || '—' }}</p>
        @if (row.ssoId) {
          <p class="m-0 mt-0.5 text-[11px] font-medium text-[#625663] tabular-nums">{{ row.ssoId }}</p>
        }
      </div>
    </ng-template>

    <ng-template #rolesTpl let-row>
      <div class="flex min-w-[200px] flex-wrap items-center gap-1.5 py-0.5">
        @for (role of row.roles; track role.name) {
          <span class="inline-flex items-center rounded-full border border-[#EADCE2] bg-[#FCF0F2] px-2.5 py-0.5 text-[11px] font-medium text-[#7C0E44] whitespace-nowrap">
            {{ roleLabel(role.name) }}
          </span>
        } @empty {
          <span class="text-xs italic text-[#89818A]">No roles assigned</span>
        }
      </div>
    </ng-template>

    <ng-template #actionTpl let-row>
      <button appButton variant="outline" size="xs" type="button" (click)="$event.stopPropagation(); open(row)">
        <app-icon name="eye" size="xs" />
        <span>View</span>
      </button>
    </ng-template>
  `
})
export class UsersPageComponent {
  private readonly api = inject(UsersApiService);
  private readonly filterEngine = inject(FilterEngineService);
  private readonly destroyRef = inject(DestroyRef);

  readonly filterState = this.filterEngine.createState({ scopeKey: 'users-page' });
  readonly users = signal<PortalUser[]>([]);
  readonly loading = signal(true);
  readonly selected = signal<PortalUser | null>(null);

  readonly roleNames = computed(() => [...new Set(this.users().flatMap(u => u.roles.map(r => r.name)))].sort());
  readonly filterConfigs = computed<MasterFilterConfig[]>(() => [
    {
      key: 'role',
      label: 'Role',
      placeholder: 'All roles',
      choices: [...this.roleNames().map(r => ({ value: r, label: this.roleLabel(r) })), { value: NO_ROLE, label: 'No role' }]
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
    const filter = this.filterState.filterValues()['role'] || '';
    const q = this.filterState.searchQuery();
    const field = this.searchField();
    const term = q.trim().toLowerCase();
    return this.users()
      .filter(u => (!filter ? true : filter === NO_ROLE ? u.roles.length === 0 : u.roles.some(r => r.name === filter)))
      .filter(u =>
        field && term
          ? String((u as unknown as Record<string, unknown>)[field] ?? '').toLowerCase().includes(term)
          : userMatches(u, q)
      )
      .map((u, i) => ({ ...u, sNo: i + 1 }));
  });

  readonly columns: TableColumn<UserRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
    { key: 'name', label: 'Name / SSO ID', type: 'custom' },
    { key: 'email', label: 'Email', cellClass: 'whitespace-nowrap text-slate-700' },
    { key: 'mobile', label: 'Mobile', cellClass: 'whitespace-nowrap tabular-nums text-slate-700', format: v => (v as string) || '-' },
    { key: 'designation', label: 'Designation', cellClass: 'text-slate-700', format: (_v, row) => [row.designation, row.department].filter(Boolean).join(', ') || '-' },
    { key: 'roles', label: 'Roles', type: 'custom', cellClass: 'min-w-[140px]' },
    { key: 'lastLogin', label: 'Last Login', cellClass: 'whitespace-nowrap text-slate-600', format: v => formatUserDate(v as string | null) },
    { key: 'action', label: 'Action', type: 'custom', align: 'center' }
  ];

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
    this.api
      .loadAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: users => {
          this.users.set(users);
          this.loading.set(false);
        },
        error: () => this.loading.set(false)
      });
  }

  protected roleLabel(name: string): string {
    return humanizeRoleName(name);
  }

  /** Shows the row at once, then the full record from GET /api/users/{id}. */
  open(user: PortalUser): void {
    this.selected.set(user);
    if (!user.id) return;
    this.api.get(user.id).subscribe({
      next: full => {
        if (this.selected()?.id === user.id) this.selected.set(full);
      },
      error: () => { }
    });
  }
}
