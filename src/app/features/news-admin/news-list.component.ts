import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { HttpService } from '../../core/http/http.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { AttachmentOpenerService, AttachmentRef } from '../../core/services/attachment-opener.service';
import { NotificationService } from '../../core/services/notification.service';
import type { FileDoc } from '../registration/models/otr-form.model';
import {
  ActionModalComponent,
  ButtonComponent,
  FilterTab,
  FilterTabsComponent,
  FormFileUploadComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
  StatusBadgeComponent,
  SwitchComponent,
  TableColumn
} from '../../shared';
import {
  MAX_NEWS_PDF_MB,
  MAX_NEWS_TITLE,
  NewsAttachmentMode,
  NewsForm,
  NewsFormErrors,
  NewsRow,
  NewsStatusFilter,
  emptyNewsForm,
  fileSizeText,
  filterNewsRows,
  newsRowsFrom,
  toNewsFormData,
  validateNewsForm
} from './news-admin.util';

const QUIET = { skipErrorToast: true };

/**
 * News & announcements (the News table). Items appear on the public landing page (news ticker, Press Releases).
 * An item's attachment is a PDF uploaded from the user's device or a link; the published results of an EOI are
 * posted here automatically with their order PDFs. Add / Active switch / Delete follow the user's News permission.
 */
