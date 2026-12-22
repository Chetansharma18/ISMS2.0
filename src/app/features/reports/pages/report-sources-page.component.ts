import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  IconComponent,
  InputDirective,
  ListPageComponent,
  SectionCardComponent,
  StatusBadgeComponent,
  TableColumn
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../../orders/order-api';
import { ReportAdminSource, ReportEntity, ReportLimits } from '../reports.models';

const LIMIT_LABEL: Record<string, string> = {
  pageSize: 'Rows per page',
  maxPageSize: 'Largest page',
  directExportRows: 'Rows a download may have',
  maxRowsCsv: 'Largest CSV',
  maxRowsXlsx: 'Largest Excel',
  maxRowsPdf: 'Largest PDF',
  maxRowsDocx: 'Largest Word',
  maxSubtotalGroups: 'Subtotal groups',
  queryTimeoutSeconds: 'Query time limit (seconds)'
};

/**
 * Data Source Master (`/reports/data-sources`, ReportSourceManage): the module tables reports are built on, a new
 * source on a module table (its fields are found and added hidden), and the report limits.
 */
@Component({
  selector: 'app-report-sources-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    IconComponent,
    InputDirective,
    ListPageComponent,
    SectionCardComponent,
    StatusBadgeComponent
  ],
  template: `
    <app-list-page
      title="Report Data Sources"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Reports', url: '/reports' }, { label: 'Data Sources' }]"
      [(searchQuery)]="search"
      searchPlaceholder="Search code, name, module..."
      [columns]="columns"
      [data]="rows()"
      [loading]="loading()"
      itemUnit="sources"
      [emptyMessage]="loadError() || 'No data source yet.'"
      [customTemplates]="{ nameEn: nameTpl, isActive: activeTpl, fields: fieldsTpl, action: actionTpl }"
    >
      <div headerActions>
        <button appButton size="sm" type="button" (click)="openCreate()"><app-icon name="plus" size="sm" /><span>New Data Source</span></button>
      </div>
      <div afterTable class="mt-5">
        @if (limits(); as l) {
          <app-section-card title="Report Limits">
            <div class="grid grid-cols-12 gap-x-5 gap-y-3">
              @for (k of limitKeys; track k) {
                <div class="col-span-12 sm:col-span-6 lg:col-span-4">
                  <label class="block mb-1 text-xs font-semibold text-slate-700" [attr.for]="'rl-' + k">{{ limitLabel(k) }}</label>
                  <input appInput size="sm" type="number" min="1" class="w-full tabular-nums" [id]="'rl-' + k" [(ngModel)]="limitForm[k]" />
                </div>
              }
            </div>
            <div class="mt-4 flex justify-end">
              <button appButton size="sm" type="button" [loading]="busy()" [disabled]="busy()" (click)="saveLimits()">Save Limits</button>
            </div>
          </app-section-card>
        }
      </div>
    </app-list-page>

    <ng-template #nameTpl let-row>
      <span class="font-medium text-slate-800">{{ row.nameEn }}</span>
      @if (row.nameHi) { <span class="block text-[11px] text-slate-500">{{ row.nameHi }}</span> }
      <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.code }} · {{ row.kind === 'DynamicForm' ? 'Form' : row.rootEntity }}</span>
    </ng-template>
    <ng-template #activeTpl let-row>
      <app-status-badge [variant]="row.isActive ? 'success' : 'neutral'">{{ row.isActive ? 'On' : 'Off' }}</app-status-badge>
    </ng-template>
    <ng-template #fieldsTpl let-row>
      <span class="tabular-nums">{{ visibleCount(row) }} / {{ row.fields.length }}</span>
    </ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open data source" (click)="open(row)">
        <app-icon name="edit" size="sm" />
      </button>
    </ng-template>

    <app-action-modal
      [isOpen]="creating()"
      title="New Data Source"
      description="Its fields are found from the table and added hidden. Choose what reports may use on the next screen."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Create"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="create()"
      (secondaryAction)="creating.set(false)"
      (close)="creating.set(false)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rs-code">Code* (letters and digits, never changed)</label>
          <input appInput id="rs-code" class="w-full tabular-nums" maxlength="40" [(ngModel)]="form.code" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rs-name">Name*</label>
          <input appInput id="rs-name" class="w-full" maxlength="150" [(ngModel)]="form.nameEn" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rs-name-hi">Name (Hindi)</label>
          <input appInput id="rs-name-hi" class="w-full" maxlength="150" [(ngModel)]="form.nameHi" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rs-module">Module*</label>
          <input appInput id="rs-module" class="w-full" maxlength="60" placeholder="e.g. SDC" [(ngModel)]="form.module" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rs-entity">Module table*</label>
          <app-dropdown inputId="rs-entity" size="sm" [options]="entityOptions()" [value]="form.rootEntity" [searchable]="true" placeholder="Choose the table"
            (valueChange)="chooseEntity($event)" />
        </div>
        @if (navigations().length) {
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="rs-joins">Related tables to offer</label>
            <app-dropdown multiple inputId="rs-joins" size="sm" [options]="navigations()" [(values)]="form.joins" [searchable]="true" placeholder="None" />
          </div>
        }
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>
  `
})
export class ReportSourcesPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.REPORTS_ADMIN;

  readonly sources = signal<ReportAdminSource[]>([]);
  readonly entities = signal<ReportEntity[]>([]);
  readonly limits = signal<ReportLimits | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly dialogError = signal('');
  readonly creating = signal(false);
  readonly search = signal('');
  form = { code: '', nameEn: '', nameHi: '', module: '', rootEntity: '', joins: [] as string[] };
  limitForm: Record<string, number> = {};
  readonly limitKeys = Object.keys(LIMIT_LABEL);

  readonly columns: TableColumn<ReportAdminSource>[] = [
    { key: 'nameEn', label: 'Data Source', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'module', label: 'Module' },
    { key: 'permissionName', label: 'Permission', cellClass: 'tabular-nums' },
    { key: 'fields', label: 'Fields shown', type: 'custom', align: 'center' },
    { key: 'isActive', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.sources().filter(s => !q || [s.code, s.nameEn, s.nameHi, s.module].some(v => (v ?? '').toLowerCase().includes(q)));
  });
  readonly entityOptions = computed<DropdownItem[]>(() => this.entities().map(e => ({ value: e.name, label: e.name })));
  readonly navigations = signal<DropdownItem[]>([]);

  constructor() {
    this.load();
    this.api
      .call<unknown>(this.e.SETTINGS)
      .pipe(map(r => unwrap<ReportLimits>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: l => this.setLimits(l), error: () => {} });
  }

  private load(): void {
    this.loading.set(true);
    this.api.call<unknown>(this.e.SOURCES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.sources.set(itemsOf<ReportAdminSource>(r));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(err instanceof ApiError ? err.message : 'The data sources could not be loaded.');
      }
    });
  }

  private setLimits(l: ReportLimits | null): void {
    this.limits.set(l);
    const values = (l ?? {}) as unknown as Record<string, number>;
    this.limitForm = Object.fromEntries(this.limitKeys.map(k => [k, values[k]]));
  }

  limitLabel(k: string): string {
    return LIMIT_LABEL[k] ?? k;
  }

  visibleCount(s: ReportAdminSource): number {
    return s.fields.filter(f => f.isVisible && !f.missing).length;
  }

  open(s: ReportAdminSource): void {
    void this.router.navigate(['/reports/data-sources', s.code]);
  }

  openCreate(): void {
    this.form = { code: '', nameEn: '', nameHi: '', module: '', rootEntity: '', joins: [] };
    this.navigations.set([]);
    this.dialogError.set('');
    this.creating.set(true);
    if (this.entities().length) return;
    this.api.call<unknown>(this.e.ENTITIES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.entities.set(itemsOf<ReportEntity>(r)),
      error: () => {}
    });
  }

  /** The related tables of the chosen module table. */
  chooseEntity(name: string): void {
    this.form.rootEntity = name;
    this.form.joins = [];
    const nav = this.entities().find(e => e.name === name)?.navigations ?? [];
    this.navigations.set(nav.map(n => ({ value: n, label: n })));
  }

  create(): void {
    if (this.busy()) return;
    if (!/^[A-Za-z0-9]+$/.test(this.form.code)) return this.dialogError.set('The code is letters and digits only.');
    if (!this.form.nameEn.trim() || !this.form.module.trim() || !this.form.rootEntity) return this.dialogError.set('Fill the name, module and table.');
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.CREATE_SOURCE, {
        body: {
          code: this.form.code,
          nameEn: this.form.nameEn.trim(),
          nameHi: this.form.nameHi.trim() || null,
          module: this.form.module.trim(),
          rootEntity: this.form.rootEntity,
          joins: this.form.joins
        }
      })
      .pipe(map(r => unwrap<ReportAdminSource>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: s => {
          this.busy.set(false);
          this.creating.set(false);
          this.notifications.success('Data source created. Choose the fields reports may use.');
          void this.router.navigate(['/reports/data-sources', s?.code ?? this.form.code]);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The data source could not be created.');
        }
      });
  }

  saveLimits(): void {
    if (this.busy()) return;
    const values: Record<string, number> = {};
    for (const k of this.limitKeys) {
      const n = Number(this.limitForm[k]);
      if (Number.isFinite(n) && n > 0) values[k.charAt(0).toUpperCase() + k.slice(1)] = Math.round(n);
    }
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.UPDATE_SETTINGS, { body: values })
      .pipe(map(r => unwrap<ReportLimits>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: l => {
          this.busy.set(false);
          this.setLimits(l);
          this.notifications.success('Report limits saved.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.notifications.error(err instanceof ApiError ? err.message : 'The limits could not be saved.');
        }
      });
  }
}
