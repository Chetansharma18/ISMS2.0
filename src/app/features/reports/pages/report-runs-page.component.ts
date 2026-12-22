import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { map } from 'rxjs';
import { FilterTab, ListPageComponent, StatusBadgeComponent, TableColumn } from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { OrderApi, unwrap } from '../../orders/order-api';
import { FORMAT_LABEL, Paged, ReportMeta, ReportRunLog } from '../reports.models';

/** The report run log (`/reports/runs`): my runs and downloads, or everyone's with ReportRuns (GET /reports/runs). */
@Component({
  selector: 'app-report-runs-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ListPageComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="Report Run Log"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Reports', url: '/reports' }, { label: 'Run Log' }]"
      [(searchQuery)]="search"
      searchPlaceholder="Search report or user..."
      [tabs]="tabs()"
      [tab]="tab()"
      (tabChange)="setTab($any($event))"
      [columns]="columns"
      [data]="rows()"
      [loading]="loading()"
      itemUnit="runs"
      [emptyMessage]="loadError() || 'No runs yet.'"
      [customTemplates]="{ createdAt: dateTpl, outcome: outcomeTpl, format: formatTpl }"
    />
    <ng-template #dateTpl let-row>{{ row.createdAt | date: 'dd/MM/yyyy hh:mm a' }}</ng-template>
    <ng-template #formatTpl let-row>{{ row.format ? formatLabel(row.format) : '-' }}</ng-template>
    <ng-template #outcomeTpl let-row>
      <app-status-badge [variant]="row.outcome === 'Success' ? 'success' : row.outcome === 'TooLarge' ? 'warning' : 'danger'">{{ row.outcome }}</app-status-badge>
      @if (row.errorCode) { <span class="block text-[11px] text-slate-500">{{ row.errorCode }}</span> }
    </ng-template>
  `
})
export class ReportRunsPageComponent {
  private readonly api = inject(OrderApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly runs = signal<ReportRunLog[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly search = signal('');
  readonly tab = signal<'mine' | 'all'>('mine');
  readonly everyone = signal(false);

  readonly tabs = computed<FilterTab[]>(() => [
    { id: 'mine', label: 'My Runs' },
    ...(this.everyone() ? [{ id: 'all', label: 'Everyone' }] : [])
  ]);

  readonly columns: TableColumn<ReportRunLog>[] = [
    { key: 'createdAt', label: 'When', type: 'custom', cellClass: 'whitespace-nowrap' },
    { key: 'reportName', label: 'Report', cellClass: 'min-w-[180px]', format: v => (v as string) || '(preview)' },
    { key: 'userSsoId', label: 'User' },
    { key: 'kind', label: 'Action' },
    { key: 'level', label: 'Level', align: 'center', format: v => (v === null || v === undefined ? '-' : String(v)) },
    { key: 'format', label: 'Format', type: 'custom', align: 'center' },
    { key: 'rowCount', label: 'Rows', align: 'right', cellClass: 'tabular-nums' },
    { key: 'durationMs', label: 'Time (ms)', align: 'right', cellClass: 'tabular-nums' },
    { key: 'outcome', label: 'Outcome', type: 'custom', align: 'center' }
  ];

  readonly rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.runs().filter(r => !q || [r.reportName, r.userSsoId, r.kind].some(v => (v ?? '').toLowerCase().includes(q)));
  });

  constructor() {
    this.api
      .call<unknown>(API_ENDPOINTS.REPORTS.META)
      .pipe(map(r => unwrap<ReportMeta>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: m => this.everyone.set(!!m?.actions?.['runLog']), error: () => {} });
    this.load();
  }

  formatLabel(f: string): string {
    return FORMAT_LABEL[f] ?? f.toUpperCase();
  }

  setTab(tab: 'mine' | 'all'): void {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const endpoint = this.tab() === 'all' ? API_ENDPOINTS.REPORTS.RUNS : API_ENDPOINTS.REPORTS.MY_RUNS;
    this.api
      .call<unknown>(endpoint, { params: { page: 1, pageSize: 200 } })
      .pipe(map(r => unwrap<Paged<ReportRunLog>>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.runs.set(p?.items ?? []);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The run log could not be loaded.');
        }
      });
  }
}
