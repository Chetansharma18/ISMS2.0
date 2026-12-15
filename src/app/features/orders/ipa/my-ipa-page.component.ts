import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ButtonComponent, IconComponent, ListPageComponent, StatusBadgeComponent, TableColumn } from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { OrderApi, formatNumber, itemsOf, openBlob } from '../order-api';
import { IPA_STATUS_BADGE, MyIpa } from './ipa.models';

/** The company's published In-Principal Approvals (`/ipa`, `/api/my/ipa`) with their course rows and the signed PDF. */
@Component({
  selector: 'app-my-ipa-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonComponent, IconComponent, ListPageComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="In-Principal Approval (IPA)"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'IPA' }]"
      [(searchQuery)]="searchQuery"
      searchPlaceholder="Search IPA no., EOI ref no., scheme..."
      [columns]="columns"
      [data]="filtered()"
      [loading]="loading()"
      itemUnit="IPAs"
      [emptyMessage]="loadError() || 'No IPA has been issued to you yet.'"
      [customTemplates]="{ lines: linesTpl, totalTarget: targetTpl, publishedAt: dateTpl, status: statusTpl, action: actionTpl }"
    />

    <ng-template #linesTpl let-row>
      <div class="text-[12px] leading-snug space-y-0.5">
        @for (l of row.lines; track $index) {
          <div>{{ l.courseName || '-' }} ({{ l.courseCode || '-' }}) · {{ l.districtName || '-' }} · {{ l.traineesPerBatch }} x {{ l.cycles }}</div>
        }
      </div>
    </ng-template>
    <ng-template #targetTpl let-row><span class="tabular-nums">{{ num(row.totalTarget) }}</span></ng-template>
    <ng-template #dateTpl let-row>{{ (row.publishedAt | date: 'dd/MM/yyyy') || '-' }}</ng-template>
    <ng-template #statusTpl let-row><app-status-badge [variant]="badge(row.status)">{{ row.status }}</app-status-badge></ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Download" aria-label="Download IPA" (click)="download(row)">
        <app-icon name="download" size="sm" />
      </button>
    </ng-template>
  `
})
export class MyIpaPageComponent {
  private readonly api = inject(OrderApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly rows = signal<MyIpa[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly searchQuery = signal('');

  readonly columns: TableColumn<MyIpa>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'ipaNo', label: 'IPA No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[150px]' },
    { key: 'financialYear', label: 'Financial Year', align: 'center' },
    { key: 'lines', label: 'Courses', type: 'custom', cellClass: 'min-w-[240px]' },
    { key: 'totalTarget', label: 'Target', type: 'custom', align: 'right' },
    { key: 'publishedAt', label: 'Published On', type: 'custom', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'IPA', type: 'custom', align: 'center', width: 'w-px' }
  ];

  constructor() {
    this.api.call<unknown>(API_ENDPOINTS.IPA.MINE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.rows.set(itemsOf<MyIpa>(r));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(err instanceof ApiError ? err.message : 'Your IPAs could not be loaded.');
      }
    });
  }

  filtered() {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rows()
      .filter(r => !q || [r.ipaNo, r.eoiRefNo, r.schemeName].some(v => (v ?? '').toLowerCase().includes(q)))
      .map((r, i) => ({ ...r, sNo: i + 1 }));
  }

  num(v: number): string {
    return formatNumber(v);
  }

  badge(status: string) {
    return IPA_STATUS_BADGE[status] ?? 'neutral';
  }

  download(row: MyIpa): void {
    this.api.blob(API_ENDPOINTS.IPA.MY_PDF, row.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }
}
