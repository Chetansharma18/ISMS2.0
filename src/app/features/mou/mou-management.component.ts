import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  BadgeVariant,
  ButtonComponent,
  FilterTab,
  FilterTabsComponent,
  IconComponent,
  ListPageComponent,
  StatusBadgeComponent,
  TableColumn,
  openBlob
} from '../../shared';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import { SanctionReasonModalComponent } from '../sanction-orders/components/sanction-reason-modal.component';
import { formatDateTime } from '../sanction-orders/sanction-orders.util';
import { MouApiService } from './mou-api.service';
import type { MouEoi, MouItem, MouList, MouStatus } from './mou.models';
import { MOU_STATUS_BADGE } from './mou.util';

type StatusFilter = 'All' | MouStatus;

/**
 * MoU Management. Without `?eoiRefNo=`: the EOIs whose sanction order is released, with how many agencies have
 * uploaded, been accepted or returned. With it: every agency of that EOI, its uploaded scan, and Accept / Reject.
 * Accepting creates the company's first IPA draft.
 */
@Component({
  selector: 'app-mou-management',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ListPageComponent, ButtonComponent, IconComponent, FilterTabsComponent, StatusBadgeComponent, ActionModalComponent, SanctionReasonModalComponent],
  template: `
    @if (!eoiRefNo()) {
      <app-list-page
        title="MoU Management"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'MoU Management' }]"
        [(searchQuery)]="search"
        searchPlaceholder="Search EOI Ref No. or scheme..."
        [columns]="eoiColumns"
        [data]="filteredEois()"
        [loading]="loading()"
        itemUnit="EOIs"
        [emptyMessage]="error() || 'No sanction order has been released yet.'"
        [customTemplates]="{ eoiRefNo: eoiRefTemplate, progress: progressTemplate, text: textTemplate, action: eoiActionTemplate }"
      />
    } @else {
      <app-list-page
        [title]="'MoU · ' + eoiRefNo()"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'MoU Management', url: '/admin/mou' }, { label: eoiRefNo() }]"
        [(searchQuery)]="search"
        searchPlaceholder="Search agency or application ID..."
        [columns]="itemColumns"
        [data]="filteredItems()"
        [loading]="loading()"
        itemUnit="agencies"
        [emptyMessage]="error() || 'No agency is on this sanction order.'"
        [customTemplates]="{ agency: agencyTemplate, status: statusTemplate, upload: uploadTemplate, action: itemActionTemplate }"
      >
        <button headerActions appButton variant="outline" size="sm" (click)="backToEois()">
          <app-icon name="back" size="sm" />
          <span>All EOIs</span>
        </button>
        <button headerActions appButton variant="outline" size="sm" [disabled]="!canText()" (click)="openText(eoiRefNo())">
          <app-icon name="edit" size="sm" />
          <span>MoU Text</span>
        </button>
        <div beforeTable class="space-y-2">
          @if (list(); as l) {
            <p class="m-0 text-xs text-slate-600">
              {{ l.eoi.schemeName }} · Sanction Order {{ l.eoi.sanctionOrderNo }} ·
              @if (l.eoi.publishedVersion) { MoU text version {{ l.eoi.publishedVersion }} published } @else { <span class="text-amber-700">MoU text not published yet</span> }
            </p>
          }
          <app-filter-tabs [options]="tabs()" [value]="status()" (valueChange)="status.set($event)" ariaLabel="MoU status" />
        </div>
      </app-list-page>
    }

    <ng-template #eoiRefTemplate let-row>
      <span class="block font-semibold text-slate-900 tabular-nums">{{ row.eoiRefNo }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.schemeName }}</span>
    </ng-template>
    <ng-template #progressTemplate let-row>
      <span class="text-xs text-slate-700 tabular-nums">
        {{ row.accepted }} accepted · {{ row.uploaded }} to check · {{ row.rejected }} returned · {{ row.pending }} pending
        @if (row.withdrawn) { · {{ row.withdrawn }} withdrawn }
      </span>
    </ng-template>
    <ng-template #textTemplate let-row>
      @if (row.publishedVersion) {
        <span class="text-xs">Version {{ row.publishedVersion }}{{ row.latestVersion > row.publishedVersion ? ' (newer draft saved)' : '' }}</span>
      } @else {
        <span class="text-xs text-amber-700">{{ row.latestVersion ? 'Saved, not published' : 'Not prepared' }}</span>
      }
    </ng-template>
    <ng-template #eoiActionTemplate let-row>
      <div class="flex items-center justify-center gap-2">
        @if (canText()) { <button appButton variant="outline" size="sm" (click)="openText(row.eoiRefNo)">MoU Text</button> }
        @if (canMous()) { <button appButton size="sm" (click)="openEoi(row.eoiRefNo)">Agencies</button> }
      </div>
    </ng-template>

    <ng-template #agencyTemplate let-row>
      <span class="block text-slate-900">{{ row.agencyName }}</span>
      <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.applicationNo }} · target {{ row.sanctionedTarget }}</span>
    </ng-template>
    <ng-template #statusTemplate let-row>
      <app-status-badge [variant]="badgeOf(row.status)">{{ row.withdrawn ? 'Withdrawn' : row.status }}</app-status-badge>
      @if (row.rejectReason && row.status === 'Rejected') { <span class="block text-[11px] text-rose-700 mt-1">{{ row.rejectReason }}</span> }
    </ng-template>
    <ng-template #uploadTemplate let-row>
      @if (row.uploads) {
        <span class="block text-xs tabular-nums">{{ dateTime(row.lastUploadedAt) }}</span>
        <span class="block text-[11px] text-slate-500">Upload {{ row.uploads }} · text v{{ row.templateVersion || '-' }}</span>
      } @else {
        <span class="text-slate-400">-</span>
      }
    </ng-template>
    <ng-template #itemActionTemplate let-row>
      <div class="flex items-center justify-center gap-1.5">
        @if (row.uploads) {
          <button appButton variant="ghost" size="sm" iconOnly title="View the uploaded MoU" aria-label="View the uploaded MoU" [disabled]="busy()" (click)="viewScan(row)">
            <app-icon name="eye" size="sm" />
          </button>
        }
        @if (row.actions.includes('accept')) {
          <button appButton size="sm" [disabled]="busy()" (click)="toAccept.set(row)">Accept</button>
          <button appButton variant="danger" size="sm" [disabled]="busy()" (click)="toReject.set(row)">Reject</button>
        }
        @if (row.ipaId) {
          <button appButton variant="outline" size="sm" (click)="openIpa(row)">IPA</button>
        }
      </div>
    </ng-template>

    <app-action-modal
      [isOpen]="!!toAccept()"
      title="Accept MoU"
      [description]="toAccept() ? 'Accept the signed MoU of ' + toAccept()!.agencyName + '? Its first In-Principal Approval draft is created now.' : ''"
      primaryLabel="Accept"
      [primaryLoading]="busy()"
      [showCloseButton]="true"
      (primaryAction)="accept()"
      (secondaryAction)="toAccept.set(null)"
      (close)="toAccept.set(null)"
    />
    @if (toReject(); as r) {
      <app-sanction-reason-modal
        [title]="'Return the MoU of ' + r.agencyName"
        subtitle="The agency is told the reason and uploads a corrected signed MoU."
        confirmLabel="Reject"
        [danger]="true"
        [busy]="busy()"
        [error]="dialogError()"
        (confirm)="reject(r, $event)"
        (close)="toReject.set(null)"
      />
    }
  `
})
export class MouManagementComponent {
  private readonly api = inject(MouApiService);
  private readonly access = inject(TableAccessService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected badgeOf(status: MouStatus): BadgeVariant {
    return MOU_STATUS_BADGE[status];
  }
  readonly eoiRefNo = toSignal(this.route.queryParamMap.pipe(map(q => q.get('eoiRefNo') ?? '')), { initialValue: '' });
  readonly search = signal('');
  readonly status = signal<StatusFilter>('All');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dialogError = signal('');
  readonly eois = signal<MouEoi[]>([]);
  readonly list = signal<MouList | null>(null);
  readonly toAccept = signal<MouItem | null>(null);
  readonly toReject = signal<MouItem | null>(null);
  /** Role permissions: the MoUs (Mou) and the MoU text (MouTemplates, or Mou to read it). */
  readonly canMous = computed(() => this.access.can('Mou', 'GET'));
  readonly canText = computed(() => this.access.can('MouTemplates', 'GET') || this.canMous());

  readonly eoiColumns: TableColumn<MouEoi>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'eoiRefNo', label: 'EOI Ref No. & Scheme', type: 'custom', width: 'min-w-[240px]' },
    { key: 'sanctionOrderNo', label: 'Sanction Order', cellClass: 'tabular-nums text-xs' },
    { key: 'agencies', label: 'Agencies', align: 'center' },
    { key: 'progress', label: 'MoUs', type: 'custom', width: 'min-w-[220px]' },
    { key: 'text', label: 'MoU Text', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[200px]' }
  ];

