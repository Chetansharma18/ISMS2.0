import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import {
  ButtonComponent,
  EmptyStateComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { OrderApi, formatNumber, itemsOf, linkOf } from '../../orders/order-api';
import { SDC_STATUS_BADGE, SdcSlot, SdcSlotEoi, statusLabel } from '../api/sdc-api.models';

type SlotRow = SdcSlot & { ipaNo: string; seqLabel: string; courseList: string };

/**
 * The company's SDCs (`/sdcs`, GET /api/my/sdc/slots): for each EOI, its published IPAs and every district + sector
 * slot of their course rows. One SDC per slot; "Register SDC" appears only when the backend offers it (`register`),
 * an SDC in Draft / Returned opens its form (`form`), any other opens read-only (`view`).
 */
@Component({
  selector: 'app-my-sdc-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header title="SDC Registration" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'SDC Registration' }]" />

      @if (loading()) {
        <app-skeleton shape="cards" [items]="3" label="Loading your SDC slots" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (eois().length === 0) {
        <app-empty-state title="No published IPA yet" description="SDCs are registered for the districts and sectors of a published In-Principal Approval." />
      } @else {
        <div class="space-y-5">
          @for (e of eois(); track e.eoiId) {
            <app-section-card [title]="e.eoiRefNo + ' · ' + e.schemeName">
              @if (e.withdrawn) {
                <p class="mb-3 text-xs font-medium text-amber-700">You withdrew from this EOI. Its SDCs can no longer be changed.</p>
              }
              <p class="mb-3 text-xs text-slate-600">Register one SDC for each district and sector of the IPA.</p>
              <app-table [columns]="columns" [data]="rowsOf(e)" itemUnit="slots"
                [customTemplates]="{ trainingTarget: targetTpl, courseList: coursesTpl, sdc: sdcTpl, action: actionTpl }" />
            </app-section-card>
          }
        </div>
      }
    </app-page-shell>

    <ng-template #targetTpl let-row><span class="tabular-nums">{{ num(row.trainingTarget) }}</span></ng-template>
    <ng-template #coursesTpl let-row><span class="text-[12px] leading-snug">{{ row.courseList }}</span></ng-template>
    <ng-template #sdcTpl let-row>
      @if (row.sdcStatus) {
        <div class="flex flex-col items-start gap-0.5">
          <app-status-badge [variant]="badge(row.sdcStatus)">{{ label(row.sdcStatus) }}</app-status-badge>
          @if (row.sdcCode) { <span class="text-[11px] text-slate-500 tabular-nums">{{ row.sdcCode }}</span> }
        </div>
      } @else {
        <span class="text-[12px] text-slate-400">Not registered</span>
      }
      @for (h of row.earlier; track h.sdcId) {
        <span class="block text-[11px] text-slate-400">Earlier: {{ h.sdcCode || 'SDC' }} · {{ label(h.status) }}</span>
      }
    </ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        @if (has(row, 'register')) {
          <button appButton size="sm" type="button" (click)="register(row)">Register SDC</button>
        }
        @if (has(row, 'form')) {
          <button appButton variant="outline" size="sm" type="button" (click)="edit(row)">
            {{ row.sdcStatus === 'Returned' ? 'Correct & Resubmit' : 'Continue' }}
          </button>
        }
        @if (has(row, 'view')) {
          <button appButton variant="ghost" size="sm" type="button" (click)="view(row)">View</button>
        }
      </div>
    </ng-template>
  `
})
export class MySdcPageComponent {
  private readonly api = inject(OrderApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly eois = signal<SdcSlotEoi[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');

  readonly columns: TableColumn<SlotRow>[] = [
    { key: 'seqLabel', label: 'IPA', cellClass: 'whitespace-nowrap' },
    { key: 'districtName', label: 'District' },
    { key: 'sectorName', label: 'Sector' },
    { key: 'courseList', label: 'Courses', type: 'custom', cellClass: 'min-w-[200px]' },
    { key: 'trainingTarget', label: 'Target', type: 'custom', align: 'right' },
    { key: 'sdc', label: 'SDC', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  constructor() {
    this.api.call<unknown>(API_ENDPOINTS.SDC_MY.SLOTS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.eois.set(itemsOf<SdcSlotEoi>(r));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(err instanceof ApiError ? err.message : 'Your SDC slots could not be loaded.');
      }
    });
  }

  rowsOf(e: SdcSlotEoi): SlotRow[] {
    return e.ipas.flatMap(ipa =>
      ipa.slots.map(s => ({
        ...s,
        ipaNo: ipa.ipaNo,
        seqLabel: ipa.seqLabel,
        courseList: s.courses.map(c => `${c.courseName ?? '-'} (${c.traineesPerBatch} x ${c.cycles})`).join(', ')
      }))
    );
  }

  has(row: SdcSlot, action: string): boolean {
    return linkOf(row.actions, action) !== null;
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

  register(row: SdcSlot): void {
    void this.router.navigate(['/sdcs/register'], { queryParams: { ipaId: row.ipaId, districtId: row.districtId, sectorId: row.sectorId } });
  }

  edit(row: SdcSlot): void {
    if (row.sdcId) void this.router.navigate(['/sdcs', row.sdcId, 'edit']);
  }

  view(row: SdcSlot): void {
    if (row.sdcId) void this.router.navigate(['/sdcs', row.sdcId]);
  }
}