@Component({
  selector: 'app-news-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionModalComponent,
    ButtonComponent,
    FilterTabsComponent,
    FormFileUploadComponent,
    IconComponent,
    InputDirective,
    ListPageComponent,
    StatusBadgeComponent,
    SwitchComponent
  ],
  template: `
    <app-list-page
      title="News"
      [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'News' }]"
      searchPlaceholder="Search title or content..."
      [(searchQuery)]="query"
      [columns]="columns"
      [data]="filtered()"
      itemUnit="news items"
      [emptyMessage]="loading() ? 'Loading news...' : 'No news found'"
      [customTemplates]="{ title: titleCell, attachment: attachmentCell, status: statusCell, action: actionCell }"
    >
      @if (canAdd()) {
        <button headerActions appButton size="sm" type="button" (click)="openAdd()">
          <app-icon name="plus" size="sm" />
          <span>Add News</span>
        </button>
      }
      <div beforeTable class="flex flex-col gap-3">
        <app-filter-tabs [options]="statusTabs()" [(value)]="statusFilter" ariaLabel="News status" />
        @if (loadError()) {
          <p class="m-0 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700" role="alert">{{ loadError() }}</p>
        }
      </div>
    </app-list-page>

    <ng-template #titleCell let-row>
      <div class="text-[13px] text-slate-800 leading-snug">{{ row.title }}</div>
      @if (row.content) {
        <div class="text-[11px] text-slate-500 mt-0.5 line-clamp-1" [title]="row.content">{{ row.content }}</div>
      }
      @if (row.isResultOrder) {
        <div class="text-[11px] text-slate-500 mt-0.5">Posted automatically when the EOI results were published</div>
      }
    </ng-template>

    <ng-template #attachmentCell let-row>
      @if (row.attachment; as a) {
        <button appButton variant="outline" size="sm" type="button" [title]="a.kind === 'pdf' ? 'View PDF' : a.href" (click)="open(a)">
          <app-icon [name]="a.kind === 'pdf' ? 'document' : 'external-link'" size="sm" />
          <span>{{ a.kind === 'pdf' ? 'View PDF' : 'Open Link' }}</span>
        </button>
      } @else {
        <span class="text-slate-400">-</span>
      }
    </ng-template>

    <ng-template #statusCell let-row>
      <app-status-badge [variant]="row.active ? 'success' : 'neutral'">{{ row.active ? 'Active' : 'Inactive' }}</app-status-badge>
    </ng-template>

    <ng-template #actionCell let-row>
      <div class="flex items-center justify-center gap-2">
        @if (canEdit()) {
          <app-switch
            [checked]="row.active"
            [disabled]="busyId() === row.id"
            [label]="row.active ? 'Hide from the public pages' : 'Show on the public pages'"
            (toggled)="setActive(row, $event)"
          />
        }
        @if (canDelete()) {
          <button
            appButton
            variant="ghost"
            size="sm"
            iconOnly
            type="button"
            title="Delete"
            aria-label="Delete"
            [disabled]="busyId() === row.id"
            (click)="toDelete.set(row)"
          >
            <app-icon name="trash" size="sm" />
          </button>
        }
        @if (!canEdit() && !canDelete()) {
          <span class="text-slate-400">-</span>
        }
      </div>
    </ng-template>

    <!-- Add News: the attachment is a PDF from this device or a link -->
    <app-action-modal
      [isOpen]="addOpen()"
      title="Add News"
      description="Shown on the public landing page (news ticker and Press Releases)."
      primaryLabel="Save"
      [showPrimaryArrow]="false"
      [showCloseButton]="true"
      [disablePrimary]="saving()"
      maxWidthClass="max-w-[560px]"
      (primaryAction)="save()"
      (secondaryAction)="closeAdd()"
      (close)="closeAdd()"
    >
      <div class="mt-4 flex flex-col gap-4 text-left">
        <div class="flex flex-col gap-1.5">
          <label for="news-title" class="text-[13px] font-semibold text-slate-700">Title <span class="text-rose-500">*</span></label>
          <input
            id="news-title"
            appInput
            type="text"
            [maxLength]="maxTitle"
            placeholder="Enter title"
            [value]="form().title"
            [invalid]="!!errors().title"
            (input)="patch({ title: text($event) })"
          />
          @if (errors().title) { <p class="m-0 text-[11px] text-rose-600">{{ errors().title }}</p> }
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="news-content" class="text-[13px] font-semibold text-slate-700">Content</label>
          <textarea
            id="news-content"
            appInput
            rows="3"
            placeholder="Enter content (optional)"
            [value]="form().content"
            (input)="patch({ content: text($event) })"
          ></textarea>
        </div>

        <div class="flex flex-col gap-1.5">
          <span class="text-[13px] font-semibold text-slate-700">Attachment</span>
          <app-filter-tabs [options]="attachmentTabs" [value]="form().mode" (valueChange)="setMode($event)" ariaLabel="Attachment" stretch />
        </div>

        @if (form().mode === 'pdf') {
          <app-form-file-upload
            label="PDF file"
            [required]="true"
            accept=".pdf,application/pdf"
            formatsLabel="PDF"
            [maxSizeMb]="maxPdfMb"
            [dropzoneStyle]="true"
            uploadPrompt="Upload the PDF from this device"
            [serverUpload]="true"
            [fileDoc]="fileDoc()"
            [error]="errors().file"
            (fileSelected)="pickFile($event)"
            (removeRequested)="patch({ file: null })"
            (viewRequested)="previewFile()"
          />
        }

        @if (form().mode === 'url') {
          <div class="flex flex-col gap-1.5">
            <label for="news-link" class="text-[13px] font-semibold text-slate-700">Link <span class="text-rose-500">*</span></label>
            <input
              id="news-link"
              appInput
              type="url"
              placeholder="https://..."
              [value]="form().link"
              [invalid]="!!errors().link"
              (input)="patch({ link: text($event) })"
            />
            @if (errors().link) { <p class="m-0 text-[11px] text-rose-600">{{ errors().link }}</p> }
          </div>
        }

        <div class="flex items-center justify-between gap-3">
          <span class="text-[13px] font-semibold text-slate-700">Show on the public pages</span>
          <app-switch [checked]="form().active" label="Show on the public pages" (toggled)="patch({ active: $event })" />
        </div>

        @if (saveError()) {
          <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700" role="alert">{{ saveError() }}</p>
        }
      </div>
    </app-action-modal>

    <app-action-modal
      [isOpen]="!!toDelete()"
      title="Delete News"
      [description]="deleteText()"
      primaryLabel="Delete"
      primaryVariant="danger"
      [showPrimaryArrow]="false"
      [disablePrimary]="busyId() !== null"
      (primaryAction)="confirmDelete()"
      (secondaryAction)="toDelete.set(null)"
      (close)="toDelete.set(null)"
    />
  `
})
export class NewsListComponent implements OnInit {
  private readonly http = inject(HttpService);
  private readonly access = inject(TableAccessService);
  private readonly attachments = inject(AttachmentOpenerService);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly maxTitle = MAX_NEWS_TITLE;
  protected readonly maxPdfMb = MAX_NEWS_PDF_MB;

  readonly query = signal('');
  readonly statusFilter = signal<NewsStatusFilter>('all');
  private readonly rows = signal<NewsRow[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly busyId = signal<number | null>(null);
  readonly toDelete = signal<NewsRow | null>(null);
  readonly deleteText = computed(() => {
    const row = this.toDelete();
    return row ? `Delete "${row.title}"? It is removed from the public pages, together with its uploaded PDF.` : '';
  });

  readonly addOpen = signal(false);
  readonly form = signal<NewsForm>(emptyNewsForm());
  /** Shown once the user tried to save, then kept up to date. */
  private readonly submitted = signal(false);
  readonly errors = computed<NewsFormErrors>(() => (this.submitted() ? validateNewsForm(this.form()) : {}));
  readonly saving = signal(false);
  readonly saveError = signal('');

  readonly canAdd = computed(() => this.access.can('News', 'POST'));
  readonly canEdit = computed(() => this.access.can('News', 'PUT'));
  readonly canDelete = computed(() => this.access.can('News', 'DELETE'));

  readonly columns: TableColumn<NewsRow>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16' },
    { key: 'title', label: 'Title', type: 'custom' },
    { key: 'postedOn', label: 'Posted On', align: 'center', width: 'w-44', cellClass: 'whitespace-nowrap tabular-nums text-slate-700' },
    { key: 'attachment', label: 'Attachment', type: 'custom', align: 'center', width: 'w-36' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center', width: 'w-28' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-32' }
  ];

