import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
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
  StatusBadgeComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, fileBody, unwrap } from '../orders/order-api';
import { GrievanceDetailComponent } from './grievance-detail.component';
import {
  GrievanceDetail,
  GrievanceListItem,
  GrievanceOptions,
  GrievancePage,
  attachmentProblem,
  fileSizeLabel,
  grievanceListParams,
  grievanceStatusTabs,
  grievanceStatusVariant
} from './grievance.models';

/**
 * Grievance (`/grievance`, any signed-in user): the user's own grievances, raising a new one (scheme, issue type,
 * title, description, one attachment) and following each (`?id=`): history, adding information, reopening, closing.
 * Backend: /api/grievances (mine, options, raise, steps).
 */
@Component({
  selector: 'app-grievance-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    StatusBadgeComponent,
    TableComponent,
    GrievanceDetailComponent
  ],
  template: `
    @if (selected(); as ticket) {
      <app-grievance-detail [ticket]="ticket" [options]="options()" backLabel="Back to Grievance" (back)="closeTicket()" (changed)="onChanged($event)" />
    } @else {
      <app-page-shell>
        <app-page-header
          title="Grievance"
          [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Grievance' }]"
          [searchable]="true"
          searchPlaceholder="Search ticket no., title, description, scheme..."
          [searchQuery]="search"
          (searchQueryChange)="onSearch($event)"
        >
          <button appButton size="sm" type="button" [disabled]="!options()" (click)="openRaise()">
            <app-icon name="plus" size="sm" /><span>Raise Grievance</span>
          </button>
        </app-page-header>

        @if (error()) { <p class="mb-3 text-sm text-rose-700" role="alert">{{ error() }}</p> }

        <div class="mb-3 grid grid-cols-12 gap-3 items-end">
          <div class="col-span-12 sm:col-span-6 lg:col-span-4">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="g-scheme">Scheme</label>
            <app-dropdown inputId="g-scheme" size="sm" [options]="schemeFilterOptions()" [value]="schemeFilter" [clearable]="true" [searchable]="true"
              placeholder="All" (valueChange)="schemeFilter = $event; load(1)" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-3">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="g-type">Issue Type</label>
            <app-dropdown inputId="g-type" size="sm" [options]="issueTypeOptions()" [value]="issueTypeFilter" [clearable]="true" placeholder="All"
              (valueChange)="issueTypeFilter = $event; load(1)" />
          </div>
        </div>

        <app-filter-tabs class="mb-3" [options]="statusTabs()" [value]="status()" (valueChange)="setStatus($event)" />

        <app-table [columns]="columns" [data]="page()?.items ?? []" [loading]="loading()" itemUnit="grievances" [pagination]="true"
          [pageSize]="page()?.pageSize ?? 20" [totalItems]="page()?.totalCount ?? 0" [page]="page()?.page ?? 1" (pageChange)="load($event)"
          emptyMessage="No grievances yet. Use Raise Grievance to send one to the department."
          [customTemplates]="{ ticketNo: ticketTpl, createdAt: dateTpl, title: titleTpl, status: statusTpl, action: actionTpl }" />
      </app-page-shell>
    }

    <ng-template #ticketTpl let-row><span class="font-medium text-slate-800 tabular-nums whitespace-nowrap">{{ row.ticketNo }}</span></ng-template>
    <ng-template #dateTpl let-row><span class="whitespace-nowrap">{{ row.createdAt | date: 'dd/MM/yyyy hh:mm a' }}</span></ng-template>
    <ng-template #titleTpl let-row>
      <span class="block font-medium text-slate-800">{{ row.title }}</span>
      <span class="block text-[11px] text-slate-500 line-clamp-2">{{ row.schemeName || 'General' }} · {{ row.description }}</span>
    </ng-template>
    <ng-template #statusTpl let-row><app-status-badge [variant]="statusVariant(row.status)">{{ row.statusLabel }}</app-status-badge></ng-template>
    <ng-template #actionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View grievance" (click)="openTicket(row.id)">
        <app-icon name="eye" size="sm" />
      </button>
    </ng-template>

    <input #picker type="file" class="hidden" [attr.accept]="accept()" (change)="pick($event)" />
    <app-action-modal
      [isOpen]="raising()"
      title="Raise Grievance"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Submit"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="submit()"
      (secondaryAction)="raising.set(false)"
      (close)="raising.set(false)"
    >
      @if (options(); as o) {
        <div class="mt-4 space-y-3 text-left text-[13px]">
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="g-new-scheme">Scheme</label>
            <app-dropdown inputId="g-new-scheme" [options]="schemeOptions()" [(value)]="form.schemeId" [clearable]="true" [searchable]="true"
              placeholder="General (not about one scheme)" />
          </div>
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="g-new-type">Issue Type*</label>
            <app-dropdown inputId="g-new-type" [options]="issueTypeOptions()" [(value)]="form.issueType" placeholder="Choose the issue type" />
          </div>
          <div>
            <div class="flex justify-between items-end mb-1">
              <label class="font-semibold text-slate-700" for="g-new-title">Title*</label>
              <span class="text-[11px] text-slate-500 tabular-nums">{{ form.title.length }}/{{ o.maxTitle }}</span>
            </div>
            <input appInput id="g-new-title" class="w-full" [attr.maxlength]="o.maxTitle" [(ngModel)]="form.title" />
          </div>
          <div>
            <div class="flex justify-between items-end mb-1">
              <label class="font-semibold text-slate-700" for="g-new-desc">Description*</label>
              <span class="text-[11px] text-slate-500 tabular-nums">{{ form.description.length }}/{{ o.maxDescription }}</span>
            </div>
            <textarea appInput id="g-new-desc" rows="5" class="w-full" [attr.maxlength]="o.maxDescription" [(ngModel)]="form.description"></textarea>
          </div>
          <div>
            <span class="block mb-1 font-semibold text-slate-700">Attachment</span>
            <div class="flex flex-wrap items-center gap-2">
              <button appButton variant="outline" size="sm" type="button" (click)="picker.click()">
                <app-icon name="paperclip" size="sm" /><span>{{ file() ? 'Change File' : 'Choose File' }}</span>
              </button>
              @if (file(); as f) {
                <span class="text-slate-700">{{ f.name }} ({{ size(f.size) }})</span>
                <button appButton variant="ghost" size="sm" type="button" (click)="file.set(null)">Remove</button>
              }
            </div>
            <p class="mt-1 text-[11px] text-slate-500">{{ o.attachment.extensions.join(', ').toUpperCase() }}, up to {{ o.attachment.maxSizeMb }} MB.</p>
          </div>
          @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
        </div>
      }
    </app-action-modal>
  `
})
export class GrievanceListComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.GRIEVANCES;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly statusVariant = grievanceStatusVariant;
  readonly options = signal<GrievanceOptions | null>(null);
  readonly page = signal<GrievancePage | null>(null);
  readonly selected = signal<GrievanceDetail | null>(null);
  readonly status = signal('All');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dialogError = signal('');
  readonly raising = signal(false);
  readonly file = signal<File | null>(null);
  search = '';
  schemeFilter = '';
  issueTypeFilter = '';
  form = { schemeId: '', issueType: '', title: '', description: '' };

  readonly schemeOptions = computed<DropdownItem[]>(() => (this.options()?.schemes ?? []).map(s => ({ value: String(s.id), label: s.name })));
  readonly schemeFilterOptions = computed<DropdownItem[]>(() => [{ value: '0', label: 'General' }, ...this.schemeOptions()]);
  readonly issueTypeOptions = computed<DropdownItem[]>(() => (this.options()?.issueTypes ?? []).map(t => ({ value: t.value, label: t.label })));
  readonly statusTabs = computed(() => grievanceStatusTabs(this.options()?.statuses ?? [], this.page()?.byStatus));
  readonly accept = computed(() => (this.options()?.attachment.extensions ?? []).join(','));

  readonly columns: TableColumn<GrievanceListItem>[] = [
    { key: 'ticketNo', label: 'Ticket No.', type: 'custom' },
    { key: 'createdAt', label: 'Raised On', type: 'custom' },
    { key: 'title', label: 'Grievance', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'issueType', label: 'Issue Type', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'View', type: 'custom', align: 'center', width: 'w-px' }
  ];

  constructor() {
    this.api
      .call<unknown>(this.e.OPTIONS)
      .pipe(map(r => unwrap<GrievanceOptions>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: o => this.options.set(o),
        error: (err: unknown) => this.error.set(err instanceof ApiError ? err.message : 'The grievance options could not be loaded.')
      });
    this.load(1);
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(q => {
      const id = Number(q.get('id'));
      if (id > 0) this.fetchTicket(id);
      else this.selected.set(null);
    });
  }

  size(bytes: number): string {
    return fileSizeLabel(bytes);
  }

  onSearch(value: string): void {
    this.search = value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.load(1), 350);
  }

  setStatus(status: string): void {
    this.status.set(status);
    this.load(1);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set('');
    const params = grievanceListParams({
      status: this.status(),
      search: this.search,
      schemeId: this.schemeFilter === '' ? null : Number(this.schemeFilter),
      issueType: this.issueTypeFilter,
      page,
      pageSize: 20
    });
    this.api
      .call<unknown>(this.e.MINE, { params })
      .pipe(map(r => unwrap<GrievancePage>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.page.set(p);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(err instanceof ApiError ? err.message : 'Your grievances could not be loaded.');
        }
      });
  }

  openTicket(id: number): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { id } });
  }

  closeTicket(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
    this.load(this.page()?.page ?? 1);
  }

  private fetchTicket(id: number): void {
    this.api
      .call<unknown>(this.e.GET, { id })
      .pipe(map(r => unwrap<GrievanceDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => this.selected.set(t),
        error: (err: unknown) => {
          this.notifications.error(err instanceof ApiError ? err.message : 'The grievance could not be opened.');
          void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
        }
      });
  }

  onChanged(t: GrievanceDetail): void {
    this.selected.set(t);
  }

  openRaise(): void {
    this.form = { schemeId: '', issueType: '', title: '', description: '' };
    this.file.set(null);
    this.dialogError.set('');
    this.raising.set(true);
  }

  pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    const problem = attachmentProblem(f, this.options()?.attachment);
    this.dialogError.set(problem);
    if (!problem) this.file.set(f);
  }

  submit(): void {
    if (this.busy()) return;
    if (!this.form.issueType) return this.dialogError.set('Choose the issue type.');
    if (!this.form.title.trim()) return this.dialogError.set('Give the grievance a title.');
    if (!this.form.description.trim()) return this.dialogError.set('Describe the grievance.');
    const extra: Record<string, string> = { issueType: this.form.issueType, title: this.form.title.trim(), description: this.form.description.trim() };
    if (this.form.schemeId) extra['schemeId'] = this.form.schemeId;
    const f = this.file();
    let body: FormData;
    if (f) body = fileBody('file', f, extra);
    else {
      body = new FormData();
      for (const [k, v] of Object.entries(extra)) body.append(k, v);
    }
    this.busy.set(true);
    this.dialogError.set('');
    this.api
      .call<unknown>(this.e.RAISE, { body })
      .pipe(map(r => unwrap<GrievanceDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => {
          this.busy.set(false);
          this.raising.set(false);
          this.notifications.success(`Grievance ${t.ticketNo} is registered.`);
          this.load(1);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The grievance could not be submitted.');
        }
      });
  }
}
