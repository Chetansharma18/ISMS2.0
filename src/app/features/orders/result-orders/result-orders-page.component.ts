import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import {
  ButtonComponent,
  IconComponent,
  ListPageComponent,
  StatusBadgeComponent,
  StatusFilterOption,
  TableColumn
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderEsignModalComponent } from '../../eoi/components/generate-empanelment-order-modal/order-esign-modal.component';
import type { OrderDto } from '../../eoi/components/generate-empanelment-order-modal/result-orders.util';
import { OrderApi, itemsOf, openBlob } from '../order-api';
import { RESULT_ORDER_STATUS, ResultOrderRow, resultOrderStatus } from './result-orders.util';

/**
 * Result Orders register (`/admin/result-orders`, EoiResultOrders permission; also the "Empanelment Order" screen):
 * every EOI's Empanelment and Rejection Orders of every round (v1 and the supplementary v2, v3 ...), from
 * `/api/eoi/result-orders`. A released order links to the EOI's appeals and supplementary orders. View only: anyone with the permission sees the list and opens the PDFs. The
 * order's own signing authority also gets "E-Sign" on the orders they may sign now (`canESign` from the backend);
 * e-signing the last order of an EOI releases its results.
 */
@Component({
  selector: 'app-result-orders-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonComponent, IconComponent, ListPageComponent, StatusBadgeComponent, OrderEsignModalComponent],
  template: `
    <app-list-page
      title="Empanelment & Rejection Orders"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'EOI Management' }, { label: 'Empanelment Orders' }]"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search order no., EOI ref no., scheme..."
      [showStatusFilter]="true"
      [statusOptions]="statusOptions"
      [(status)]="status"
      [columns]="columns"
      [data]="rows()"
      [loading]="loading()"
      itemUnit="orders"
      [emptyMessage]="loadError() || 'No result orders yet.'"
      [customTemplates]="{ order: orderTpl, type: typeTpl, signed: signedTpl, status: statusTpl, action: actionTpl }"
    />

    <ng-template #orderTpl let-row>
      <span class="block tabular-nums whitespace-nowrap">{{ row.orderNo }}</span>
      <span class="block text-[11px] text-slate-500">Version {{ row.version }}{{ row.round > 1 ? ' · supplementary round ' + row.round : '' }}</span>
    </ng-template>
    <ng-template #typeTpl let-row>
      <span>{{ row.type === 'Rejection' ? 'Rejection' : 'Empanelment' }}</span>
    </ng-template>
    <ng-template #signedTpl let-row>
      @if (row.signedAt) {
        <span class="block">{{ row.signedBy || '-' }}</span>
        <span class="block text-[11px] text-slate-500 whitespace-nowrap">{{ row.signedAt + 'Z' | date: 'dd/MM/yyyy, hh:mm a' }}</span>
      } @else {
        <span class="block text-slate-500">Not signed</span>
        @if (row.signerName) { <span class="block text-[11px] text-slate-500">Signer: {{ row.signerName }}</span> }
      }
    </ng-template>
    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row).variant">{{ badge(row).label }}</app-status-badge>
      @if (row.isStale) { <span class="block mt-1 text-[11px] text-amber-700">Out of date</span> }
    </ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center gap-1">
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          [title]="row.hasSignedCopy ? 'View e-signed order' : 'View draft PDF'"
          [attr.aria-label]="row.hasSignedCopy ? 'View e-signed order' : 'View draft PDF'"
          (click)="view(row)"
        >
          <app-icon name="eye" size="sm" />
        </button>
        @if (row.status === 'Published') {
          <button
            appButton
            variant="ghost"
            size="sm"
            iconOnly
            type="button"
            title="Appeals and supplementary orders"
            aria-label="Appeals and supplementary orders"
            (click)="supplementary(row)"
          >
            <app-icon name="file" size="sm" />
          </button>
        }
        @if (row.canESign) {
          <button appButton size="sm" type="button" (click)="eSign.set(row)">
            <app-icon name="shield-check" size="sm" />
            <span>E-Sign</span>
          </button>
        }
      </div>
    </ng-template>

    @if (eSign(); as row) {
      <app-order-esign-modal [eoiId]="row.eoiId" [order]="asOrder(row)" (signed)="onSigned($event)" (close)="eSign.set(null)" />
    }
  `
})
export class ResultOrdersPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly orders = signal<ResultOrderRow[]>([]);
  readonly searchQuery = signal('');
  readonly status = signal('ALL');
  /** The order whose e-sign dialog is open. */
  readonly eSign = signal<ResultOrderRow | null>(null);

  readonly statusOptions: StatusFilterOption[] = [
    { value: 'ALL', label: 'All Status' },
    ...Object.entries(RESULT_ORDER_STATUS).map(([value, s]) => ({ value, label: s.label }))
  ];

  readonly columns: TableColumn<ResultOrderRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'refNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'type', label: 'Order', type: 'custom', align: 'center' },
    { key: 'order', label: 'Order No.', type: 'custom' },
    { key: 'applicationCount', label: 'Applications', align: 'center' },
    { key: 'signed', label: 'E-Signed', type: 'custom' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly rows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.status();
    return this.orders()
      .filter(o => status === 'ALL' || o.status === status)
      .filter(o => !q || [o.orderNo, o.refNo, o.schemeName].some(v => (v ?? '').toLowerCase().includes(q)))
      .map((o, i) => ({ ...o, sNo: i + 1 }));
  });

  constructor() {
    this.load();
  }

  protected badge = resultOrderStatus;

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api
      .call<unknown>(API_ENDPOINTS.EOI_RESULT_ORDERS.LIST, { params: { page: 1, pageSize: 100 } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.orders.set(itemsOf<ResultOrderRow>(res));
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loadError.set(err instanceof ApiError ? err.message : 'The result orders could not be loaded.');
          this.loading.set(false);
        }
      });
  }

  /** The e-signed copy once signed, else the draft PDF, in a new tab. */
  view(row: ResultOrderRow): void {
    this.api
      .blob(API_ENDPOINTS.EOI_RESULT_ORDERS.FILE, row.id, { signed: row.hasSignedCopy })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: openBlob,
        error: (err: unknown) => this.notifications.error(err instanceof ApiError ? err.message : 'The PDF could not be opened.')
      });
  }

  /** The EOI's supplementary orders (round 2, 3 ...): record the appeal decisions, draft, e-sign, publish. */
  supplementary(row: ResultOrderRow): void {
    void this.router.navigate(['/admin/supplementary-orders', row.eoiId]);
  }

  /** What the e-sign dialog needs of the order (its id and type). */
  asOrder(row: ResultOrderRow): OrderDto {
    return { id: row.id, type: row.type, orderNo: row.orderNo, version: row.version, round: row.round, status: row.status } as OrderDto;
  }

  /** The e-sign dialog opened the signed PDF; e-signing the last order of an EOI released its results. */
  onSigned(order: OrderDto): void {
    this.eSign.set(null);
    this.notifications.success(
      order.status === 'Published'
        ? 'The order is e-signed and released. Applicants can now see their result.'
        : 'The order is e-signed. The results are released once every order of the EOI is e-signed.'
    );
    this.load();
  }
}
