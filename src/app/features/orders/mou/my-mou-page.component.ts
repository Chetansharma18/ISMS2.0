import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ButtonComponent, IconComponent, ListPageComponent, StatusBadgeComponent, TableColumn } from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderApi, fileBody, formatNumber, itemsOf, openBlob } from '../order-api';
import { MOU_STATUS_BADGE, MyMou } from './mou.models';

/** Largest scan the backend accepts (MyMouController: EOI file limit). */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/**
 * The agency's MoUs (`/tp/mou`, `/api/my/mou`): one per EOI whose released sanction order it is on. Download the MoU
 * (once the department published its text), print it on stamp paper, sign it and upload the scan (PDF). The backend
 * says what may be done now (canDownload, canUpload).
 */
@Component({
  selector: 'app-my-mou-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonComponent, IconComponent, ListPageComponent, StatusBadgeComponent],
  template: `
    <app-list-page
      title="MoU"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'MoU' }]"
      [searchable]="false"
      [columns]="columns"
      [data]="rows()"
      [loading]="loading()"
      itemUnit="MoUs"
      [emptyMessage]="loadError() || 'No MoU yet: one comes with each released sanction order you are on.'"
      [customTemplates]="{ status: statusTpl, sanctionedTarget: targetTpl, lastUploadedAt: dateTpl, action: actionTpl }"
    />

    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row.status)">{{ row.withdrawn ? 'Withdrawn' : row.status }}</app-status-badge>
      @if (row.rejectReason && row.status === 'Rejected') {
        <span class="block text-[11px] text-rose-700">Returned: {{ row.rejectReason }}</span>
      }
    </ng-template>
    <ng-template #targetTpl let-row><span class="tabular-nums">{{ num(row.sanctionedTarget) }}</span></ng-template>
    <ng-template #dateTpl let-row>{{ (row.lastUploadedAt | date: 'dd/MM/yyyy') || '-' }}</ng-template>
    <ng-template #actionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        @if (row.canDownload) {
          <button appButton variant="outline" size="sm" type="button" (click)="download(row)">
            <app-icon name="download" size="sm" /><span>MoU</span>
          </button>
        }
        @if (row.uploadedFileUrl) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="My upload" aria-label="View my upload" (click)="viewUpload(row)">
            <app-icon name="eye" size="sm" />
          </button>
        }
        @if (row.canUpload) {
          <button appButton size="sm" type="button" [loading]="uploading() === row.eoiId" (click)="picker.click(); target = row">
            <app-icon name="upload" size="sm" /><span>Upload Signed MoU</span>
          </button>
        }
        @if (!row.canDownload && !row.canUpload && !row.uploadedFileUrl) {
          <span class="text-[11px] text-slate-500">Waiting for the department</span>
        }
      </div>
    </ng-template>

    <!-- ui-guard-allow: hidden file picker opened by the Upload button -->
    <input #picker type="file" accept="application/pdf,.pdf" class="hidden" (change)="upload($event)" />
  `
})
export class MyMouPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.MOU;

  readonly rows = signal<(MyMou & { sNo: number })[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly uploading = signal<number | null>(null);
  target: MyMou | null = null;

  readonly columns: TableColumn<MyMou>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'sanctionOrderNo', label: 'Sanction Order', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'sanctionedTarget', label: 'Target', type: 'custom', align: 'right' },
    { key: 'lastUploadedAt', label: 'Last Upload', type: 'custom', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  constructor() {
    this.load();
  }

  num(v: number): string {
    return formatNumber(v);
  }

  badge(status: string) {
    return MOU_STATUS_BADGE[status] ?? 'neutral';
  }

  load(): void {
    this.loading.set(true);
    this.api.call<unknown>(this.e.MINE).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.rows.set(itemsOf<MyMou>(r).map((m, i) => ({ ...m, sNo: i + 1 })));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.loadError.set(err instanceof ApiError ? err.message : 'Your MoUs could not be loaded.');
      }
    });
  }

  download(row: MyMou): void {
    this.api.blob(this.e.MY_PDF, row.eoiId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  viewUpload(row: MyMou): void {
    this.api.blob(this.e.MY_FILE, row.eoiId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const row = this.target;
    input.value = '';
    if (!file || !row) return;
    if (!/\.pdf$/i.test(file.name)) {
      this.notifications.warning('Upload the signed MoU as a PDF.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      this.notifications.warning('The file is larger than 25 MB.');
      return;
    }
    this.uploading.set(row.eoiId);
    this.api.call<unknown>(this.e.MY_UPLOAD, { id: row.eoiId, body: fileBody('file', file) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.uploading.set(null);
        this.notifications.success('Signed MoU uploaded. The department will review it.');
        this.load();
      },
      error: () => this.uploading.set(null)
    });
  }
}
