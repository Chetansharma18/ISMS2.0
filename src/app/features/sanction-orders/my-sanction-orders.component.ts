import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonComponent, IconComponent, ListPageComponent, TableColumn } from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import type { MySanctionOrder } from './sanction-orders.models';
import { SanctionOrdersService } from './sanction-orders.service';
import { formatAmount, formatCount, formatDateTime } from './sanction-orders.util';

/** One of my sanctioned targets, with its order (one row per district and sector). */
interface MyTargetRow {
  orderId: number;
  orderNo: string;
  revisionNo: number | null;
  supersedesOrderNo: string | null;
  eoiRefNo: string;
  schemeName: string;
  financialYear: string;
  publishedAt: string | null;
  applicationNo: string;
  district: string;
  sector: string;
  category: string;
  target: number | null;
  amount: number | null;
}

/** The released sanction orders that give the signed-in agency targets (its own lines only), with the signed order. */
@Component({
  selector: 'app-my-sanction-orders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ListPageComponent, ButtonComponent, IconComponent],
  template: `
    <app-list-page
      title="Sanction Order"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Sanction Order' }]"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search order number, EOI, district or sector..."
      [columns]="columns"
      [data]="filtered()"
      [loading]="loading()"
      [pageSize]="10"
      itemUnit="targets"
      [emptyMessage]="loadError() || 'No sanction order has been released to you yet.'"
      [customTemplates]="{ orderNo: orderTemplate, download: downloadTemplate }"
    >
      <p beforeTable class="m-0 text-xs text-slate-600">
        {{ orders().length }} released order(s) · total target {{ total() }} candidates.
      </p>
    </app-list-page>
    <ng-template #orderTemplate let-item>
      <span class="block font-semibold text-slate-900 tabular-nums">{{ item.orderNo }}{{ item.revisionNo ? ' · revision ' + item.revisionNo : '' }}</span>
      @if (item.supersedesOrderNo) { <span class="block text-[11px] text-slate-600">Replaces {{ item.supersedesOrderNo }}</span> }
      <span class="block text-[11px] text-slate-500">{{ item.schemeName }} · FY {{ item.financialYear }} · {{ dateTime(item.publishedAt) }}</span>
    </ng-template>
    <ng-template #downloadTemplate let-item>
      <button appButton variant="ghost" size="sm" iconOnly title="Download the signed order" aria-label="Download the signed order" [disabled]="busy()" (click)="download(item)">
        <app-icon name="download" size="sm" />
      </button>
    </ng-template>
  `
})
export class MySanctionOrdersComponent implements OnInit {
  private readonly api = inject(SanctionOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  readonly columns: TableColumn<MyTargetRow>[] = [
    { key: 'orderNo', label: 'Sanction Order', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'applicationNo', label: 'Application ID', cellClass: 'tabular-nums' },
    { key: 'district', label: 'District' },
    { key: 'sector', label: 'Sector' },
    { key: 'category', label: 'Category' },
    { key: 'target', label: 'Target', align: 'right', format: v => formatCount(v) },
    { key: 'amount', label: 'Amount (Rs.)', align: 'right', format: v => formatAmount(v) || '-' },
    { key: 'download', label: 'Order', align: 'center', type: 'custom', width: 'w-16' }
  ];

  readonly orders = signal<MySanctionOrder[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly searchQuery = signal('');

  readonly rows = computed<MyTargetRow[]>(() =>
    this.orders().flatMap(o => o.lines.map(l => ({
      orderId: o.id, orderNo: o.orderNo, revisionNo: o.revisionNo, supersedesOrderNo: o.supersedesOrderNo, eoiRefNo: o.eoiRefNo, schemeName: o.schemeName, financialYear: o.financialYear,
      publishedAt: o.publishedAt, applicationNo: l.applicationNo, district: l.districtName ?? '', sector: l.sectorName ?? '',
      category: l.category ?? '', target: l.target, amount: l.amount
    }))));
  readonly total = computed(() => formatCount(this.orders().reduce((sum, o) => sum + o.totalTarget, 0)));
  readonly filtered = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return q ? this.rows().filter(r => [r.orderNo, r.eoiRefNo, r.district, r.sector, r.schemeName].some(v => v.toLowerCase().includes(q))) : this.rows();
  });

  ngOnInit(): void {
    this.api.mine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.orders.set(list);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.loadError.set(errorText(e, 'Your sanction orders could not be loaded.'));
        this.loading.set(false);
      }
    });
  }

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  download(row: MyTargetRow): void {
    this.busy.set(true);
    this.api.mySignedPdf(row.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => this.busy.set(false)
    });
  }
}
