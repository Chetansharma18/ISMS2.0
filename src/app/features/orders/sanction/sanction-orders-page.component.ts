import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  StatusBadgeComponent,
  StatusFilterOption,
  TableColumn
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { HttpService } from '../../../core/http/http.service';
import { TableAccessService } from '../../../core/permissions/table-access.service';
import { NotificationService } from '../../../core/services/notification.service';
import { formatNumber, itemsOf, openBlob } from '../order-api';
import { MySanctionOrder, SANCTION_STATUS_BADGE, SanctionEligibility, SanctionListItem } from './sanction.models';
import { SanctionService } from './sanction.service';

/**
 * Sanction orders, from `/api/sanction-orders`:
 * - department (`/admin/sanction-orders`): every order; "Open Sanction Order" checks the EOI's eligibility (results
 *   final: the appeal period of the latest result round over, no open appeal, no supplementary order waiting) and opens it;
 * - agency (`/tp/sanction-orders`, route data viewOnly): its released orders with its own lines (`/api/my/sanction-orders`).
 */
@Component({
  selector: 'app-sanction-orders-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ActionModalComponent, ButtonComponent, DropdownComponent, IconComponent, InputDirective, ListPageComponent, StatusBadgeComponent],
  template: `
    @if (viewOnly) {
      <app-list-page
        title="Sanction Orders"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Sanction Orders' }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search order no., EOI ref no., scheme..."
        [columns]="myColumns"
        [data]="myRows()"
        [loading]="loading()"
        itemUnit="orders"
        [emptyMessage]="loadError() || 'No sanction order has been released to you yet.'"
        [customTemplates]="{ lines: myLinesTpl, publishedAt: myDateTpl, action: myActionTpl }"
      />
    } @else {
      <app-list-page
        title="Sanction Orders"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'EOI Management' }, { label: 'Sanction Orders' }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search order no., EOI ref no., scheme..."
        [showStatusFilter]="true"
        [statusOptions]="statusOptions"
        [(status)]="status"
        [columns]="columns"
        [data]="rows()"
        [loading]="loading()"
        itemUnit="orders"
        [emptyMessage]="loadError() || 'No sanction orders yet.'"
        [customTemplates]="{ status: statusTpl, preparedAt: dateTpl, totalTarget: targetTpl, action: actionTpl }"
      >
        @if (canOpen()) {
          <button headerActions appButton size="sm" type="button" (click)="openDialog()">
            <app-icon name="plus" size="sm" />
            <span>Open Sanction Order</span>
          </button>
        }
      </app-list-page>
    }

    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row.status)">{{ row.status }}</app-status-badge>
    </ng-template>
    <ng-template #dateTpl let-row>
      <span class="whitespace-nowrap text-[12.5px]">{{ row.preparedAt | date: 'dd/MM/yyyy' }}</span>
    </ng-template>
    <ng-template #targetTpl let-row>
      <span class="tabular-nums">{{ num(row.totalTarget) }}</span>
    </ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open order" (click)="view(row)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>

    <ng-template #myLinesTpl let-row>
      <div class="text-[12px] leading-snug space-y-0.5">
        @for (line of row.lines; track $index) {
          <div>{{ line.districtName || '-' }} · {{ line.sectors.join(', ') || '-' }} · <span class="tabular-nums">{{ num(line.target ?? 0) }}</span></div>
        }
      </div>
    </ng-template>
    <ng-template #myDateTpl let-row>
      <span class="whitespace-nowrap text-[12.5px]">{{ row.publishedAt | date: 'dd/MM/yyyy' }}</span>
    </ng-template>
    <ng-template #myActionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Download" aria-label="Download order" (click)="downloadMine(row)">
        <app-icon name="download" size="sm" />
      </button>
    </ng-template>

    <!-- Open a new sanction order: the EOI and whether its results are final -->
    <app-action-modal
      [isOpen]="dialogOpen()"
      title="Open Sanction Order"
      description="An EOI gets its sanction order once its results are final."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Open Order"
      [primaryLoading]="busy()"
      [disablePrimary]="busy() || !eligibility()?.canOpen"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[560px]"
      (primaryAction)="openOrder()"
      (secondaryAction)="dialogOpen.set(false)"
      (close)="dialogOpen.set(false)"
    >
      <div class="mt-4 space-y-4 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="sanction-eoi">EOI Reference No.*</label>
          @if (eoiOptions().length > 0) {
            <app-dropdown inputId="sanction-eoi" [searchable]="true" [options]="eoiOptions()" [value]="eoiRefNo" (valueChange)="pickEoi($event)" placeholder="Select EOI" />
          } @else {
            <div class="flex gap-2">
              <input appInput id="sanction-eoi" class="flex-1" [(ngModel)]="eoiRefNo" placeholder="RSLDC/EOI/..." />
              <button appButton variant="outline" size="md" type="button" [disabled]="!eoiRefNo.trim() || checking()" (click)="check()">Check</button>
            </div>
          }
        </div>
        @if (checking()) {
          <p class="text-slate-500">Checking the EOI's results...</p>
        } @else if (eligibility(); as e) {
          @if (e.canOpen) {
            <p class="text-emerald-700">The results are final: {{ e.approvedCount }} approved agencies go on the order.</p>
          } @else if (e.existingOrderId) {
            <p class="text-slate-700">This EOI already has a sanction order ({{ e.existingStatus }}).
              <button appButton variant="ghost" size="sm" type="button" (click)="goTo(e.existingOrderId)">Open it</button>
            </p>
          } @else {
            <ul class="pl-5 list-disc text-rose-700 space-y-1">
              @for (r of e.reasons; track $index) { <li>{{ r }}</li> }
            </ul>
          }
          @if (e.blockingAppeals.length > 0) {
            <div class="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1">
              <p class="text-xs font-semibold text-amber-900">Open appeals</p>
              @for (a of e.blockingAppeals; track a.appealId) {
                <p class="text-xs text-amber-900">
                  {{ a.applicationNo }} · {{ a.agencyName }}: waiting on the {{ waitingOn(a.waitingOn) }} for {{ a.waitingDays }} day(s){{ a.overdue ? ' (overdue)' : '' }}
                </p>
              }
            </div>
          }
          @for (w of e.warnings; track $index) {
            <p class="text-xs text-amber-700">{{ w }}</p>
          }
        }
        @if (dialogError()) {
          <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p>
        }
      </div>
    </app-action-modal>
  `
})
export class SanctionOrdersPageComponent {
  private readonly service = inject(SanctionService);
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** `/tp/sanction-orders`: the agency's own released orders. */
  readonly viewOnly = inject(ActivatedRoute).snapshot.data['viewOnly'] === true;

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly orders = signal<SanctionListItem[]>([]);
  readonly mine = signal<MySanctionOrder[]>([]);
  readonly searchQuery = signal('');
  readonly status = signal('ALL');
  readonly statusOptions: StatusFilterOption[] = [
    { value: 'ALL', label: 'All Status' },
    ...['Draft', 'Signed', 'Released', 'Cancelled', 'Discarded'].map(s => ({ value: s, label: s }))
  ];

