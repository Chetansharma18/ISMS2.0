import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { HttpService } from '../../core/http/http.service';
import { NotificationService } from '../../core/services/notification.service';
import { OrderEsignModalComponent } from '../eoi/components/generate-empanelment-order-modal/order-esign-modal.component';
import { ResultOrdersService } from '../eoi/components/generate-empanelment-order-modal/result-orders.service';
import { ORDER_TITLE, PublishResultDto, ReadinessDto } from '../eoi/components/generate-empanelment-order-modal/result-orders.util';
import type { EoiReviewNotice } from '../eoi/pages/department-eoi-view/department-eoi-view.util';
import {
  ButtonComponent,
  FilterTab,
  FilterTabsComponent,
  IconComponent,
  ListPageComponent,
  StatusBadgeComponent,
  TableColumn
} from '../../shared';
import {
  ResultsFilter,
  ResultsOrderLink,
  ResultsRow,
  filterResultsRows,
  needsReadiness,
  noticesFrom,
  resultsBadge,
  toResultsRow
} from './eoi-results-publish.util';

const QUIET = { skipErrorToast: true };

/**
 * EOI Results Publish (the EoiResultsPublish permission): every EOI with where its results stand. Once all of an
 * EOI's orders are e-signed, a results publisher publishes them here with an OTP to their own mobile; the e-signed
 * PDFs then download to their device and are posted on the News page. Published EOIs keep links to their orders.
 */
