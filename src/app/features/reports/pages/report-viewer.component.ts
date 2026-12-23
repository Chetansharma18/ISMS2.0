import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  SwitchComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { HttpService } from '../../../core/http/http.service';
import { NotificationService } from '../../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../../orders/order-api';
import { ReportPromptsComponent } from '../parts/report-prompts.component';
import { ReportResultComponent } from '../parts/report-result.component';
import { FORMAT_LABEL, REPORT_TYPE_LABEL, ReportCrumb, ReportDetail, ReportMeta, ReportResult, ReportView } from '../reports.models';
import { replaceEmdLabel } from '../../../shared/utils/field-label.util';
import { drillKeys, exportFileName, promptsParam, queryParams } from '../reports.util';

interface RoleOption {
  id: number;
  name: string;
}

/**
 * One report (`/reports/:id`): its prompted filters, the generated page (GET /reports/{id}/run) with drill-down,
 * chart, totals and paging, and the viewer's tools: language, saved views (own heading, hidden columns and filter
 * values), hide columns, download (PDF / Word / Excel / CSV; a drill-down report also as all levels), share with roles
 * and the menu / template switches. Every tool follows the report's `actions`.
 */
@Component({
  selector: 'app-report-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    ReportPromptsComponent,
    ReportResultComponent,
    SectionCardComponent,
    SkeletonComponent,
    SwitchComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="result()?.heading || detail()?.name || 'Report'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Reports', url: '/reports' }, { label: detail()?.name || 'Report' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to Reports"
      >
        @if (detail(); as d) {
          @if (can('edit')) {
            <button appButton variant="outline" size="sm" type="button" (click)="edit()"><app-icon name="edit" size="sm" /><span>Edit</span></button>
          }
          @if (can('share')) {
            <button appButton variant="outline" size="sm" type="button" (click)="openShare()">Share</button>
          }
          @if (can('pin') || can('template')) {
            <button appButton variant="outline" size="sm" type="button" (click)="openManage()">Menu &amp; Template</button>
          }
          @if (can('download')) {
            <button appButton size="sm" type="button" [disabled]="!result()" (click)="openDownload()">
              <app-icon name="download" size="sm" /><span>Download</span>
            </button>
          }
        }
      </app-page-header>

      @if (loading() && !detail()) {
        <app-skeleton shape="detail" [sections]="2" label="Loading the report" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (detail(); as d) {
        <div class="space-y-5">
          <app-section-card [title]="typeLabel(d.type) + ' Report · ' + d.sourceName">
            <div class="flex flex-wrap items-end gap-4">
              @if (meta()?.languages?.length) {
                <div>
                  <span class="block mb-1 text-xs font-semibold text-slate-700">Language</span>
                  <app-filter-tabs [options]="langTabs" [value]="lang()" (valueChange)="setLang($event)" />
                </div>
              }
              @if (d.myViews.length) {
                <div class="w-full sm:w-64">
                  <label class="block mb-1 text-xs font-semibold text-slate-700" for="rep-view">My saved view</label>
                  <app-dropdown inputId="rep-view" size="sm" [options]="viewOptions()" [value]="viewKey()" (valueChange)="chooseView($event)" />
                </div>
              }
              <div class="flex flex-wrap gap-2">
                @if (result()) {
                  <button appButton variant="outline" size="sm" type="button" (click)="hiding.set(true)">Columns</button>
                }
                @if (can('saveMyView')) {
                  <button appButton variant="outline" size="sm" type="button" (click)="openSaveView()">Save as My View</button>
                }
                @if (activeView(); as v) {
                  <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="deleteView(v)">Delete View</button>
                }
              </div>
            </div>
            @if (prompts().length) {
              <div class="mt-4 border-t border-slate-200 pt-4">
                <app-report-prompts [prompts]="prompts()" [sourceCode]="d.sourceCode" [relativePeriods]="meta()?.relativePeriods ?? []" [lang]="lang()"
                  [busy]="running()" (apply)="applyPrompts($event)" />
              </div>
            }
          </app-section-card>

          @if (runError()) { <p class="text-sm text-rose-700" role="alert">{{ runError() }}</p> }
          <app-report-result
            [result]="result()"
            [loading]="running()"
            [hidden]="hidden()"
            [ownsHidden]="true"
            (drill)="drill($event)"
            (crumb)="goCrumb($event)"
            (pageChange)="goPage($event)"
          />
        </div>
      }
    </app-page-shell>

    <!-- Hide columns -->
    <app-action-modal
      [isOpen]="hiding()"
      title="Columns"
      description="Hidden columns stay hidden in downloads once saved in My View."
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Done"
      [showPrimaryArrow]="false"
      secondaryLabel="Show All"
      (primaryAction)="hiding.set(false)"
      (secondaryAction)="showAll()"
      (close)="hiding.set(false)"
    >
      <ul class="mt-4 max-h-[50vh] overflow-y-auto space-y-2 text-left text-[13px]">
        @for (c of result()?.columns ?? []; track c.key) {
          <li class="flex items-center gap-3">
            <app-switch color="navy" [checked]="!hidden().has(c.key)" [label]="displayLabel(c.label)" (toggled)="toggleColumn(c.key, $event)" />
            <span class="text-slate-700">{{ displayLabel(c.label) }}</span>
          </li>
        }
      </ul>
    </app-action-modal>

    <!-- Save my view -->
    <app-action-modal
      [isOpen]="savingView()"
      title="Save as My View"
      description="Your own heading, hidden columns and filter values. Only you see it."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Save View"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="saveView()"
      (secondaryAction)="savingView.set(false)"
      (close)="savingView.set(false)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rv-name">View name*</label>
          <input appInput id="rv-name" class="w-full" maxlength="100" [(ngModel)]="viewForm.name" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rv-heading">Report heading</label>
          <input appInput id="rv-heading" class="w-full" maxlength="200" [(ngModel)]="viewForm.headingEn" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="rv-heading-hi">Report heading (Hindi)</label>
          <input appInput id="rv-heading-hi" class="w-full" maxlength="200" [(ngModel)]="viewForm.headingHi" />
        </div>
        <div class="flex items-center gap-3">
          <app-switch color="navy" [checked]="viewForm.isDefault" label="Open with this view" (toggled)="viewForm.isDefault = $event" />
          <span class="text-slate-700">Open the report with this view</span>
        </div>
        @if (activeView()) {
          <div class="flex items-center gap-3">
            <app-switch color="navy" [checked]="viewForm.asNew" label="Save as a new view" (toggled)="viewForm.asNew = $event" />
            <span class="text-slate-700">Save as a new view (else “{{ activeView()!.name }}” is changed)</span>
          </div>
        }
        <p class="text-[11px] text-slate-500">Saved with it: {{ hidden().size }} hidden column(s) and the current filter values.</p>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <!-- Download -->
    <app-action-modal
      [isOpen]="downloading()"
      title="Download Report"
      description="The file has the current filters and your saved view's columns."
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Download"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="download()"
      (secondaryAction)="downloading.set(false)"
      (close)="downloading.set(false)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        <div>
          <span class="block mb-1 font-semibold text-slate-700">Format</span>
          <app-filter-tabs [options]="formatTabs()" [(value)]="format" />
        </div>
        @if (detail()?.type === 'DrillDown') {
          <div>
            <span class="block mb-1 font-semibold text-slate-700">What to include</span>
            <app-filter-tabs [options]="scopeTabs" [(value)]="scope" />
          </div>
        }
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <!-- Share -->
    <app-action-modal
      [isOpen]="sharing()"
      title="Share Report"
      description="Members of these roles may generate, view and download it. They cannot change it."
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Save Sharing"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="saveShare()"
      (secondaryAction)="sharing.set(false)"
      (close)="sharing.set(false)"
    >
      <div class="mt-4 text-left text-[13px]">
        <label class="block mb-1 font-semibold text-slate-700" for="rep-share">Roles</label>
        <app-dropdown multiple inputId="rep-share" size="sm" [options]="roleOptions()" [(values)]="shareRoles" [searchable]="true" placeholder="Not shared" />
        @if (dialogError()) { <p class="mt-2 text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <!-- Menu pin / template -->
    <app-action-modal
      [isOpen]="managing()"
      title="Menu & Template"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Save"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="saveManage()"
      (secondaryAction)="managing.set(false)"
      (close)="managing.set(false)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        @if (can('pin')) {
          <div class="flex items-center gap-3">
            <app-switch color="navy" [checked]="manageForm.pinned" label="Show in the sidebar" (toggled)="manageForm.pinned = $event" />
            <span class="text-slate-700">Show in the sidebar for everyone who may use it</span>
          </div>
        }
        @if (can('template')) {
          <div class="flex items-center gap-3">
            <app-switch color="navy" [checked]="manageForm.template" label="Template" (toggled)="manageForm.template = $event" />
            <span class="text-slate-700">Template (users start their own reports from it)</span>
          </div>
          @if (manageForm.template) {
            <div>
              <label class="block mb-1 font-semibold text-slate-700" for="rep-stage">Template stage</label>
              <app-dropdown inputId="rep-stage" size="sm" [options]="stageOptions" [(value)]="manageForm.stage" />
            </div>
          }
        }
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>
  `
})
export class ReportViewerComponent {
  readonly displayLabel = replaceEmdLabel;
  private readonly api = inject(OrderApi);
  private readonly http = inject(HttpService);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.REPORTS;

  readonly meta = signal<ReportMeta | null>(null);
  readonly detail = signal<ReportDetail | null>(null);
  readonly result = signal<ReportResult | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly running = signal(false);
  readonly runError = signal('');
  readonly busy = signal(false);
  readonly dialogError = signal('');

  // run state
  readonly lang = signal<'en' | 'hi'>('en');
  readonly level = signal(0);
  private k0: string | undefined;
  private k1: string | undefined;
  private page = 1;
  private promptValues: Record<string, unknown> = {};
  /** The saved view in use (undefined: the default view, if the user has one; 0: none). */
  readonly viewId = signal<number | undefined>(undefined);
  readonly hidden = signal<ReadonlySet<string>>(new Set());
  private hiddenFromView = true;

  readonly prompts = computed(() => this.result()?.prompts ?? this.detail()?.prompts ?? []);
  readonly activeView = computed(() => {
    const d = this.detail();
    const id = this.viewId();
    if (!d || id === 0) return null;
    return id === undefined ? (d.myViews.find(v => v.isDefault) ?? null) : (d.myViews.find(v => v.id === id) ?? null);
  });
  readonly viewKey = computed(() => String(this.activeView()?.id ?? 0));
  readonly viewOptions = computed<DropdownItem[]>(() => [
    { value: '0', label: 'No view (as designed)' },
    ...(this.detail()?.myViews ?? []).map(v => ({ value: String(v.id), label: v.name + (v.isDefault ? ' (default)' : '') }))
  ]);

  readonly langTabs = [
    { id: 'en', label: 'English' },
    { id: 'hi', label: 'हिंदी' }
  ];
  readonly scopeTabs = [
    { id: 'level', label: 'This level' },
    { id: 'full', label: 'All levels' }
  ];
  readonly stageOptions: DropdownItem[] = [
    { value: 'Starter', label: 'Starter (temporary)' },
    { value: 'Final', label: 'Final (confirmed)' }
  ];
  readonly formatTabs = computed(() => (this.meta()?.formats ?? ['pdf', 'xlsx', 'csv']).map(f => ({ id: f, label: FORMAT_LABEL[f] ?? f.toUpperCase() })));

  // dialogs
  readonly hiding = signal(false);
  readonly savingView = signal(false);
  readonly downloading = signal(false);
  readonly sharing = signal(false);
  readonly managing = signal(false);
  readonly roles = signal<RoleOption[]>([]);
  readonly roleOptions = computed<DropdownItem[]>(() => this.roles().map(r => ({ value: String(r.id), label: r.name })));
  viewForm = { name: '', headingEn: '', headingHi: '', isDefault: false, asNew: false };
  manageForm = { pinned: false, template: false, stage: 'Starter' };
  format = 'pdf';
  scope = 'level';
  shareRoles: string[] = [];

  constructor() {
    this.api
      .call<unknown>(this.e.META)
      .pipe(map(r => unwrap<ReportMeta>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: m => this.meta.set(m), error: () => {} });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadDetail(true));
  }

  private get id(): string {
    return this.route.snapshot.paramMap.get('id') ?? '';
  }

  can(action: string): boolean {
    return !!this.detail()?.actions?.[action];
  }

  typeLabel(type: keyof typeof REPORT_TYPE_LABEL): string {
    return REPORT_TYPE_LABEL[type] ?? type;
  }

  back(): void {
    void this.router.navigate(['/reports']);
  }

  edit(): void {
    void this.router.navigate(['/reports', this.id, 'edit']);
  }

  private loadDetail(run: boolean): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api
      .call<unknown>(this.e.GET, { id: this.id })
      .pipe(map(r => unwrap<ReportDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          this.detail.set(d);
          this.loading.set(false);
          if (run) this.run();
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The report could not be loaded.');
        }
      });
  }

  /** Generates the current page of the current level. */
  run(): void {
    this.running.set(true);
    this.runError.set('');
    const view = this.viewId();
    this.api
      .call<unknown>(this.e.RUN, {
        id: this.id,
        params: queryParams({
          level: this.level(),
          k0: this.k0,
          k1: this.k1,
          page: this.page,
          view: view && view > 0 ? view : undefined,
          prompts: promptsParam(this.promptValues),
          lang: this.lang()
        })
      })
      .pipe(map(r => unwrap<ReportResult>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.result.set(r);
          this.running.set(false);
          // The view's hidden columns arrive as flags; the screen owns them from here.
          if (this.hiddenFromView) {
            this.hidden.set(new Set(r.columns.filter(c => c.hidden).map(c => c.key)));
            this.hiddenFromView = false;
          }
        },
        error: (err: unknown) => {
          this.running.set(false);
          this.runError.set(err instanceof ApiError ? err.message : 'The report could not be generated.');
        }
      });
  }

  setLang(lang: string): void {
    this.lang.set(lang === 'hi' ? 'hi' : 'en');
    this.run();
  }

  chooseView(key: string): void {
    this.viewId.set(Number(key) || 0);
    this.promptValues = {};
    this.page = 1;
    this.hiddenFromView = true;
    this.run();
  }

  applyPrompts(values: Record<string, unknown>): void {
    this.promptValues = values;
    this.page = 1;
    this.run();
  }

  drill(row: unknown[]): void {
    const drill = this.result()?.drill;
    if (!drill) return;
    const keys = drillKeys(row, drill);
    if (drill.keyParam === 'k0') this.k0 = keys;
    else this.k1 = keys;
    this.k1 = drill.keyParam === 'k0' ? undefined : this.k1;
    this.level.set(drill.nextLevel);
    this.page = 1;
    this.hiddenFromView = true;
    this.run();
  }

  goCrumb(c: ReportCrumb): void {
    this.level.set(c.level);
    if (c.level === 0) {
      this.k0 = undefined;
      this.k1 = undefined;
    } else if (c.level === 1) {
      this.k1 = undefined;
    }
    this.page = 1;
    this.hiddenFromView = true;
    this.run();
  }

  goPage(page: number): void {
    this.page = page;
    this.run();
  }

  // ------------------------------------------------------------------ columns and views

  toggleColumn(key: string, show: boolean): void {
    this.hidden.update(h => {
      const next = new Set(h);
      if (show) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  showAll(): void {
    this.hidden.set(new Set());
  }

  openSaveView(): void {
    const v = this.activeView();
    this.viewForm = {
      name: v?.name ?? 'My view',
      headingEn: v?.headingEn ?? this.result()?.heading ?? '',
      headingHi: v?.headingHi ?? '',
      isDefault: v?.isDefault ?? true,
      asNew: !v
    };
    this.dialogError.set('');
    this.savingView.set(true);
  }

  saveView(): void {
    if (!this.viewForm.name.trim()) return this.dialogError.set('Enter the view name.');
    const v = this.activeView();
    const body = {
      name: this.viewForm.name.trim(),
      headingEn: this.viewForm.headingEn.trim() || null,
      headingHi: this.viewForm.headingHi.trim() || null,
      hiddenColumns: [...this.hidden()],
      filterValues: JSON.parse(promptsParam(this.promptValues) ?? '{}'),
      isDefault: this.viewForm.isDefault
    };
    const request =
      v && !this.viewForm.asNew
        ? this.api.call<unknown>(this.e.VIEW_UPDATE, { id: `${this.id}/views/${v.id}`, body })
        : this.api.call<unknown>(this.e.VIEWS, { id: this.id, body });
    this.busy.set(true);
    request.pipe(map(r => unwrap<ReportView>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.savingView.set(false);
        this.notifications.success('View saved.');
        this.viewId.set(saved?.id ?? undefined);
        this.hiddenFromView = true;
        this.loadDetail(true);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.dialogError.set(err instanceof ApiError ? err.message : 'The view could not be saved.');
      }
    });
  }

  deleteView(v: ReportView): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.VIEW_DELETE, { id: `${this.id}/views/${v.id}` })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifications.success('View deleted.');
          this.viewId.set(0);
          this.hiddenFromView = true;
          this.loadDetail(true);
        },
        error: () => this.busy.set(false)
      });
  }

  // ------------------------------------------------------------------ download

  openDownload(): void {
    this.format = this.meta()?.formats?.[0] ?? 'pdf';
    this.scope = 'level';
    this.dialogError.set('');
    this.downloading.set(true);
  }

  download(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.dialogError.set('');
    const view = this.viewId();
    const format = this.format;
    this.http
      .blob(this.e.EXPORT, {
        id: this.id,
        params: queryParams({
          format,
          scope: this.scope,
          level: this.level(),
          k0: this.k0,
          k1: this.k1,
          view: view && view > 0 ? view : undefined,
          prompts: promptsParam(this.promptValues),
          lang: this.lang()
        }),
        flags: { skipCache: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          this.busy.set(false);
          this.downloading.set(false);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = exportFileName(this.result()?.heading ?? this.detail()?.name ?? 'report', format);
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The file could not be made. Narrow the filters and try again.');
        }
      });
  }

  // ------------------------------------------------------------------ share, menu, template

  openShare(): void {
    this.shareRoles = (this.detail()?.shares ?? []).map(s => String(s.roleId));
    this.dialogError.set('');
    this.sharing.set(true);
    if (this.roles().length) return;
    this.api
      .call<unknown>(API_ENDPOINTS.USER_ROLES.LIST)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r =>
          this.roles.set(
            itemsOf<Record<string, unknown>>(r)
              .map(x => ({ id: Number(x['id'] ?? x['roleId']), name: String(x['name'] ?? x['roleName'] ?? x['id']) }))
              .filter(x => Number.isFinite(x.id))
          ),
        // Without the role list, the current shares are still shown.
        error: () => this.roles.set((this.detail()?.shares ?? []).map(s => ({ id: s.roleId, name: s.roleName })))
      });
  }

  saveShare(): void {
    const d = this.detail();
    if (!d || this.busy()) return;
    this.send(this.api.call<unknown>(this.e.SHARES, { id: d.id, body: { roleIds: this.shareRoles.map(Number) }, ifMatch: d.concurrencyStamp }), 'Sharing saved.', () =>
      this.sharing.set(false)
    );
  }

  openManage(): void {
    const d = this.detail();
    this.manageForm = { pinned: !!d?.pinnedInMenu, template: !!d?.isTemplate, stage: d?.templateStage ?? 'Starter' };
    this.dialogError.set('');
    this.managing.set(true);
  }

  saveManage(): void {
    const d = this.detail();
    if (!d || this.busy()) return;
    const body: Record<string, unknown> = {};
    if (this.can('pin')) body['pinnedInMenu'] = this.manageForm.pinned;
    if (this.can('template')) {
      body['isTemplate'] = this.manageForm.template;
      body['templateStage'] = this.manageForm.template ? this.manageForm.stage : null;
    }
    this.send(this.api.call<unknown>(this.e.STATUS, { id: d.id, body, ifMatch: d.concurrencyStamp }), 'Report updated.', () => this.managing.set(false));
  }

  private send(request: ReturnType<OrderApi['call']>, done: string, close: () => void): void {
    this.busy.set(true);
    this.dialogError.set('');
    request.pipe(map(r => unwrap<ReportDetail>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: d => {
        this.busy.set(false);
        close();
        this.notifications.success(done);
        if (d && typeof d === 'object' && 'concurrencyStamp' in d) this.detail.set(d);
        else this.loadDetail(false);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.dialogError.set(err instanceof ApiError ? err.message : 'The report could not be changed.');
      }
    });
  }
}