  /** POST on EoiSanctionOrders opens an order (the backend checks it again). */
  readonly canOpen = computed(() => this.tableAccess.can('EoiSanctionOrders', 'POST'));

  readonly columns: TableColumn<SanctionListItem>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'orderNo', label: 'Order No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'financialYear', label: 'Financial Year', align: 'center' },
    { key: 'companies', label: 'Agencies', align: 'center' },
    { key: 'totalTarget', label: 'Total Target', type: 'custom', align: 'right' },
    { key: 'preparedAt', label: 'Prepared On', type: 'custom', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly myColumns: TableColumn<MySanctionOrder>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'orderNo', label: 'Order No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'financialYear', label: 'Financial Year', align: 'center' },
    { key: 'lines', label: 'District · Sector · Target', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'publishedAt', label: 'Released On', type: 'custom', align: 'center' },
    { key: 'action', label: 'Order', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly rows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.status();
    return this.orders()
      .filter(o => status === 'ALL' || o.status === status)
      .filter(o => !q || [o.orderNo ?? '', o.eoiRefNo, o.schemeName].some(v => v.toLowerCase().includes(q)))
      .map((o, i) => ({ ...o, sNo: i + 1 }));
  });

  readonly myRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.mine()
      .filter(o => !q || [o.orderNo, o.eoiRefNo, o.schemeName].some(v => (v ?? '').toLowerCase().includes(q)))
      .map((o, i) => ({ ...o, sNo: i + 1 }));
  });

  // ---- open dialog
  readonly dialogOpen = signal(false);
  readonly busy = signal(false);
  readonly checking = signal(false);
  readonly dialogError = signal('');
  readonly eligibility = signal<SanctionEligibility | null>(null);
  readonly eoiOptions = signal<{ value: string; label: string }[]>([]);
  eoiRefNo = '';

  constructor() {
    this.load();
  }

  num(value: number): string {
    return formatNumber(value);
  }

  badge(status: string) {
    return SANCTION_STATUS_BADGE[status] ?? 'neutral';
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const done = () => this.loading.set(false);
    const fail = (err: unknown) => {
      this.loadError.set(err instanceof ApiError ? err.message : 'The sanction orders could not be loaded.');
      done();
    };
    if (this.viewOnly) {
      this.service.mine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: list => (this.mine.set(list), done()), error: fail });
    } else {
      this.service.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: list => (this.orders.set(list), done()), error: fail });
    }
  }

  view(row: SanctionListItem): void {
    this.goTo(row.id);
  }

  goTo(id: number): void {
    this.dialogOpen.set(false);
    void this.router.navigate(['/admin/sanction-orders', id]);
  }

  downloadMine(row: MySanctionOrder): void {
    this.service.mySignedPdf(row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  openDialog(): void {
    this.eoiRefNo = '';
    this.eligibility.set(null);
    this.dialogError.set('');
    this.dialogOpen.set(true);
    if (this.eoiOptions().length === 0 && this.tableAccess.can('EoiNotices', 'GET')) {
      // The EOIs to choose from (configuration list); without that permission the Ref No. is typed in.
      this.http
        .call<unknown>(API_ENDPOINTS.EOI_CONFIG.LIST, { params: { page: 1, pageSize: 100 }, flags: { skipErrorToast: true } })
        .pipe(
          map(r => itemsOf<{ refNo?: string; schemeName?: string }>(r)),
          catchError(() => of([])),
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe(list =>
          this.eoiOptions.set(list.filter(e => e.refNo).map(e => ({ value: e.refNo!, label: `${e.refNo}${e.schemeName ? ' · ' + e.schemeName : ''}` })))
        );
    }
  }

  pickEoi(refNo: string): void {
    this.eoiRefNo = refNo;
    this.check();
  }

  check(): void {
    const ref = this.eoiRefNo.trim();
    if (!ref) return;
    this.checking.set(true);
    this.dialogError.set('');
    this.eligibility.set(null);
    this.service
      .eligibility(ref)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: e => {
          this.eligibility.set(e);
          this.checking.set(false);
        },
        error: (err: unknown) => {
          this.checking.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The EOI could not be checked.');
        }
      });
  }

  openOrder(): void {
    const ref = this.eoiRefNo.trim();
    if (!ref || this.busy()) return;
    this.busy.set(true);
    this.service
      .open(ref)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: order => {
          this.busy.set(false);
          this.notifications.success('Sanction order opened.');
          this.goTo(order.id);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The order could not be opened.');
        }
      });
  }

  /** Who an open appeal waits on (the hearing itself is offline). */
  waitingOn(code: string): string {
    return code === 'AppealAuthority' ? 'Appeal Authority' : code === 'CommitteeApprover' ? 'committee decision' : code === 'SupplementaryOrder' ? 'supplementary order' : code;
  }
}