@Component({
  selector: 'app-eoi-results-publish',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, FilterTabsComponent, IconComponent, ListPageComponent, OrderEsignModalComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="EOI Results Publish"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'EOI Results Publish' }]"
      searchPlaceholder="Search Ref No, Scheme, Status..."
      [(searchQuery)]="query"
      [columns]="columns"
      [data]="filtered()"
      itemUnit="EOIs"
      [emptyMessage]="loading() ? 'Loading EOIs...' : 'No EOIs found'"
      [customTemplates]="{ eoi: eoiCell, state: stateCell, orders: ordersCell, action: actionCell }"
    >
      <button headerActions appButton variant="outline" size="sm" type="button" [disabled]="loading()" (click)="load()">
        <app-icon name="refresh" size="sm" />
        <span>Refresh</span>
      </button>
      <div beforeTable class="flex flex-col gap-3">
        <app-filter-tabs [options]="tabs()" [(value)]="filter" ariaLabel="Result status" />
        @if (loadError()) {
          <p class="m-0 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700" role="alert">{{ loadError() }}</p>
        }
      </div>
    </app-list-page>

    <ng-template #eoiCell let-row>
      <div class="text-[13px] text-slate-800 leading-snug">{{ row.scheme }}</div>
      <div class="text-[11px] tabular-nums text-slate-500 mt-0.5">Ref: {{ row.refNo }}</div>
    </ng-template>

    <ng-template #stateCell let-row>
      <div class="flex flex-col items-center gap-1">
        <app-status-badge [variant]="badge(row.state)">{{ row.stateLabel }}</app-status-badge>
        <span class="text-[11px] text-slate-500 leading-snug max-w-[240px]">{{ row.detail }}</span>
      </div>
    </ng-template>

    <ng-template #ordersCell let-row>
      @if (row.orders.length) {
        <div class="flex flex-col items-center gap-1.5">
          @for (o of row.orders; track o.orderId) {
            <button appButton variant="outline" size="sm" type="button" [title]="'View the e-signed ' + o.title" (click)="viewOrder(row, o)">
              <app-icon name="document" size="sm" />
              <span>{{ o.type }} Order</span>
            </button>
          }
        </div>
      } @else {
        <span class="text-slate-400">-</span>
      }
    </ng-template>

    <ng-template #actionCell let-row>
      @if (row.canPublish) {
        <button appButton size="sm" type="button" (click)="publishing.set(row)">
          <app-icon name="check-circle" size="sm" />
          <span>Publish Results</span>
        </button>
      } @else if (row.state === 'published') {
        <span class="text-[11px] text-slate-500">Released to applicants</span>
      } @else {
        <span class="text-slate-400">-</span>
      }
    </ng-template>

    @if (publishing(); as row) {
      <app-order-esign-modal
        [eoiId]="row.id"
        [orderNames]="orderNames(row)"
        (published)="onPublished(row, $event)"
        (close)="publishing.set(null)"
      />
    }
  `
})
export class EoiResultsPublishComponent implements OnInit {
  private readonly http = inject(HttpService);
  private readonly orders = inject(ResultOrdersService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly query = signal('');
  readonly filter = signal<ResultsFilter>('all');
  private readonly rows = signal<ResultsRow[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  /** The EOI whose publish OTP dialog is open. */
  readonly publishing = signal<ResultsRow | null>(null);

  readonly columns: TableColumn<ResultsRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16' },
    { key: 'eoi', label: 'EOI Ref No. & Scheme Name', type: 'custom' },
    { key: 'closing', label: 'Date of Closing', align: 'center', cellClass: 'whitespace-nowrap text-slate-700' },
    { key: 'responses', label: 'Responses', type: 'number', align: 'center', width: 'w-24' },
    { key: 'state', label: 'Result Status', type: 'custom', align: 'center' },
    { key: 'orders', label: 'E-Signed Orders', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-44' }
  ];

  readonly tabs = computed<FilterTab<ResultsFilter>[]>(() => {
    const rows = this.rows();
    const count = (state: ResultsFilter) => rows.filter(r => r.state === state).length;
    return [
      { id: 'all', label: 'All', count: rows.length },
      { id: 'ready', label: 'Ready to Publish', count: count('ready') },
      { id: 'published', label: 'Published', count: count('published') },
      { id: 'pending', label: 'Orders Pending', count: count('pending') }
    ];
  });

  readonly filtered = computed(() => filterResultsRows(this.rows(), this.query(), this.filter()));

  protected badge = resultsBadge;

  ngOnInit(): void {
    this.load();
  }

  /** The EOIs (GET /api/eoi/responses), then the readiness of each one that can have results. */
  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.http
      .call<unknown>(API_ENDPOINTS.EOI_RESPONSES.LIST, { params: { page: 1, pageSize: 100 }, flags: QUIET })
      .pipe(
        map(noticesFrom),
        switchMap(notices => this.withReadiness(notices)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: rows => {
          this.rows.set(rows);
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.rows.set([]);
          this.loading.set(false);
          this.loadError.set(e instanceof ApiError ? e.message : 'The EOIs could not be loaded. Please try again.');
        }
      });
  }

  private withReadiness(notices: EoiReviewNotice[]): Observable<ResultsRow[]> {
    if (notices.length === 0) return of([]);
    return forkJoin(
      notices.map(n =>
        needsReadiness(n)
          ? this.orders.readiness(n.eoiId).pipe(catchError(() => of<ReadinessDto | null>(null)))
          : of<ReadinessDto | null>(null)
      )
    ).pipe(map(all => notices.map((n, i) => toResultsRow(n, all[i], i))));
  }

  orderNames(row: ResultsRow): string {
    const titles = row.orders.map(o => o.title);
    return titles.length ? titles.join(' and ') : 'result orders';
  }

  viewOrder(row: ResultsRow, order: ResultsOrderLink): void {
    this.orders.openSignedPdf(row.id, order.orderId).subscribe({
      error: (e: unknown) => this.notifications.error(e instanceof ApiError ? e.message : 'The order could not be opened.')
    });
  }

  /** Published: the e-signed PDFs download to this device, and the list shows the new status. */
  onPublished(row: ResultsRow, result: PublishResultDto): void {
    this.publishing.set(null);
    this.notifications.success(
      `The results of ${row.refNo} are published${result.applicantsNotified ? `; ${result.applicantsNotified} applicant(s) notified` : ''}. The orders are on the News page.`
    );
    const released = result.orders?.length
      ? result.orders
      : row.orders.map(o => ({ id: o.orderId, type: o.type, orderNo: row.refNo }));
    for (const order of released) {
      this.orders.saveSignedPdf(row.id, order).subscribe({
        error: () => this.notifications.error(`The ${ORDER_TITLE[order.type] ?? 'order'} could not be downloaded. Use its button in the list.`)
      });
    }
    this.load();
  }
}
