import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonComponent, FilterTabsComponent, IconComponent, ListPageComponent, StatusBadgeComponent, TableColumn } from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { OrderApi, itemsOf } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcInspectionItem, statusLabel } from '../api/sdc-api.models';

/** The field officer's SDC inspections (`/sdc-inspections`, GET /api/sdc/inspections/mine); each row opens the report. */
@Component({
  selector: 'app-my-inspections-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonComponent, FilterTabsComponent, IconComponent, ListPageComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="SDC Inspections"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Inspections' }]"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search SDC code, centre, company, district..."
      [columns]="columns"
      [data]="rows()"
      [loading]="loading()"
      itemUnit="inspections"
      [emptyMessage]="loadError() || 'No SDC inspection is assigned to you.'"
      [customTemplates]="{ dueDate: dueTpl, status: statusTpl, action: actionTpl }"
    >
      <app-filter-tabs beforeTable class="mb-3" [options]="tabs()" [(value)]="filter" />
    </app-list-page>

    <ng-template #dueTpl let-row>
      <span [class]="row.overdue ? 'text-rose-700 font-medium' : ''">{{ row.dueDate | date: 'dd/MM/yyyy' }}{{ row.overdue ? ' (overdue)' : '' }}</span>
    </ng-template>
    <ng-template #statusTpl let-row><app-status-badge [variant]="badge(row.status)">{{ label(row.status) }}</app-status-badge></ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open inspection" (click)="open(row)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>
  `
})
export class MyInspectionsPageComponent {
  private readonly api = inject(OrderApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly items = signal<SdcInspectionItem[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly searchQuery = signal('');
  readonly filter = signal<'open' | 'all'>('open');

  readonly columns: TableColumn<SdcInspectionItem>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'sdcCode', label: 'SDC Code', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'centreName', label: 'Centre', cellClass: 'min-w-[150px]' },
    { key: 'agencyName', label: 'Company', cellClass: 'min-w-[140px]' },
    { key: 'districtName', label: 'District' },
    { key: 'sectorName', label: 'Sector' },
    { key: 'round', label: 'Round', align: 'center' },
    { key: 'dueDate', label: 'Due Date', type: 'custom', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  private readonly isOpen = (i: SdcInspectionItem) => i.status === 'Assigned' || i.status === 'InProgress';

  readonly tabs = computed(() => [
    { id: 'open' as const, label: 'To Inspect', count: this.items().filter(this.isOpen).length },
    { id: 'all' as const, label: 'All', count: this.items().length }
  ]);

  readonly rows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.items()
      .filter(i => this.filter() === 'all' || this.isOpen(i))
      .filter(i => !q || [i.sdcCode, i.centreName, i.agencyName, i.districtName, i.sectorName, i.eoiRefNo].some(v => (v ?? '').toLowerCase().includes(q)))
      .map((i, n) => ({ ...i, sNo: n + 1 }));
  });

  constructor() {
    this.api.call<unknown>(API_ENDPOINTS.SDC_INSPECTIONS.MINE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.items.set(itemsOf<SdcInspectionItem>(r));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(err instanceof ApiError ? err.message : 'Your inspections could not be loaded.');
      }
    });
  }

  badge(status: string) {
    return SDC_STATUS_BADGE[status] ?? 'neutral';
  }

  label(status: string): string {
    return statusLabel(status);
  }

  open(row: SdcInspectionItem): void {
    void this.router.navigate(['/sdc-inspections', row.id]);
  }
}
