import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonComponent, IconComponent, InputDirective, ListPageComponent, ModalComponent, StatusBadgeComponent, TableColumn } from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import type { PublishedSanctionOrder, SanctionEoiHistory } from './sanction-orders.models';
import { SanctionOrdersService } from './sanction-orders.service';
import { SANCTION_STATUS_VARIANT, changeSummary, formatAmount, formatCount, formatDateTime, sanctionFileName } from './sanction-orders.util';

/**
 * Every sanction order published so far (the backend register, GET /api/sanction-orders/published), newest first.
 * Find one by EOI Ref No., order number, scheme, agency or release date; download its e-signed PDF; or open the
 * EOI's history (every order it had, what changed and why one was cancelled).
 */
@Component({
  selector: 'app-published-sanction-orders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ListPageComponent, ButtonComponent, IconComponent, InputDirective, ModalComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="Published Sanction Orders"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Sanction Order', url: '/admin/sanction-orders' }, { label: 'Published' }]"
      [searchable]="false"
      [columns]="columns"
      [data]="orders()"
      [loading]="loading()"
      [pageSize]="20"
      itemUnit="published orders"
      [emptyMessage]="loadError() || 'No published sanction order matches.'"
      [customTemplates]="{ eoiRefNo: eoiTemplate, orderNo: orderTemplate, publishedAt: releasedTemplate, actions: actionsTemplate }"
    >
      <button headerActions appButton variant="outline" size="sm" (click)="back()">
        <app-icon name="back" size="sm" />
        <span>Sanction Orders</span>
      </button>
      <div beforeTable class="flex flex-wrap items-end gap-3 text-xs">
        <label class="flex flex-col gap-1 min-w-[260px]">
          <span class="font-semibold text-slate-700">EOI Ref No.</span>
          <input appInput size="sm" class="tabular-nums" placeholder="Full or part, e.g. 2026-27/01" [(ngModel)]="eoiRefNo" (keyup.enter)="search()" />
        </label>
        <label class="flex flex-col gap-1 min-w-[220px]">
          <span class="font-semibold text-slate-700">Order No., scheme or agency</span>
          <input appInput size="sm" placeholder="Search" [(ngModel)]="text" (keyup.enter)="search()" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-semibold text-slate-700">Released from</span>
          <input appInput size="sm" type="date" [(ngModel)]="from" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="font-semibold text-slate-700">to</span>
          <input appInput size="sm" type="date" [(ngModel)]="to" />
        </label>
        <button appButton size="sm" [disabled]="loading()" (click)="search()">
          <app-icon name="search" size="sm" />
          <span>Search</span>
        </button>
        @if (eoiRefNo || text || from || to) {
          <button appButton variant="ghost" size="sm" (click)="reset()">Clear</button>
        }
        <span class="ml-auto text-slate-500">{{ total() }} published order(s)</span>
      </div>
    </app-list-page>

    <ng-template #eoiTemplate let-item>
      <span class="block font-semibold text-slate-900 tabular-nums">{{ item.eoiRefNo }}</span>
      <span class="block text-[11px] text-slate-500">{{ item.schemeName }} · FY {{ item.financialYear }}</span>
    </ng-template>
    <ng-template #orderTemplate let-item>
      <span class="block tabular-nums">{{ item.orderNo }}</span>
      <span class="block text-[11px] text-slate-500">
        Revision {{ item.revisionNo ?? '-' }}{{ item.supersedesOrderNo ? ' · replaces ' + item.supersedesOrderNo : '' }}
      </span>
    </ng-template>
    <ng-template #releasedTemplate let-item>
      <span class="block tabular-nums">{{ dateTime(item.publishedAt) }}</span>
      <span class="block text-[11px] text-slate-500">E-signed by {{ item.signedByName || '-' }}</span>
    </ng-template>
    <ng-template #actionsTemplate let-item>
      <div class="flex items-center justify-center gap-0.5">
        <button appButton variant="ghost" size="sm" iconOnly title="Download the signed order" aria-label="Download the signed order" [disabled]="busy()" (click)="download(item.id, item.orderNo)">
          <app-icon name="download" size="sm" />
        </button>
        <button appButton variant="ghost" size="sm" iconOnly title="View the signed order" aria-label="View the signed order" [disabled]="busy()" (click)="view(item.id)">
          <app-icon name="eye" size="sm" />
        </button>
        <button appButton variant="ghost" size="sm" iconOnly title="History of this EOI's sanction orders" aria-label="History of this EOI's sanction orders" [disabled]="busy()" (click)="openHistory(item.eoiRefNo)">
          <app-icon name="clock" size="sm" />
        </button>
      </div>
    </ng-template>

    @if (history() || historyError()) {
      <app-modal [title]="'Sanction orders of EOI ' + (history()?.eoiRefNo ?? '')" [subtitle]="history()?.schemeName ?? ''" size="lg" [scrollBody]="true" (close)="closeHistory()">
        @if (historyError()) {
          <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">{{ historyError() }}</p>
        }
        @if (history(); as h) {
          <ol class="m-0 p-0 list-none divide-y divide-slate-100 text-xs">
            @for (o of h.orders; track o.id) {
              <li class="py-2.5 flex items-start justify-between gap-3">
                <div class="min-w-0 space-y-0.5">
                  <span class="block font-semibold text-slate-900 tabular-nums">
                    {{ o.orderNo || 'No number (not signed)' }}{{ o.revisionNo ? ' · revision ' + o.revisionNo : '' }}
                  </span>
                  <span class="block text-[11px] text-slate-500">
                    Opened {{ dateTime(o.preparedAt) }} by {{ o.preparedBy }} · {{ count(o.agencies) }} agencies · target {{ count(o.totalTarget) }}{{ o.templateVersion ? ' · template v' + o.templateVersion : '' }}
                  </span>
                  @if (o.signedAt) { <span class="block text-[11px] text-slate-600">E-signed {{ dateTime(o.signedAt) }} by {{ o.signedByName }}</span> }
                  @if (o.publishedAt) { <span class="block text-[11px] text-slate-600">Released {{ dateTime(o.publishedAt) }}</span> }
                  @if (o.cancelledAt) { <span class="block text-[11px] text-slate-600">Cancelled {{ dateTime(o.cancelledAt) }}: {{ o.cancelReason }}</span> }
                  @if (o.discardedAt) { <span class="block text-[11px] text-slate-600">Discarded {{ dateTime(o.discardedAt) }} (draft, never issued)</span> }
                  @if (o.supersedesOrderNo) { <span class="block text-[11px] text-slate-600">Replaces {{ o.supersedesOrderNo }}</span> }
                  @if (o.supersededByOrderNo) { <span class="block text-[11px] text-slate-600">Replaced by {{ o.supersededByOrderNo }}</span> }
                  @if (o.changes) {
                    @for (line of summary(o.changes); track $index) { <span class="block text-[11px] text-slate-700">{{ line }}</span> }
                  }
                  @if (o.snapshotHash) { <span class="block text-[11px] text-slate-500 tabular-nums">Record fingerprint {{ o.snapshotHash.slice(0, 16) }}…</span> }
                </div>
                <div class="flex flex-col items-end gap-1 shrink-0">
                  <app-status-badge [variant]="variant[o.status]">{{ o.status }}</app-status-badge>
                  @if (o.downloadUrl) {
                    <button appButton variant="ghost" size="sm" [disabled]="busy()" (click)="download(o.id, o.orderNo)">
                      <app-icon name="download" size="sm" />
                      <span>Download</span>
                    </button>
                  }
                  <button appButton variant="ghost" size="sm" (click)="openOrder(o.id)">Open</button>
                </div>
              </li>
            } @empty {
              <li class="py-3 text-slate-500">This EOI has no sanction order yet.</li>
            }
          </ol>
        }
      </app-modal>
    }
  `
})
export class PublishedSanctionOrdersComponent implements OnInit {
  private readonly api = inject(SanctionOrdersService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly columns: TableColumn<PublishedSanctionOrder>[] = [
    { key: 'eoiRefNo', label: 'EOI', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'orderNo', label: 'Sanction Order', type: 'custom', cellClass: 'min-w-[200px]' },
    { key: 'agencies', label: 'Agencies', align: 'center', width: 'w-20' },
    { key: 'totalTarget', label: 'Target', align: 'right', width: 'w-24', format: v => formatCount(v) },
    { key: 'totalAmount', label: 'Amount (Rs.)', align: 'right', width: 'w-28', format: v => formatAmount(v) || '-' },
    { key: 'publishedAt', label: 'Released', type: 'custom', cellClass: 'min-w-[150px]' },
    { key: 'actions', label: 'Order', align: 'center', type: 'custom', width: 'w-28' }
  ];

  readonly orders = signal<PublishedSanctionOrder[]>([]);
  readonly total = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly history = signal<SanctionEoiHistory | null>(null);
  readonly historyError = signal('');
  protected readonly variant = SANCTION_STATUS_VARIANT;

  eoiRefNo = '';
  text = '';
  from = '';
  to = '';

  ngOnInit(): void {
    this.search();
  }

  search(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.published({ eoiRefNo: this.eoiRefNo.trim(), search: this.text.trim(), from: this.from, to: this.to, page: 1, pageSize: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: page => {
          this.orders.set(page.items);
          this.total.set(page.totalCount);
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.orders.set([]);
          this.total.set(0);
          this.loadError.set(errorText(e, 'The published sanction orders could not be loaded.'));
          this.loading.set(false);
        }
      });
  }

  reset(): void {
    this.eoiRefNo = this.text = this.from = this.to = '';
    this.search();
  }

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  protected count(v: number): string {
    return formatCount(v);
  }

  protected summary(changes: NonNullable<SanctionEoiHistory['orders'][number]['changes']>): string[] {
    return changeSummary(changes);
  }

  download(id: number, orderNo: string | null): void {
    this.busy.set(true);
    this.api.signedPdf(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = sanctionFileName(orderNo);
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => this.busy.set(false)
    });
  }

  view(id: number): void {
    this.busy.set(true);
    this.api.signedPdf(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => this.busy.set(false)
    });
  }

  openHistory(eoiRefNo: string): void {
    this.historyError.set('');
    this.api.history(eoiRefNo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: h => this.history.set(h),
      error: (e: unknown) => this.historyError.set(errorText(e, 'The history could not be loaded.'))
    });
  }

  closeHistory(): void {
    this.history.set(null);
    this.historyError.set('');
  }

  openOrder(id: number): void {
    this.closeHistory();
    void this.router.navigate(['/admin/sanction-orders', id]);
  }

  back(): void {
    void this.router.navigate(['/admin/sanction-orders']);
  }
}
