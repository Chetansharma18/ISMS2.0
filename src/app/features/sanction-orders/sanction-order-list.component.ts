import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TableAccessService } from '../../core/permissions/table-access.service';
import {
  ButtonComponent,
  FilterTab,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  ModalComponent,
  TableColumn
} from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import type { SanctionEligibility, SanctionListItem } from './sanction-orders.models';
import { SanctionOrdersService } from './sanction-orders.service';
import { SANCTION_STATUSES, SANCTION_STATUS_VARIANT, formatCount, formatDateTime } from './sanction-orders.util';

type StatusFilter = 'All' | SanctionListItem['status'];

/**
 * Sanction orders (one per EOI). "Open Sanction Order" takes an EOI Ref No.: the backend opens the order only when the
 * EOI's results are final (appeal period over, no open appeal) and shows why not otherwise.
 */
@Component({
  selector: 'app-sanction-order-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ListPageComponent, ButtonComponent, IconComponent, InputDirective, ModalComponent, FilterTabsComponent],
  template: `
    <app-list-page
      title="Sanction Order"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Sanction Order' }]"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search EOI Ref No., order number or scheme..."
      [columns]="columns"
      [data]="filtered()"
      [loading]="loading()"
      [pageSize]="10"
      itemUnit="orders"
      [emptyMessage]="loadError() || 'No sanction order yet. Open one with the EOI Ref No.'"
      [customTemplates]="{ eoiRefNo: refTemplate, open: openTemplate, signedAt: signedTemplate }"
      (rowClicked)="openOrder($any($event))"
    >
      <button headerActions appButton variant="outline" size="sm" (click)="openPublished()">
        <app-icon name="document-download" size="sm" />
        <span>Published</span>
      </button>
      @if (canTemplates()) {
        <button headerActions appButton variant="outline" size="sm" (click)="openTemplates()">
          <app-icon name="edit" size="sm" />
          <span>Template</span>
        </button>
      }
      @if (canOpen()) {
        <button headerActions appButton size="sm" (click)="startOpen()">
          <app-icon name="plus" size="sm" />
          <span>Open Sanction Order</span>
        </button>
      }
      <div beforeTable>
        <app-filter-tabs [options]="tabs()" [value]="status()" (valueChange)="status.set($event)" ariaLabel="Status" />
      </div>
    </app-list-page>

    <ng-template #refTemplate let-item>
      <span class="block font-semibold text-slate-900 tabular-nums">{{ item.eoiRefNo }}</span>
      <span class="block text-[11px] text-slate-500">{{ item.schemeName }}</span>
    </ng-template>
    <ng-template #signedTemplate let-item>
      @if (item.signedAt) {
        <span class="block">{{ item.signedByName }}</span>
        <span class="block text-[11px] text-slate-500 tabular-nums">{{ dateTime(item.signedAt) }}</span>
      } @else {
        <span class="text-slate-400">-</span>
      }
    </ng-template>
    <ng-template #openTemplate let-item>
      <button appButton variant="ghost" size="sm" iconOnly title="Open" aria-label="Open the sanction order" (click)="openOrder(item); $event.stopPropagation()">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>

    @if (showOpen()) {
      <app-modal title="Open Sanction Order" subtitle="One sanction order per EOI, after its results are final." size="sm" (close)="showOpen.set(false)">
        <div class="text-xs space-y-3">
          <label class="block font-semibold text-slate-800" for="eoi-ref">EOI Ref No. <span class="text-rose-600">*</span></label>
          <div class="flex items-center gap-2">
            <input appInput id="eoi-ref" class="tabular-nums" placeholder="e.g. RSLDC/EOI/SCHEME/2026-27/01" [ngModel]="refNo()" (ngModelChange)="refNo.set($event); eligibility.set(null)" (keyup.enter)="check()" />
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy() || !refNo().trim()" (click)="check()">Check</button>
          </div>
          @if (eligibility(); as e) {
            <div class="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
              <span class="block font-semibold text-slate-900">{{ e.eoiRefNo }} &middot; {{ e.schemeName }}</span>
              <span class="block text-slate-600">{{ e.approvedCount }} approved agencies</span>
              @if (e.canOpen) {
                <span class="block font-semibold text-slate-800">The results are final. The order can be opened.</span>
              } @else {
                <ul class="m-0 pl-4 list-disc text-rose-700 space-y-0.5">
                  @for (r of e.reasons; track r) { <li>{{ r }}</li> }
                </ul>
              }
            </div>
          }
          @if (error()) {
            <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{{ error() }}</p>
          }
        </div>
        <ng-container modalFooter>
          @if (eligibility()?.existingOrderId; as existing) {
            <button appButton variant="outline" type="button" (click)="goTo(existing)">Go to the existing order</button>
          }
          <button appButton type="button" [disabled]="busy() || !eligibility()?.canOpen" (click)="open()">{{ busy() ? 'Opening...' : 'Open' }}</button>
        </ng-container>
      </app-modal>
    }
  `
})
export class SanctionOrderListComponent implements OnInit {
  private readonly api = inject(SanctionOrdersService);
  private readonly access = inject(TableAccessService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly columns: TableColumn<SanctionListItem>[] = [
    { key: 'eoiRefNo', label: 'EOI', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'orderNo', label: 'Order No.', cellClass: 'tabular-nums min-w-[160px]', format: v => v || '-' },
    { key: 'revisionNo', label: 'Rev.', align: 'center', width: 'w-14', format: v => (v ? String(v) : '-') },
    { key: 'financialYear', label: 'FY', align: 'center', width: 'w-20' },
    { key: 'companies', label: 'Agencies', align: 'center', width: 'w-20' },
    { key: 'totalTarget', label: 'Target', align: 'right', width: 'w-24', format: v => formatCount(v) },
    { key: 'signedAt', label: 'E-signed', type: 'custom', cellClass: 'min-w-[140px]' },
    { key: 'status', label: 'Status', align: 'center', type: 'status', badgeVariantMap: SANCTION_STATUS_VARIANT, width: 'w-28' },
    { key: 'open', label: 'Open', align: 'center', type: 'custom', width: 'w-16' }
  ];

  readonly orders = signal<SanctionListItem[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly searchQuery = signal('');
  readonly status = signal<StatusFilter>('All');

  readonly showOpen = signal(false);
  readonly refNo = signal('');
  readonly eligibility = signal<SanctionEligibility | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');

  readonly canOpen = computed(() => this.access.can('EoiSanctionOrders', 'POST'));
  readonly canTemplates = computed(() => this.access.can('SanctionOrderTemplates', 'GET'));

  readonly tabs = computed<FilterTab<StatusFilter>[]>(() => [
    { id: 'All', label: 'All', count: this.orders().length },
    ...SANCTION_STATUSES.map(s => ({ id: s, label: s, count: this.orders().filter(o => o.status === s).length }))
  ]);

  readonly filtered = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.status();
    return this.orders().filter(o =>
      (status === 'All' || o.status === status) &&
      (!q || [o.eoiRefNo, o.orderNo ?? '', o.schemeName].some(v => v.toLowerCase().includes(q))));
  });

  ngOnInit(): void {
    this.api.list({ page: 1, pageSize: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.orders.set(page.items);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.loadError.set(errorText(e, 'The sanction orders could not be loaded.'));
        this.loading.set(false);
      }
    });
  }

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  startOpen(): void {
    this.refNo.set('');
    this.eligibility.set(null);
    this.error.set('');
    this.showOpen.set(true);
  }

  check(): void {
    const ref = this.refNo().trim();
    if (!ref || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.eligibility(ref).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: e => {
        this.busy.set(false);
        this.eligibility.set(e);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(e, 'The EOI could not be checked.'));
      }
    });
  }

  open(): void {
    const e = this.eligibility();
    if (!e?.canOpen || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.open(e.eoiRefNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => this.goTo(order.id),
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(err, 'The sanction order could not be opened.'));
      }
    });
  }

  openPublished(): void {
    void this.router.navigate(['/admin/sanction-orders/published']);
  }

  openTemplates(): void {
    void this.router.navigate(['/admin/sanction-order-templates']);
  }

  openOrder(item: SanctionListItem): void {
    this.goTo(item.id);
  }

  goTo(id: number): void {
    this.showOpen.set(false);
    void this.router.navigate(['/admin/sanction-orders', id]);
  }
}
