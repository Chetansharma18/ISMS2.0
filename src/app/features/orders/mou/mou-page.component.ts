import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  FilterTab,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  ListPageComponent,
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
import { NotificationService } from '../../../core/services/notification.service';
import { FormSchema, OrderApi, formatNumber, itemsOf, linkOf, openBlob, unwrap } from '../order-api';
import { OrderFieldsComponent } from '../order-fields.component';
import { MOU_STATUS_BADGE, MouEoi, MouItem, MouList, MouTemplate } from './mou.models';
import { MouPreviewComponent } from './mou-preview.component';

type Tab = 'agencies' | 'text';

/**
 * MoU Management (`/admin/mou`), on `/api/mou`:
 * - the EOIs whose sanction order is released, with their MoU counts;
 * - `?eoiRefNo=`: that EOI's agencies (each MoU's own actions: view scan, accept, reject) and its MoU text (save a new
 *   version, publish it so the agencies can download it, preview the PDF).
 * Accepting an MoU creates the agency's first IPA draft (backend).
 */
@Component({
  selector: 'app-mou-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    ListPageComponent,
    MouPreviewComponent,
    OrderFieldsComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  template: `
    @if (!eoiRefNo()) {
      <app-list-page
        title="MoU Management"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'EOI Management' }, { label: 'MoU Management' }]"
        [(searchQuery)]="searchQuery"
        searchPlaceholder="Search EOI ref no. or scheme..."
        [columns]="eoiColumns"
        [data]="eoiRows()"
        [loading]="loading()"
        itemUnit="EOIs"
        [emptyMessage]="loadError() || 'No EOI has a released sanction order yet.'"
        [customTemplates]="{ counts: countsTpl, action: eoiActionTpl }"
      />
    } @else {
      <app-page-shell>
        <app-page-header
          [title]="'MoU · ' + eoiRefNo()"
          [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'MoU Management', url: '/admin/mou' }, { label: eoiRefNo() }]"
          [showBack]="true"
          (back)="openEoi(null)"
          backTitle="Back to MoU Management"
        />
        <app-filter-tabs [options]="tabs" [value]="tab()" (valueChange)="tab.set($event)" ariaLabel="MoU sections" />

        @if (tab() === 'agencies') {
          <app-table [columns]="itemColumns" [data]="items()" [loading]="loading()" itemUnit="agencies"
            [emptyMessage]="loadError() || 'No agency on the sanction order.'"
            [customTemplates]="{ status: statusTpl, sanctionedTarget: targetTpl, lastUploadedAt: uploadTpl, action: itemActionTpl }" />
        } @else {
          <app-section-card title="MoU Text">
            <button actions appButton variant="outline" size="sm" type="button" (click)="showPreview.set(!showPreview())">
              <app-icon name="eye" size="sm" /><span>{{ showPreview() ? 'Hide Live Preview' : 'Show Live Preview' }}</span>
            </button>
            @if (template(); as t) {
              <div class="space-y-4">
                <!-- Version line with the actions at the top, so they are reachable without scrolling the long text. -->
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <p class="text-xs text-slate-600">
                    {{ t.source === 'BuiltIn' ? 'Built-in text (nothing saved yet).' : 'Version ' + t.version + '.' }}
                    {{ t.publishedVersion ? 'Agencies download version ' + t.publishedVersion + '.' : 'Not published yet: agencies cannot download it.' }}
                  </p>
                  <div class="flex flex-wrap justify-end gap-2">
                    <button appButton variant="outline" size="sm" type="button" (click)="previewText()">
                      <app-icon name="eye" size="sm" /><span>Preview PDF</span>
                    </button>
                    @if (t.canEdit) {
                      <button appButton variant="outline" size="sm" type="button" [loading]="busy()" (click)="saveText()">Save New Version</button>
                      @if (!t.latestIsPublished && t.version) {
                        <button appButton size="sm" type="button" [disabled]="busy()" (click)="publishText()">Publish to Agencies</button>
                      }
                    }
                  </div>
                </div>
                @if (textSchema(); as schema) {
                  <!-- The editor and, beside it (below on small screens), the MoU as it reads, updated while typing. -->
                  <div class="grid grid-cols-1 gap-5" [class.xl:grid-cols-2]="showPreview()">
                    <app-order-fields [fields]="schema.fields" [values]="content" [disabled]="!t.canEdit" (valuesChange)="content = $event" />
                    @if (showPreview()) {
                      <div class="xl:sticky xl:top-4 self-start space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <h3 class="text-sm font-semibold text-slate-800">Live Preview</h3>
                          <span class="text-[11px] text-slate-500">
                            <span class="rounded-sm bg-amber-100 px-1 text-amber-900">{{ '{name}' }}</span> filled in when printed ·
                            <span class="inline-block w-6 border-b border-slate-500 align-baseline"></span> written by hand
                          </span>
                        </div>
                        <div class="max-h-[80vh] overflow-y-auto">
                          <app-mou-preview [content]="content" [values]="previewValues()" />
                        </div>
                      </div>
                    }
                  </div>
                }
                @if (t.placeholders.length > 0) {
                  <p class="text-[11px] text-slate-500">Filled in when printed: {{ t.placeholders.join(', ') }}</p>
                }
              </div>
            } @else {
              <app-skeleton shape="form" [items]="6" label="Loading the MoU text" />
            }
          </app-section-card>
        }
      </app-page-shell>
    }

    <ng-template #countsTpl let-row>
      <span class="text-[12px] whitespace-nowrap">
        {{ row.accepted }} accepted · {{ row.uploaded }} to review · {{ row.pending }} pending{{ row.rejected ? ' · ' + row.rejected + ' returned' : '' }}
      </span>
    </ng-template>
    <ng-template #eoiActionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Open" aria-label="Open EOI" (click)="openEoi(row.eoiRefNo)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>
    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="badge(row.status)">{{ row.withdrawn ? 'Withdrawn' : row.status }}</app-status-badge>
      @if (row.rejectReason && row.status === 'Rejected') { <span class="block text-[11px] text-slate-500">{{ row.rejectReason }}</span> }
    </ng-template>
    <ng-template #targetTpl let-row><span class="tabular-nums">{{ num(row.sanctionedTarget) }}</span></ng-template>
    <ng-template #uploadTpl let-row>{{ (row.lastUploadedAt | date: 'dd/MM/yyyy') || '-' }}</ng-template>
    <ng-template #itemActionTpl let-row>
      <div class="flex items-center justify-center gap-1 whitespace-nowrap">
        @if (has(row, 'file')) {
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="View signed MoU" aria-label="View signed MoU" (click)="viewFile(row)">
            <app-icon name="eye" size="sm" />
          </button>
        }
        @if (has(row, 'reject')) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="openReject(row)">Return</button>
        }
        @if (has(row, 'accept')) {
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="accept(row)">Accept</button>
        }
      </div>
    </ng-template>

    <app-action-modal
      [isOpen]="rejecting() !== null"
      title="Return MoU"
      description="The agency uploads the signed MoU again."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Return"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="reject()"
      (secondaryAction)="rejecting.set(null)"
      (close)="rejecting.set(null)"
    >
      <div class="mt-4 space-y-2 text-left text-[13px]">
        <label class="block font-semibold text-slate-700" for="mou-reason">Reason*</label>
        <textarea appInput id="mou-reason" rows="3" class="w-full" [(ngModel)]="reason"></textarea>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>
  `
})
export class MouPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.MOU;

  readonly eoiRefNo = signal('');
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly searchQuery = signal('');
  readonly eois = signal<MouEoi[]>([]);
  readonly items = signal<MouItem[]>([]);
  readonly template = signal<MouTemplate | null>(null);
  readonly textSchema = signal<FormSchema | null>(null);
  content: Record<string, unknown> = {};
  /** The live preview beside the MoU text editor. */
  readonly showPreview = signal(true);
  /** Placeholders the screen already knows; the rest ({eoiDate}, {sanctionRef} ...) are filled in on the PDF. */
  readonly previewValues = computed(() => {
    const t = this.template();
    return { scheme: t?.schemeName ?? '', eoiRef: t?.eoiRefNo ?? '' };
  });

  readonly tab = signal<Tab>('agencies');
  readonly tabs: FilterTab<Tab>[] = [
    { id: 'agencies', label: 'Agencies' },
    { id: 'text', label: 'MoU Text' }
  ];

  readonly rejecting = signal<MouItem | null>(null);
  readonly dialogError = signal('');
  reason = '';

  readonly eoiColumns: TableColumn<MouEoi>[] = [
    { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-14' },
    { key: 'eoiRefNo', label: 'EOI Reference No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'schemeName', label: 'Scheme', cellClass: 'min-w-[160px]' },
    { key: 'sanctionOrderNo', label: 'Sanction Order', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'agencies', label: 'Agencies', align: 'center' },
    { key: 'counts', label: 'MoUs', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly itemColumns: TableColumn<MouItem>[] = [
    { key: 'applicationNo', label: 'Application No.', cellClass: 'whitespace-nowrap tabular-nums' },
    { key: 'agencyName', label: 'Agency', cellClass: 'min-w-[180px]' },
    { key: 'sanctionedTarget', label: 'Sanctioned Target', type: 'custom', align: 'right' },
    { key: 'uploads', label: 'Uploads', align: 'center' },
    { key: 'lastUploadedAt', label: 'Last Upload', type: 'custom', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly eoiRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.eois()
      .filter(e => !q || [e.eoiRefNo, e.schemeName].some(v => v.toLowerCase().includes(q)))
      .map((e, i) => ({ ...e, sNo: i + 1 }));
  });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.eoiRefNo.set(params.get('eoiRefNo') ?? '');
      this.tab.set('agencies');
      this.load();
    });
  }

  num(v: number): string {
    return formatNumber(v);
  }

  badge(status: string) {
    return MOU_STATUS_BADGE[status] ?? 'neutral';
  }

  has(item: MouItem, action: string): boolean {
    return linkOf(item.actions, action) !== null;
  }

  openEoi(refNo: string | null): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { eoiRefNo: refNo } });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const fail = (err: unknown) => {
      this.loading.set(false);
      this.loadError.set(err instanceof ApiError ? err.message : 'The MoUs could not be loaded.');
    };
    const ref = this.eoiRefNo();
    if (!ref) {
      this.api.call<unknown>(this.e.EOIS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: r => {
          this.eois.set(itemsOf<MouEoi>(r));
          this.loading.set(false);
        },
        error: fail
      });
      return;
    }
    forkJoin({
      list: this.api.call<unknown>(this.e.LIST, { params: { eoiRefNo: ref } }).pipe(map(r => unwrap<MouList>(r))),
      template: this.api.call<unknown>(this.e.TEMPLATE, { params: { eoiRefNo: ref } }).pipe(map(r => unwrap<MouTemplate>(r)), catchError(() => of(null))),
      schema: this.textSchema() ? of(this.textSchema()) : this.api.call<unknown>(this.e.TEMPLATE_FORM).pipe(map(r => unwrap<FormSchema>(r)), catchError(() => of(null)))
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ list, template, schema }) => {
          this.items.set(list?.items ?? []);
          this.template.set(template);
          this.content = { ...(template?.content ?? {}) };
          this.textSchema.set(schema ?? { title: 'MoU Text', fields: [] });
          this.loading.set(false);
        },
        error: fail
      });
  }

  viewFile(item: MouItem): void {
    const link = linkOf(item.actions, 'file');
    if (link) this.api.file(link.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }

  accept(item: MouItem): void {
    const link = linkOf(item.actions, 'accept');
    if (!link || this.busy()) return;
    this.busy.set(true);
    this.api.follow(link).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.notifications.success('MoU accepted. The agency\'s first IPA draft was created.');
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.load();
      }
    });
  }

  openReject(item: MouItem): void {
    this.reason = '';
    this.dialogError.set('');
    this.rejecting.set(item);
  }

  reject(): void {
    const item = this.rejecting();
    const link = item ? linkOf(item.actions, 'reject') : null;
    if (!item || !link || this.busy()) return;
    if (!this.reason.trim()) {
      this.dialogError.set('Enter the reason.');
      return;
    }
    this.busy.set(true);
    this.api.follow(link, { reason: this.reason.trim() }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
        this.rejecting.set(null);
        this.notifications.success('MoU returned to the agency.');
        this.load();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.dialogError.set(err instanceof ApiError ? err.message : 'The MoU could not be returned.');
      }
    });
  }

  saveText(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.TEMPLATE_SAVE, { body: { eoiRefNo: this.eoiRefNo(), content: this.content } })
      .pipe(map(r => unwrap<MouTemplate>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => {
          this.busy.set(false);
          this.template.set(t);
          this.content = { ...(t?.content ?? this.content) };
          this.notifications.success('MoU text saved as a new version.');
        },
        error: () => this.busy.set(false)
      });
  }

  publishText(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.TEMPLATE_PUBLISH, { body: { eoiRefNo: this.eoiRefNo() } })
      .pipe(map(r => unwrap<MouTemplate>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => {
          this.busy.set(false);
          if (t && 'eoiRefNo' in t) this.template.set(t);
          this.notifications.success('MoU published. The agencies can download it now.');
          this.load();
        },
        error: () => this.busy.set(false)
      });
  }

  previewText(): void {
    const t = this.template();
    const link = t ? linkOf(t.actions, 'pdf') : null;
    if (link) this.api.file(link.url).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(openBlob);
  }
}
