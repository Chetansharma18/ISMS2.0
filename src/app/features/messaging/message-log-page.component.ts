import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { map } from 'rxjs';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  FilterTabsComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  StatusBadgeComponent,
  TableColumn,
  TableComponent, DateInputComponent } from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../orders/order-api';
import { CHANNELS, CHANNEL_LABEL, MessageCategory, MessageChannel, MessageLogItem, MessageLogPage, MessageStep } from './messaging.models';

/**
 * Message Log (`/admin/message-log`, MessageLog): every message the portal queued, filtered by channel, category,
 * workflow step, recipient, dates and status, with the error of a failed one and "Send again".
 * The category and step filters read the Messaging lists when the role may see them (MessageTemplates); without that
 * permission those two filters are simply empty.
 */
@Component({
  selector: 'app-message-log-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateInputComponent, 
    DatePipe,
    FormsModule,
    ButtonComponent,
    DropdownComponent,
    FilterTabsComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    StatusBadgeComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header title="Message Log" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Message Log' }]" />

      @if (error()) { <p class="mb-3 text-sm text-rose-700" role="alert">{{ error() }}</p> }

      <app-section-card title="Messages Sent">
        <div class="mb-3 grid grid-cols-12 gap-3 items-end">
          <div class="col-span-12 sm:col-span-6 lg:col-span-2">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="ml-channel">Channel</label>
            <app-dropdown inputId="ml-channel" size="sm" [options]="channelOptions" [(value)]="channel" [clearable]="true" placeholder="All" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-2">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="ml-category">Category</label>
            <app-dropdown inputId="ml-category" size="sm" [options]="categoryOptions()" [(value)]="category" [clearable]="true" placeholder="All" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-3">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="ml-step">Workflow step</label>
            <app-dropdown inputId="ml-step" size="sm" [options]="stepOptions()" [(value)]="step" [clearable]="true" [searchable]="true" placeholder="All" />
          </div>
          <div class="col-span-12 sm:col-span-6 lg:col-span-2">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="ml-recipient">Recipient</label>
            <input appInput id="ml-recipient" size="sm" class="w-full" placeholder="Mobile, e-mail, SSO ID" [(ngModel)]="recipient" />
          </div>
          <div class="col-span-6 lg:col-span-1">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="ml-from">From</label>
            <app-date-input inputId="ml-from" size="sm" class="w-full" [(ngModel)]="from" />
          </div>
          <div class="col-span-6 lg:col-span-1">
            <label class="block mb-1 text-xs font-semibold text-slate-700" for="ml-to">To</label>
            <app-date-input inputId="ml-to" size="sm" class="w-full" [(ngModel)]="to" />
          </div>
          <div class="col-span-12 lg:col-span-1">
            <button appButton size="sm" type="button" class="w-full" (click)="load(1)">Apply</button>
          </div>
        </div>
        <app-filter-tabs class="mb-3" [options]="statusTabs()" [value]="status()" (valueChange)="setStatus($event)" />
        <app-table [columns]="columns" [data]="log()?.items ?? []" [loading]="loading()" itemUnit="messages" [pagination]="true"
          [pageSize]="log()?.pageSize ?? 50" [totalItems]="log()?.totalCount ?? 0" [page]="log()?.page ?? 1" (pageChange)="load($event)"
          emptyMessage="No messages match."
          [customTemplates]="{ createdAt: dateTpl, channel: channelTpl, message: messageTpl, status: statusTpl, action: actionTpl }" />
      </app-section-card>
    </app-page-shell>

    <ng-template #dateTpl let-row>{{ row.createdAt | date: 'dd/MM/yyyy hh:mm a' }}</ng-template>
    <ng-template #channelTpl let-row>
      <span class="whitespace-nowrap">{{ channelLabel(row.channel) }}</span>
      <span class="block text-[11px] text-slate-500 tabular-nums">{{ row.recipient }}</span>
    </ng-template>
    <ng-template #messageTpl let-row>
      @if (row.subject) { <span class="block text-[12px] font-semibold text-slate-700">{{ row.subject }}</span> }
      <span class="block text-[12px] text-slate-700">{{ row.preview }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.step || row.eventCode || 'Without template' }}{{ row.category ? ' · ' + row.category : '' }}</span>
    </ng-template>
    <ng-template #statusTpl let-row>
      <app-status-badge [variant]="row.status === 'Sent' ? 'success' : row.status === 'Pending' ? 'warning' : 'danger'">
        {{ row.status === 'Dead' ? 'Failed' : row.status }}
      </app-status-badge>
      @if (row.lastError) { <span class="block text-[11px] text-rose-700 max-w-[220px]">{{ row.lastError }}</span> }
    </ng-template>
    <ng-template #actionTpl let-row>
      @if (row.canResend) {
        <button appButton variant="ghost" size="sm" type="button" [disabled]="busy()" (click)="resend(row)">Send again</button>
      }
    </ng-template>
  `
})
export class MessageLogPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.MESSAGING;

  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly log = signal<MessageLogPage | null>(null);
  readonly steps = signal<MessageStep[]>([]);
  readonly categories = signal<MessageCategory[]>([]);
  readonly status = signal('All');

  channel = '';
  category = '';
  step = '';
  recipient = '';
  from = '';
  to = '';

  readonly channelOptions: DropdownItem[] = CHANNELS.map(c => ({ value: c, label: CHANNEL_LABEL[c] }));
  readonly categoryOptions = computed<DropdownItem[]>(() => this.categories().map(c => ({ value: c.code, label: c.name })));
  readonly stepOptions = computed<DropdownItem[]>(() => this.steps().map(s => ({ value: s.code, label: `${s.module} · ${s.step}` })));
  readonly statusTabs = computed(() => {
    const by = this.log()?.byStatus ?? {};
    const total = Object.values(by).reduce((a, b) => a + b, 0);
    return [
      { id: 'All', label: 'All', count: total },
      { id: 'Sent', label: 'Sent', count: by['Sent'] ?? 0 },
      { id: 'Pending', label: 'Waiting', count: by['Pending'] ?? 0 },
      { id: 'Dead', label: 'Failed', count: by['Dead'] ?? 0 }
    ];
  });

  readonly columns: TableColumn<MessageLogItem>[] = [
    { key: 'createdAt', label: 'Queued', type: 'custom', cellClass: 'whitespace-nowrap' },
    { key: 'channel', label: 'Channel / To', type: 'custom' },
    { key: 'message', label: 'Message', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'attempts', label: 'Tries', align: 'center' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  constructor() {
    // Filter lists: only with MessageTemplates (GET); quietly empty otherwise.
    this.api.call<unknown>(this.e.STEPS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.steps.set(itemsOf<MessageStep>(r)),
      error: () => {}
    });
    this.api.call<unknown>(this.e.CATEGORIES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.categories.set(itemsOf<MessageCategory>(r)),
      error: () => {}
    });
    this.load(1);
  }

  channelLabel(c: string): string {
    return CHANNEL_LABEL[c as MessageChannel] ?? c;
  }

  setStatus(status: string): void {
    this.status.set(status);
    this.load(1);
  }

  load(page: number): void {
    this.loading.set(true);
    this.error.set('');
    const params: Record<string, string | number> = { page, pageSize: 50 };
    if (this.channel) params['channel'] = this.channel;
    if (this.category) params['category'] = this.category;
    if (this.step) params['eventCode'] = this.step;
    if (this.recipient.trim()) params['recipient'] = this.recipient.trim();
    if (this.from) params['from'] = this.from;
    if (this.to) params['to'] = this.to;
    if (this.status() !== 'All') params['status'] = this.status();
    this.api
      .call<unknown>(this.e.LOG, { params })
      .pipe(map(r => unwrap<MessageLogPage>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.log.set(p);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(err instanceof ApiError ? err.message : 'The message log could not be loaded.');
        }
      });
  }

  resend(row: MessageLogItem): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.RESEND, { id: row.id, body: {} })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifications.success('The message is queued again.');
          this.load(this.log()?.page ?? 1);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.error.set(err instanceof ApiError ? err.message : 'The message could not be queued again.');
        }
      });
  }
}
