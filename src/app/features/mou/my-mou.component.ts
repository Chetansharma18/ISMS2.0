import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BadgeVariant,
  ButtonComponent,
  FormFileUploadComponent,
  IconComponent,
  ListPageComponent,
  ModalComponent,
  StatusBadgeComponent,
  TableColumn,
  openBlob,
  pdfFileName
} from '../../shared';
import { errorText } from '../eoi/components/scheme-form/eoi-apply.util';
import type { FileDoc } from '../registration/models/otr-form.model';
import { formatDateTime } from '../sanction-orders/sanction-orders.util';
import { MouApiService } from './mou-api.service';
import type { MouStatus, MyMou } from './mou.models';
import { MOU_STATUS_BADGE, myMouStatusText } from './mou.util';

const MAX_MB = 25;

/**
 * The agency's MoUs: one for each EOI whose sanction order it is on. Download the MoU, print it on stamp paper, fill
 * it in by hand, sign it at the department and upload the scan here. A returned MoU is uploaded again.
 */
@Component({
  selector: 'app-my-mou',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ListPageComponent, ButtonComponent, IconComponent, StatusBadgeComponent, ModalComponent, FormFileUploadComponent],
  template: `
    <app-list-page
      title="MoU"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'MoU' }]"
      [searchable]="false"
      [columns]="columns"
      [data]="items()"
      [loading]="loading()"
      itemUnit="MoUs"
      [emptyMessage]="error() || 'No sanction order has been released to you yet.'"
      [customTemplates]="{ eoi: eoiTemplate, status: statusTemplate, action: actionTemplate }"
    >
      <p beforeTable class="m-0 text-xs text-slate-600">
        Steps: download the MoU, print it on stamp paper (the top of the first page is left for the stamp), fill in your details,
        sign it at the department, then upload the signed copy as a PDF (at most {{ maxMb }} MB).
      </p>
    </app-list-page>

    <ng-template #eoiTemplate let-row>
      <span class="block font-semibold text-slate-900 tabular-nums">{{ row.eoiRefNo }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.schemeName }} · Sanction Order {{ row.sanctionOrderNo }} · target {{ row.sanctionedTarget }}</span>
    </ng-template>
    <ng-template #statusTemplate let-row>
      <app-status-badge [variant]="badgeOf(row.status)">{{ row.withdrawn ? 'Withdrawn' : row.status }}</app-status-badge>
      <span class="block text-[11px] text-slate-600 mt-1 max-w-[320px]">{{ statusText(row) }}</span>
      @if (row.rejectReason) { <span class="block text-[11px] text-rose-700 mt-0.5">Reason: {{ row.rejectReason }}</span> }
    </ng-template>
    <ng-template #actionTemplate let-row>
      <div class="flex items-center justify-center gap-1.5 flex-wrap">
        <button appButton variant="outline" size="sm" [disabled]="busy() || !row.canDownload" (click)="download(row)">
          <app-icon name="download" size="sm" />
          <span>Download MoU</span>
        </button>
        @if (row.canUpload) {
          <button appButton size="sm" [disabled]="busy()" (click)="startUpload(row)">
            <app-icon name="upload" size="sm" />
            <span>{{ row.uploads ? 'Upload Again' : 'Upload Signed MoU' }}</span>
          </button>
        }
        @if (row.uploads) {
          <button appButton variant="ghost" size="sm" iconOnly title="View my uploaded MoU" aria-label="View my uploaded MoU" [disabled]="busy()" (click)="viewUpload(row)">
            <app-icon name="eye" size="sm" />
          </button>
        }
      </div>
    </ng-template>

    @if (uploadFor(); as row) {
      <app-modal title="Upload Signed MoU" [subtitle]="row.eoiRefNo + ' · ' + row.schemeName" size="sm" (close)="closeUpload()">
        <div class="text-xs space-y-3">
          <app-form-file-upload label="Scanned signed MoU (PDF)" accept=".pdf" [maxSizeMb]="maxMb" [required]="true"
            [fileDoc]="fileDoc()" (fileSelected)="choose($event)" (fileDocChange)="fileDoc.set($event)" (removeRequested)="clearFile()" />
          @if (uploadError()) {
            <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{{ uploadError() }}</p>
          }
        </div>
        <ng-container modalFooter>
          <button appButton variant="outline" type="button" (click)="closeUpload()">Cancel</button>
          <button appButton type="button" [disabled]="busy() || !file()" (click)="upload(row)">{{ busy() ? 'Uploading...' : 'Upload' }}</button>
        </ng-container>
      </app-modal>
    }
  `
})
export class MyMouComponent implements OnInit {
  private readonly api = inject(MouApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected badgeOf(status: MouStatus): BadgeVariant {
    return MOU_STATUS_BADGE[status];
  }
  protected readonly maxMb = MAX_MB;
  readonly items = signal<MyMou[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly uploadFor = signal<MyMou | null>(null);
  readonly file = signal<File | null>(null);
  readonly fileDoc = signal<FileDoc | null>(null);
  readonly uploadError = signal('');

  readonly columns: TableColumn<MyMou>[] = [
    { key: '$index', label: 'S. No.', type: 'number', align: 'center', width: 'w-12' },
    { key: 'eoi', label: 'EOI & Sanction Order', type: 'custom', width: 'min-w-[260px]' },
    { key: 'status', label: 'Status', type: 'custom', width: 'min-w-[260px]' },
    { key: 'lastUploadedAt', label: 'Last Upload', format: v => formatDateTime(v) || '-', cellClass: 'text-xs tabular-nums' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'min-w-[280px]' }
  ];

  ngOnInit(): void {
    this.load();
  }

  protected statusText(row: MyMou): string {
    return myMouStatusText(row.status, row.canDownload, row.withdrawn);
  }

  download(row: MyMou): void {
    this.withBlob(this.api.myPdf(row.eoiId), pdfFileName('MoU', row.eoiRefNo));
  }

  viewUpload(row: MyMou): void {
    this.withBlob(this.api.myFile(row.eoiId));
  }

  startUpload(row: MyMou): void {
    this.clearFile();
    this.uploadError.set('');
    this.uploadFor.set(row);
  }

  choose(file: File): void {
    this.uploadError.set('');
    if (!file.name.toLowerCase().endsWith('.pdf')) return this.uploadError.set('Only a PDF can be uploaded.');
    if (file.size > MAX_MB * 1024 * 1024) return this.uploadError.set(`The file is larger than ${MAX_MB} MB.`);
    this.file.set(file);
  }

  clearFile(): void {
    this.file.set(null);
    this.fileDoc.set(null);
  }

  closeUpload(): void {
    this.uploadFor.set(null);
    this.clearFile();
  }

  upload(row: MyMou): void {
    const file = this.file();
    if (!file) return;
    this.busy.set(true);
    this.uploadError.set('');
    this.api.upload(row.eoiId, file).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.items.update(list => list.map(i => (i.eoiId === saved.eoiId ? saved : i)));
        this.closeUpload();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.uploadError.set(errorText(e, 'The MoU could not be uploaded.'));
      }
    });
  }

  private load(): void {
    this.api.mine().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.items.set(list);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(errorText(e, 'Your MoUs could not be loaded.'));
        this.loading.set(false);
      }
    });
  }

  private withBlob(call: ReturnType<MouApiService['myFile']>, downloadName?: string): void {
    this.busy.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        this.busy.set(false);
        openBlob(blob, downloadName);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(e, 'The file could not be opened.'));
      }
    });
  }
}
