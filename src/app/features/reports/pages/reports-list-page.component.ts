import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  FilterTab,
  IconComponent,
  InputDirective,
  ListPageComponent,
  StatusBadgeComponent,
  TableColumn
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderApi, unwrap } from '../../orders/order-api';
import { Paged, REPORT_TYPE_LABEL, ReportDetail, ReportListItem, ReportMeta } from '../reports.models';

type Tab = 'mine' | 'shared' | 'templates' | 'all';

/**
 * Dynamic Report (`/reports`, GET /api/reports?tab=): my reports, reports shared with my role, templates and (with
 * ReportManage) all reports. Every button follows the row's `actions` and `meta.actions` (design, manage, runLog,
 * dataSources) from the backend.
 */
@Component({
  selector: 'app-reports-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ActionModalComponent, ButtonComponent, IconComponent, InputDirective, ListPageComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="Dynamic Reports"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Reports' }]"
      [(searchQuery)]="search"
      searchPlaceholder="Search report name, category, source..."
      [tabs]="tabs()"
      [tab]="tab()"
      (tabChange)="setTab($any($event))"
      [columns]="columns"
      [data]="rows()"
      [loading]="loading()"
      itemUnit="reports"
      [emptyMessage]="loadError() || emptyText()"
      [customTemplates]="{ name: nameTpl, type: typeTpl, status: statusTpl, updatedAt: dateTpl, action: actionTpl }"
    >
      <div headerActions class="flex flex-wrap gap-2">
        @if (meta()?.actions?.['runLog']) {
          <button appButton variant="outline" size="sm" type="button" (click)="go('/reports/runs')">Run Log</button>
        }
        @if (meta()?.actions?.['dataSources']) {
          <button appButton variant="outline" size="sm" type="button" (click)="go('/reports/data-sources')">Data Sources</button>
        }
        @if (meta()?.actions?.['design']) {
          <button appButton size="sm" type="button" (click)="go('/reports/new')"><app-icon name="plus" size="sm" /><span>New Report</span></button>
        }
      </div>
    </app-list-page>

    <ng-template #nameTpl let-row>
      <span class="font-medium text-slate-800">{{ row.name }}</span>
      @if (row.nameHi) { <span class="block text-[11px] text-slate-500">{{ row.nameHi }}</span> }
      <span class="block text-[11px] text-slate-500">{{ row.module }} · {{ row.source }}{{ row.category ? ' · ' + row.category : '' }}</span>
    </ng-template>
    <ng-template #typeTpl let-row>{{ typeLabel(row.type) }}</ng-template>
    <ng-template #statusTpl let-row>
      <div class="flex flex-wrap justify-center gap-1">
        <app-status-badge [variant]="row.status === 'Saved' ? 'success' : row.status === 'Draft' ? 'warning' : 'neutral'">{{ row.status }}</app-status-badge>
        @if (row.isTemplate) { <app-status-badge variant="info">Template{{ row.templateStage ? ' · ' + row.templateStage : '' }}</app-status-badge> }
        @if (row.shared) { <app-status-badge variant="neutral">Shared with me</app-status-badge> }
        @if (row.pinnedInMenu) { <app-status-badge variant="neutral">In menu</app-status-badge> }
      </div>
    </ng-template>
    <ng-template #dateTpl let-row>{{ row.updatedAt | date: 'dd/MM/yyyy' }}</ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        @if (row.actions.run && row.status !== 'Archived') {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open report" (click)="go('/reports/' + row.id)">
            <app-icon name="eye" size="sm" />
          </button>
        }
        @if (row.actions.edit) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit" aria-label="Edit report" (click)="go('/reports/' + row.id + '/edit')">
            <app-icon name="edit" size="sm" />
          </button>
        }
        @if (row.actions.copy) {
          <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="openCopy(row)">Copy</button>
        }
        @if (row.actions.archive) {
          <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="archive(row)">{{ row.status === 'Archived' ? 'Restore' : 'Archive' }}</button>
        }
        @if (row.actions.delete && row.status === 'Archived') {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Delete" aria-label="Delete report" [disabled]="busy()" (click)="deleting.set(row)">
            <app-icon name="trash" size="sm" />
          </button>
        }
      </div>
    </ng-template>

    <app-action-modal
      [isOpen]="copying() !== null"
      title="Copy Report"
      description="A copy becomes your own report, which you can change."
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Copy"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="copy()"
      (secondaryAction)="copying.set(null)"
      (close)="copying.set(null)"
    >
      <div class="mt-4 text-left text-[13px]">
        <label class="block mb-1 font-semibold text-slate-700" for="rep-copy-name">Name of the copy</label>
        <input appInput id="rep-copy-name" class="w-full" maxlength="150" [(ngModel)]="copyName" />
        @if (dialogError()) { <p class="mt-2 text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <app-action-modal
      [isOpen]="deleting() !== null"
      title="Delete Report"
      [description]="'“' + (deleting()?.name ?? '') + '” is deleted for everyone it was shared with.'"
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Delete"
      primaryVariant="danger"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="remove()"
      (secondaryAction)="deleting.set(null)"
      (close)="deleting.set(null)"
    />
  `
})
export class ReportsListPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly meta = signal<ReportMeta | null>(null);
  readonly items = signal<ReportListItem[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly dialogError = signal('');
  readonly tab = signal<Tab>('mine');
  readonly search = signal('');
  readonly copying = signal<ReportListItem | null>(null);
  readonly deleting = signal<ReportListItem | null>(null);
  copyName = '';

  readonly tabs = computed<FilterTab[]>(() => [
    { id: 'mine', label: 'My Reports' },
    { id: 'shared', label: 'Shared with Me' },
    { id: 'templates', label: 'Templates' },
    ...(this.meta()?.actions?.['manage'] ? [{ id: 'all', label: 'All Reports' }] : [])
  ]);

  readonly columns: TableColumn<ReportListItem>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'name', label: 'Report', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'type', label: 'Type', type: 'custom' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'updatedAt', label: 'Updated', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.items()
      .filter(r => !q || [r.name, r.nameHi, r.category, r.source, r.module].some(v => (v ?? '').toLowerCase().includes(q)))
      .map((r, i) => ({ ...r, sNo: i + 1 }));
  });

  readonly emptyText = computed(() =>
    ({ mine: 'You have no reports yet.', shared: 'No report is shared with your role.', templates: 'No templates.', all: 'No reports.' })[this.tab()]
  );

  constructor() {
    this.api
      .call<unknown>(API_ENDPOINTS.REPORTS.META)
      .pipe(map(r => unwrap<ReportMeta>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: m => this.meta.set(m), error: () => {} });
    this.load();
  }

  typeLabel(type: keyof typeof REPORT_TYPE_LABEL): string {
    return REPORT_TYPE_LABEL[type] ?? type;
  }

  go(url: string): void {
    void this.router.navigateByUrl(url);
  }

  setTab(tab: Tab): void {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api
      .call<unknown>(API_ENDPOINTS.REPORTS.LIST, { params: { tab: this.tab(), page: 1, pageSize: 200 } })
      .pipe(map(r => unwrap<Paged<ReportListItem>>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.items.set(p?.items ?? []);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The reports could not be loaded.');
        }
      });
  }

  openCopy(row: ReportListItem): void {
    this.copyName = `${row.name} (copy)`;
    this.dialogError.set('');
    this.copying.set(row);
  }

  copy(): void {
    const row = this.copying();
    if (!row || this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(API_ENDPOINTS.REPORTS.COPY, { id: row.id, body: { name: this.copyName.trim() || null } })
      .pipe(map(r => unwrap<ReportDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.busy.set(false);
          this.copying.set(null);
          this.notifications.success('Report copied to My Reports.');
          if (d?.id && d.actions?.['edit']) void this.router.navigate(['/reports', d.id, 'edit']);
          else this.setTabAndLoad('mine');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The report could not be copied.');
        }
      });
  }

  private setTabAndLoad(tab: Tab): void {
    this.tab.set(tab);
    this.load();
  }

  /** Archive or restore. The status call needs the report's stamp, read fresh first. */
  archive(row: ReportListItem): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.withStamp(row.id, stamp =>
      this.api.call<unknown>(API_ENDPOINTS.REPORTS.STATUS, {
        id: row.id,
        body: { status: row.status === 'Archived' ? 'Saved' : 'Archived' },
        ifMatch: stamp
      }),
      row.status === 'Archived' ? 'Report restored.' : 'Report archived.'
    );
  }

  remove(): void {
    const row = this.deleting();
    if (!row || this.busy()) return;
    this.busy.set(true);
    this.withStamp(row.id, stamp => this.api.call<unknown>(API_ENDPOINTS.REPORTS.DELETE, { id: row.id, ifMatch: stamp }), 'Report deleted.', () =>
      this.deleting.set(null)
    );
  }

  private withStamp(id: number, send: (stamp: string) => Observable<unknown>, done: string, close?: () => void): void {
    this.api
      .call<unknown>(API_ENDPOINTS.REPORTS.GET, { id })
      .pipe(map(r => unwrap<ReportDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d =>
          send(d.concurrencyStamp)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: () => {
                this.busy.set(false);
                close?.();
                this.notifications.success(done);
                this.load();
              },
              error: (err: unknown) => {
                this.busy.set(false);
                close?.();
                this.notifications.error(err instanceof ApiError ? err.message : 'The report could not be changed.');
              }
            }),
        error: () => this.busy.set(false)
      });
  }
}
