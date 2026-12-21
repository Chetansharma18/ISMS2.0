import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  SwitchComponent,
  TableColumn,
  TableComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../../orders/order-api';
import { AGGREGATE_LABEL, ReportAdminField, ReportAdminSource, ReportEntity, ReportScopeProvider, SCOPE_LABEL } from '../reports.models';

/** Scopes that filter on a field of the source (the others need no field). */
const BOUND_SCOPES: ReportScopeProvider[] = ['OwnRecords', 'OwnDistricts', 'OwnBlocks', 'OwnSchemes', 'OwnDepartment', 'EoiCommittee', 'FieldOfficer'];
const AGGREGATES = ['Count', 'CountDistinct', 'Sum', 'Avg', 'Min', 'Max'];

interface ScopeRow {
  roleId: string;
  provider: ReportScopeProvider;
}

/**
 * One data source of the Data Source Master (`/reports/data-sources/:code`): names, on / off, related tables, which
 * rows each role sees (scope) and on which field, and its fields: labels, what reports may do with each, sensitive
 * (masked without ReportSensitiveData) and shown. Saved with If-Match.
 */
@Component({
  selector: 'app-report-source-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ButtonComponent,
    DropdownComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    SwitchComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="source() ? source()!.nameEn : 'Data Source'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Reports', url: '/reports' }, { label: 'Data Sources', url: '/reports/data-sources' }, { label: source()?.code || '' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to Data Sources"
      >
        @if (source()) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="refresh()">Read Table Again</button>
          <button appButton size="sm" type="button" [loading]="busy()" [disabled]="busy()" (click)="save()">Save</button>
        }
      </app-page-header>

      @if (loading() && !source()) {
        <app-skeleton shape="detail" [sections]="3" label="Loading the data source" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (source(); as s) {
        <div class="space-y-5">
          <app-section-card title="Data Source">
            <div class="grid grid-cols-12 gap-x-5 gap-y-4">
              <div class="col-span-12 md:col-span-4">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="sd-name">Name*</label>
                <input appInput id="sd-name" size="sm" class="w-full" maxlength="150" [(ngModel)]="form.nameEn" />
              </div>
              <div class="col-span-12 md:col-span-4">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="sd-name-hi">Name (Hindi)</label>
                <input appInput id="sd-name-hi" size="sm" class="w-full" maxlength="150" [(ngModel)]="form.nameHi" />
              </div>
              <div class="col-span-12 md:col-span-4">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="sd-module">Module</label>
                <input appInput id="sd-module" size="sm" class="w-full" maxlength="60" [(ngModel)]="form.module" />
              </div>
              <div class="col-span-12 md:col-span-8 text-xs text-slate-600 space-y-1">
                <p><strong>Code:</strong> {{ s.code }} · <strong>Table:</strong> {{ s.kind === 'DynamicForm' ? 'Form Manager form ' + s.dynamicFormId : s.rootEntity }}</p>
                <p><strong>Permission row:</strong> {{ s.permissionName }} (GET: use reports on it; GET + POST: build them)</p>
              </div>
              <div class="col-span-12 md:col-span-4 flex items-center gap-3">
                <app-switch color="navy" [checked]="form.isActive" label="Data source on" (toggled)="form.isActive = $event" />
                <span class="text-[13px] text-slate-700">{{ form.isActive ? 'On: reports can use it' : 'Off: its reports do not run' }}</span>
              </div>
              @if (s.kind === 'Entity') {
                <div class="col-span-12">
                  <label class="block mb-1 text-xs font-semibold text-slate-700" for="sd-joins">Related tables offered</label>
                  <app-dropdown multiple inputId="sd-joins" size="sm" [options]="joinOptions()" [(values)]="form.joins" [searchable]="true" placeholder="None" />
                  <p class="mt-1 text-[11px] text-slate-500">Adding one finds its fields and adds them hidden.</p>
                </div>
              }
            </div>
          </app-section-card>

          <app-section-card title="Rows Each Role Sees">
            <div class="space-y-2">
              @for (row of scopes; track $index; let i = $index) {
                <div class="grid grid-cols-12 gap-3 items-end">
                  <div class="col-span-12 md:col-span-5">
                    <app-dropdown size="sm" [options]="roleOptions()" [(value)]="row.roleId" [searchable]="true" placeholder="Role" />
                  </div>
                  <div class="col-span-10 md:col-span-6">
                    <app-dropdown size="sm" [options]="scopeOptions" [value]="row.provider" (valueChange)="row.provider = $any($event)" />
                  </div>
                  <div class="col-span-2 md:col-span-1 flex justify-end">
                    <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove role" (click)="scopes.splice(i, 1)">
                      <app-icon name="trash" size="sm" />
                    </button>
                  </div>
                </div>
              }
            </div>
            <button appButton variant="outline" size="sm" type="button" class="mt-3" (click)="scopes.push({ roleId: '', provider: 'All' })">
              <app-icon name="plus" size="sm" /><span>Add Role</span>
            </button>
            <p class="mt-2 text-[11px] text-slate-500">A role not listed sees no rows. Scopes other than "All rows" filter on the field set below.</p>

            <div class="mt-4 grid grid-cols-12 gap-x-5 gap-y-3 border-t border-slate-200 pt-4">
              @for (p of boundScopes; track p) {
                <div class="col-span-12 md:col-span-6">
                  <label class="block mb-1 text-xs font-semibold text-slate-700" [attr.for]="'sd-b-' + p">{{ scopeLabel(p) }}: field</label>
                  <app-dropdown size="sm" [inputId]="'sd-b-' + p" [options]="fieldOptions()" [value]="bindings[p] ?? ''" [clearable]="true" [searchable]="true"
                    placeholder="Not used" (valueChange)="bindings[p] = $event" />
                </div>
              }
            </div>
          </app-section-card>

          <app-section-card title="Fields">
            <p class="mb-3 text-xs text-slate-600">Only shown fields appear in the designer. Sensitive fields are masked for users without the ReportSensitiveData permission.</p>
            <app-table [columns]="fieldColumns" [data]="fields" itemUnit="fields" [pagination]="true" [pageSize]="25"
              [customTemplates]="{ labelEn: labelTpl, isVisible: shownTpl, flags: flagsTpl, aggregates: aggTpl, order: orderTpl }" />
          </app-section-card>
        </div>
      }
    </app-page-shell>

    <ng-template #labelTpl let-row>
      <input appInput size="sm" class="w-full mb-1" maxlength="150" [attr.aria-label]="'Label of ' + row.key" [(ngModel)]="row.labelEn" />
      <input appInput size="sm" class="w-full" maxlength="150" placeholder="Hindi" [attr.aria-label]="'Hindi label of ' + row.key" [(ngModel)]="row.labelHi" />
      <span class="block mt-1 text-[11px] text-slate-500 tabular-nums">{{ row.table }} · {{ row.path }} · {{ row.type }}</span>
      @if (row.missing) { <app-status-badge variant="danger">Missing from the table</app-status-badge> }
      @if (row.mayBePersonal && !row.isSensitive) { <span class="block text-[11px] text-amber-700">May be personal data</span> }
    </ng-template>
    <ng-template #shownTpl let-row>
      <app-switch color="navy" [checked]="row.isVisible" [disabled]="row.missing" [label]="'Show ' + row.key" (toggled)="row.isVisible = $event" />
    </ng-template>
    <ng-template #flagsTpl let-row>
      <div class="space-y-1 text-[12px]">
        <div class="flex items-center gap-2"><app-switch color="navy" [checked]="row.canFilter" label="Filter" (toggled)="row.canFilter = $event" /><span>Filter</span></div>
        <div class="flex items-center gap-2"><app-switch color="navy" [checked]="row.canGroup" label="Group" (toggled)="row.canGroup = $event" /><span>Group</span></div>
        <div class="flex items-center gap-2"><app-switch color="navy" [checked]="row.canSort" label="Sort" (toggled)="row.canSort = $event" /><span>Sort</span></div>
        <div class="flex items-center gap-2"><app-switch color="navy" [checked]="row.isSensitive" label="Sensitive" (toggled)="row.isSensitive = $event" /><span>Sensitive</span></div>
      </div>
    </ng-template>
    <ng-template #aggTpl let-row>
      <app-dropdown multiple size="sm" [options]="aggregateOptions" [values]="aggregatesOf(row)" (valuesChange)="row.aggregates = $event.join(', ') || 'Count'" />
    </ng-template>
    <ng-template #orderTpl let-row>
      <input appInput size="sm" type="number" class="w-20 tabular-nums" [attr.aria-label]="'Order of ' + row.key" [(ngModel)]="row.order" />
    </ng-template>
  `
})
export class ReportSourceDetailComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.REPORTS_ADMIN;

  readonly source = signal<ReportAdminSource | null>(null);
  readonly entities = signal<ReportEntity[]>([]);
  readonly roles = signal<{ id: number; name: string }[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);

  form = { nameEn: '', nameHi: '', module: '', isActive: true, joins: [] as string[] };
  scopes: ScopeRow[] = [];
  bindings: Record<string, string | undefined> = {};
  fields: ReportAdminField[] = [];

  readonly boundScopes = BOUND_SCOPES;
  readonly scopeOptions: DropdownItem[] = (Object.keys(SCOPE_LABEL) as ReportScopeProvider[]).map(p => ({ value: p, label: SCOPE_LABEL[p] }));
  readonly aggregateOptions: DropdownItem[] = AGGREGATES.map(a => ({ value: a, label: AGGREGATE_LABEL[a] ?? a }));
  readonly roleOptions = computed<DropdownItem[]>(() => this.roles().map(r => ({ value: String(r.id), label: r.name })));
  readonly joinOptions = computed<DropdownItem[]>(() => {
    const s = this.source();
    const nav = this.entities().find(e => e.name === s?.rootEntity)?.navigations ?? [];
    return [...new Set([...nav, ...(s?.joins ?? [])])].map(n => ({ value: n, label: n }));
  });

  readonly fieldColumns: TableColumn<ReportAdminField>[] = [
    { key: 'key', label: 'Key', cellClass: 'tabular-nums text-[12px] whitespace-nowrap' },
    { key: 'labelEn', label: 'Label', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'isVisible', label: 'Shown', type: 'custom', align: 'center' },
    { key: 'flags', label: 'Reports may', type: 'custom' },
    { key: 'aggregates', label: 'Totals', type: 'custom', cellClass: 'min-w-[160px]' },
    { key: 'order', label: 'Order', type: 'custom', align: 'center' }
  ];

  constructor() {
    this.load();
    this.api.call<unknown>(this.e.ENTITIES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.entities.set(itemsOf<ReportEntity>(r)),
      error: () => {}
    });
    this.api.call<unknown>(API_ENDPOINTS.USER_ROLES.LIST).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r =>
        this.roles.set(
          itemsOf<Record<string, unknown>>(r)
            .map(x => ({ id: Number(x['id'] ?? x['roleId']), name: String(x['name'] ?? x['roleName'] ?? x['id']) }))
            .filter(x => Number.isFinite(x.id))
        ),
      error: () => {}
    });
  }

  private get code(): string {
    return this.route.snapshot.paramMap.get('code') ?? '';
  }

  back(): void {
    void this.router.navigate(['/reports/data-sources']);
  }

  scopeLabel(p: ReportScopeProvider): string {
    return SCOPE_LABEL[p];
  }

  fieldOptions(): DropdownItem[] {
    return this.fields.filter(f => !f.missing).map(f => ({ value: f.key, label: `${f.labelEn} (${f.key})` }));
  }

  aggregatesOf(f: ReportAdminField): string[] {
    return (f.aggregates ?? '').split(',').map(a => a.trim()).filter(a => AGGREGATES.includes(a));
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .call<unknown>(this.e.SOURCE, { id: this.code })
      .pipe(map(r => unwrap<ReportAdminSource>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: s => this.adopt(s),
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The data source could not be loaded.');
        }
      });
  }

  private adopt(s: ReportAdminSource): void {
    this.source.set(s);
    this.form = { nameEn: s.nameEn, nameHi: s.nameHi ?? '', module: s.module, isActive: s.isActive, joins: [...s.joins] };
    this.scopes = s.scopes.map(x => ({ roleId: String(x.roleId), provider: x.provider }));
    this.bindings = { ...s.scopeBindings };
    this.fields = s.fields.map(f => ({ ...f })).sort((a, b) => a.order - b.order || a.labelEn.localeCompare(b.labelEn));
    this.loading.set(false);
    // Roles the role list did not load still show by name.
    if (!this.roles().length) this.roles.set(s.scopes.map(x => ({ id: x.roleId, name: x.roleName })));
  }

  save(): void {
    const s = this.source();
    if (!s || this.busy()) return;
    if (!this.form.nameEn.trim()) return this.notifications.error('Give the data source a name.');
    const original = new Map(s.fields.map(f => [f.key, f]));
    const changed = this.fields.filter(f => JSON.stringify(f) !== JSON.stringify(original.get(f.key)));
    const body = {
      nameEn: this.form.nameEn.trim(),
      nameHi: this.form.nameHi.trim(),
      module: this.form.module.trim(),
      isActive: this.form.isActive,
      joins: s.kind === 'Entity' ? this.form.joins : undefined,
      scopeBindings: Object.fromEntries(BOUND_SCOPES.map(p => [p, this.bindings[p] ?? ''])),
      scopes: this.scopes.filter(x => x.roleId).map(x => ({ roleId: Number(x.roleId), provider: x.provider })),
      fields: changed.map(f => ({
        key: f.key,
        labelEn: f.labelEn,
        labelHi: f.labelHi ?? '',
        canFilter: f.canFilter,
        canGroup: f.canGroup,
        canSort: f.canSort,
        aggregates: f.aggregates || 'Count',
        isSensitive: f.isSensitive,
        isVisible: f.isVisible,
        order: Number(f.order) || 0
      }))
    };
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.UPDATE_SOURCE, { id: s.code, body, ifMatch: s.concurrencyStamp })
      .pipe(map(r => unwrap<ReportAdminSource>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.busy.set(false);
          this.adopt(saved);
          this.notifications.success('Data source saved.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.notifications.error(err instanceof ApiError ? err.message : 'The data source could not be saved.');
        }
      });
  }

  refresh(): void {
    const s = this.source();
    if (!s || this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.REFRESH_FIELDS, { id: s.code })
      .pipe(map(r => unwrap<ReportAdminSource>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.busy.set(false);
          this.adopt(saved);
          this.notifications.success('Fields read again: new ones are added hidden, removed ones are marked missing.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.notifications.error(err instanceof ApiError ? err.message : 'The table could not be read.');
        }
      });
  }
}