  protected readonly attachmentTabs: readonly FilterTab<NewsAttachmentMode>[] = [
    { id: 'none', label: 'None' },
    { id: 'pdf', label: 'PDF File' },
    { id: 'url', label: 'Link' }
  ];

  readonly statusTabs = computed<FilterTab<NewsStatusFilter>[]>(() => {
    const rows = this.rows();
    const active = rows.filter(r => r.active).length;
    return [
      { id: 'all', label: 'All', count: rows.length },
      { id: 'active', label: 'Active', count: active },
      { id: 'inactive', label: 'Inactive', count: rows.length - active }
    ];
  });

  readonly filtered = computed(() =>
    filterNewsRows(this.rows(), this.query(), this.statusFilter()).map((r, i) => ({ ...r, sNo: i + 1 }))
  );

  /** The chosen PDF as the upload control shows it. */
  readonly fileDoc = computed<FileDoc | null>(() => {
    const file = this.form().file;
    return file
      ? { fileName: file.name, fileSize: fileSizeText(file.size), uploadDate: new Date().toLocaleDateString('en-GB'), status: 'uploaded' }
      : null;
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.http
      .call<unknown>(API_ENDPOINTS.NEWS.LIST, { params: { page: 1, pageSize: 200, attachmenturl: true }, flags: QUIET })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.rows.set(newsRowsFrom(res));
          this.loading.set(false);
        },
        error: (e: unknown) => {
          this.rows.set([]);
          this.loading.set(false);
          this.loadError.set(e instanceof ApiError ? e.message : 'The news could not be loaded. Please try again.');
        }
      });
  }

  open(attachment: AttachmentRef): void {
    this.attachments.open(attachment).subscribe({
      // The PDF links last an hour: reload the list so the next click gets fresh ones.
      error: () => {
        this.notifications.error('The PDF could not be opened. The list was refreshed; please try again.');
        this.load();
      }
    });
  }

  // ---- Active switch and Delete ------------------------------------------------------------

  setActive(row: NewsRow, active: boolean): void {
    this.busyId.set(row.id);
    this.http
      .call<unknown>(API_ENDPOINTS.NEWS.SET_STATUS, { id: row.id, body: { status: active }, flags: QUIET })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.rows.update(rows => rows.map(r => (r.id === row.id ? { ...r, active } : r)));
          this.notifications.success(active ? 'The news is shown on the public pages.' : 'The news is hidden from the public pages.');
        },
        error: (e: unknown) => {
          this.busyId.set(null);
          // Re-render the switch in its old position.
          this.rows.update(rows => [...rows]);
          this.notifications.error(e instanceof ApiError ? e.message : 'The status could not be changed.');
        }
      });
  }

  confirmDelete(): void {
    const row = this.toDelete();
    if (!row) return;
    this.busyId.set(row.id);
    this.http
      .call<unknown>(API_ENDPOINTS.NEWS.DELETE, { id: row.id, flags: QUIET })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.toDelete.set(null);
          this.rows.update(rows => rows.filter(r => r.id !== row.id));
          this.notifications.success('The news was deleted.');
        },
        error: (e: unknown) => {
          this.busyId.set(null);
          this.notifications.error(e instanceof ApiError ? e.message : 'The news could not be deleted.');
        }
      });
  }

  // ---- Add News ------------------------------------------------------------------------------

  openAdd(): void {
    this.form.set(emptyNewsForm());
    this.submitted.set(false);
    this.saveError.set('');
    this.addOpen.set(true);
  }

  closeAdd(): void {
    if (this.saving()) return;
    this.addOpen.set(false);
  }

  patch(change: Partial<NewsForm>): void {
    this.form.update(f => ({ ...f, ...change }));
  }

  setMode(mode: NewsAttachmentMode): void {
    this.patch({ mode });
  }

  pickFile(file: File): void {
    this.patch({ file });
  }

  /** Opens the chosen PDF (still on this device) in a new tab. */
  previewFile(): void {
    const file = this.form().file;
    if (!file) return;
    const url = URL.createObjectURL(file);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  protected text(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  save(): void {
    this.submitted.set(true);
    this.saveError.set('');
    const form = this.form();
    if (Object.keys(validateNewsForm(form)).length > 0 || this.saving()) return;
    this.saving.set(true);
    this.http
      .call<unknown>(API_ENDPOINTS.NEWS.CREATE, { body: toNewsFormData(form), flags: QUIET })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.addOpen.set(false);
          this.notifications.success('The news was added.');
          this.load();
        },
        error: (e: unknown) => {
          this.saving.set(false);
          this.saveError.set(e instanceof ApiError ? e.message : 'The news could not be saved. Please try again.');
        }
      });
  }
}