  readonly itemColumns: TableColumn<MouItem>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'agency', label: 'Agency', type: 'custom', width: 'min-w-[220px]' },
    { key: 'status', label: 'Status', type: 'custom', width: 'min-w-[140px]' },
    { key: 'upload', label: 'Last Upload', type: 'custom' },
    { key: 'reviewedAt', label: 'Reviewed', format: (v, row) => (v ? `${formatDateTime(v)} · ${row.reviewedBy}` : '-'), cellClass: 'text-xs' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[220px]' }
  ];

  readonly filteredEois = computed(() => {
    const q = this.search().trim().toLowerCase();
    return q ? this.eois().filter(e => [e.eoiRefNo, e.schemeName, e.sanctionOrderNo].some(v => v.toLowerCase().includes(q))) : this.eois();
  });

  readonly filteredItems = computed(() => {
    const q = this.search().trim().toLowerCase();
    const s = this.status();
    return (this.list()?.items ?? []).filter(i =>
      (s === 'All' || i.status === s) && (!q || i.agencyName.toLowerCase().includes(q) || i.applicationNo.toLowerCase().includes(q)));
  });

  readonly tabs = computed<FilterTab<StatusFilter>[]>(() => {
    const items = this.list()?.items ?? [];
    const count = (s: MouStatus) => items.filter(i => i.status === s).length;
    return [
      { id: 'All', label: 'All', count: items.length },
      { id: 'Uploaded', label: 'To Check', count: count('Uploaded') },
      { id: 'Accepted', label: 'Accepted', count: count('Accepted') },
      { id: 'Rejected', label: 'Returned', count: count('Rejected') },
      { id: 'Pending', label: 'Pending', count: count('Pending') }
    ];
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  openEoi(eoiRefNo: string): void {
    this.search.set('');
    void this.router.navigate(['/admin/mou'], { queryParams: { eoiRefNo } });
  }

  backToEois(): void {
    this.search.set('');
    void this.router.navigate(['/admin/mou']);
  }

  openText(eoiRefNo: string): void {
    void this.router.navigate(['/admin/mou-template'], { queryParams: { eoiRefNo } });
  }

  openIpa(item: MouItem): void {
    void this.router.navigate(['/admin/ipa/edit', item.ipaId]);
  }

  viewScan(item: MouItem): void {
    if (!item.id) return;
    this.busy.set(true);
    this.api.file(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        openBlob(blob);
      },
      error: () => this.busy.set(false)
    });
  }

  accept(): void {
    const item = this.toAccept();
    if (!item) return;
    this.busy.set(true);
    this.api.accept(item).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toAccept.set(null);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.toAccept.set(null);
        this.error.set(errorText(e, 'The MoU could not be accepted.'));
      }
    });
  }

  reject(item: MouItem, reason: string): void {
    this.busy.set(true);
    this.dialogError.set('');
    this.api.reject(item, reason).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toReject.set(null);
        this.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.dialogError.set(errorText(e, 'The MoU could not be returned.'));
      }
    });
  }

  private load(): void {
    const ref = this.route.snapshot.queryParamMap.get('eoiRefNo') ?? '';
    this.loading.set(true);
    this.error.set('');
    if (!ref) {
      this.api.eois().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => {
          this.eois.set(list);
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.error.set(errorText(e, 'The EOIs could not be loaded.'));
          this.loading.set(false);
        }
      });
      return;
    }
    this.api.list(ref).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.list.set(list);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.list.set(null);
        this.error.set(errorText(e, 'The MoUs could not be loaded.'));
        this.loading.set(false);
      }
    });
  }
}
