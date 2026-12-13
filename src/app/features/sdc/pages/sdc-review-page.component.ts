import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ButtonComponent,
  FilterTabsComponent,
  IconComponent,
  ListPageComponent,
  StatusBadgeComponent,
  TableColumn
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { OrderApi, formatNumber, itemsOf, unwrap } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcEoi, SdcListItem, statusLabel } from '../api/sdc-api.models';

interface SdcPage {
  items: SdcListItem[];
  totalCount: number;
}

/**
 * The department's SDC page (`/sdc`, GET /api/sdc/eois and /api/sdc):
 * - the EOIs that have SDC registrations, with what waits for an officer and for a decision;
 * - `?eoiRefNo=`: that EOI's SDCs, filtered by status; each row opens the SDC (`/sdc/:id`).
 */
@Component({
  selector: 'app-sdc-review-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonComponent, FilterTabsComponent, IconComponent, ListPageComponent, StatusBadgeComponent],
  template: `
    @if (!eoiRefNo()) {
      <app-list-page
        title="SDC Approvals"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Approvals' }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search EOI ref no. or scheme..."
        [columns]="eoiColumns"
        [data]="eoiRows()"
        [loading]="loading()"
        itemUnit="EOIs"
        [emptyMessage]="loadError() || 'No company has registered an SDC yet.'"
        [customTemplates]="{ counts: countsTpl, action: eoiActionTpl }"
      />
    } @else {
      <app-list-page
        [title]="'SDC Approvals · ' + eoiRefNo()"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Approvals', url: '/sdc' }, { label: eoiRefNo() }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search SDC code, centre, company, district..."
        [columns]="sdcColumns"
        [data]="sdcRows()"
        [loading]="loading()"
        itemUnit="SDCs"
        [emptyMessage]="loadError() || 'No SDC matches.'"
        [customTemplates]="{ status: statusTpl, officerName: officerTpl, submittedAt: dateTpl, action: sdcActionTpl }"
      >
        <app-filter-tabs beforeTable class="mb-3" [options]="statusTabs()" [(value)]="status" />
      </app-list-page>
    }

    <ng-template #countsTpl let-row>
      <span class="text-[12px] whitespace-nowrap">
        {{ row.total }} SDCs · {{ row.toAssign }} to assign · {{ row.toDecide }} to decide
        @if (row.overdueInspections) { · <span class="text-rose-700">{{ row.overdueInspections }} overdue</span> }
      </span>
    </ng-template>
    <ng-template #eoiActionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open EOI" (click)="openEoi(row.eoiRefNo)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>
    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row.status)">{{ label(row.status) }}</app-status-badge>
      @if (row.recommendation) { <span class="block text-[11px] text-slate-500">{{ row.recommendation }}</span> }
    </ng-template>
    <ng-template #officerTpl let-row>
      @if (row.officerName) {
        <span class="text-[12px]">{{ row.officerName }}</span>
        @if (row.dueDate) {
          <span class="block text-[11px]" [class]="row.overdue ? 'text-rose-700 font-medium' : 'text-slate-500'">
            Due {{ row.dueDate | date: 'dd/MM/yyyy' }}{{ row.overdue ? ' (overdue)' : '' }}
          </span>
        }
      } @else {
        <span class="text-[12px] text-slate-400">-</span>
      }
    </ng-template>
    <ng-template #dateTpl let-row>{{ (row.submittedAt | date: 'dd/MM/yyyy') || '-' }}</ng-template>
    <ng-template #sdcActionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open SDC" (click)="openSdc(row)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>
  `
})
export class SdcReviewPageComponent {
  private readonly api = inject(OrderApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly eoiRefNo = signal('');
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly searchQuery = signal('');
  readonly status = signal('All');
  readonly eois = signal<SdcEoi[]>([]);
  readonly sdcs = signal<SdcListItem[]>([]);

  readonly eoiColumns: TableColumn<SdcEoi>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'counts', label: 'SDCs', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly sdcColumns: TableColumn<SdcListItem>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'sdcCode', label: 'SDC Code', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'centreName', label: 'Centre', cellClass: 'min-w-[150px]' },
    { key: 'agencyName', label: 'Company', cellClass: 'min-w-[140px]' },
    { key: 'seqLabel', label: 'IPA', cellClass: 'whitespace-nowrap' },
    { key: 'districtName', label: 'District' },
    { key: 'sectorName', label: 'Sector' },
    { key: 'trainingTarget', label: 'Target', align: 'right' },
    { key: 'submittedAt', label: 'Submitted', type: 'custom', align: 'center' },
    { key: 'officerName', label: 'Inspection', type: 'custom' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly eoiRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.eois()
      .filter(e => !q || [e.eoiRefNo, e.schemeName].some(v => v.toLowerCase().includes(q)))
      .map((e, i) => ({ ...e, sNo: i + 1 }));
  });

  /** "All" plus every status present, with counts. */
  readonly statusTabs = computed(() => {
    const counts = new Map<string, number>();
    for (const s of this.sdcs()) counts.set(s.status, (counts.get(s.status) ?? 0) + 1);
    return [
      { id: 'All', label: 'All', count: this.sdcs().length },
      ...[...counts.entries()].map(([id, count]) => ({ id, label: statusLabel(id), count }))
    ];
  });

  readonly sdcRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.status();
    return this.sdcs()
      .filter(s => status === 'All' || s.status === status)
      .filter(s => !q || [s.sdcCode, s.centreName, s.agencyName, s.districtName, s.sectorName, s.applicationNo].some(v => (v ?? '').toLowerCase().includes(q)))
      .map((s, i) => ({ ...s, sNo: i + 1 }));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.eoiRefNo.set(params.get('eoiRefNo') ?? '');
      this.searchQuery.set('');
      this.status.set('All');
      this.load();
    });
  }

  num(v: number): string {
    return formatNumber(v);
  }

  badge(status: string) {
    return SDC_STATUS_BADGE[status] ?? 'neutral';
  }

  label(status: string): string {
    return statusLabel(status);
  }

  openEoi(refNo: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { eoiRefNo: refNo } });
  }

  openSdc(row: SdcListItem): void {
    void this.router.navigate(['/sdc', row.id]);
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const fail = (err: unknown) => {
      this.loading.set(false);
      this.loadError.set(err instanceof ApiError ? err.message : 'The SDCs could not be loaded.');
    };
    const ref = this.eoiRefNo();
    if (!ref) {
      this.api.call<unknown>(API_ENDPOINTS.SDC_REVIEW.EOIS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.eois.set(itemsOf<SdcEoi>(r));
          this.loading.set(false);
        },
        error: fail
      });
      return;
    }
    this.api
      .call<unknown>(API_ENDPOINTS.SDC_REVIEW.LIST, { params: { eoiRefNo: ref, page: 1, pageSize: 500 } })
      .pipe(map(r => unwrap<SdcPage>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.sdcs.set(itemsOf<SdcListItem>(p));
          this.loading.set(false);
        },
        error: fail
      });
  }
}
