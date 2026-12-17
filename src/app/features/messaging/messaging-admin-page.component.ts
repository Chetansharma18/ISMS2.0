import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  StatusBadgeComponent,
  SwitchComponent,
  TableColumn,
  TableComponent
} from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../orders/order-api';
import {
  CHANNELS,
  CHANNEL_LABEL,
  MessageCategory,
  MessageChannel,
  MessageStep,
  categoryChannelKey
} from './messaging.models';

type Tab = 'templates' | 'categories';

/**
 * Messaging System (`/admin/messaging`): the templates of every workflow step per channel (SMS, e-mail, WhatsApp,
 * in-app) and the message categories (on / off, per channel, mandatory). The message log is its own page
 * (`/admin/message-log`). Backend: /api/messaging (MessageTemplates).
 */
@Component({
  selector: 'app-messaging-admin-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    StatusBadgeComponent,
    SwitchComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header title="Messaging" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Messaging' }]">
        @if (tab() === 'categories') {
          <button appButton size="sm" type="button" (click)="openCategory(null)"><app-icon name="plus" size="sm" /><span>New Category</span></button>
        }
      </app-page-header>

      <app-filter-tabs class="mb-4" [options]="tabs" [value]="tab()" (valueChange)="setTab($any($event))" />

      @if (error()) { <p class="mb-3 text-sm text-rose-700" role="alert">{{ error() }}</p> }

      @switch (tab()) {
        @case ('templates') {
          <app-section-card title="Templates of Each Workflow Step">
            <p class="mb-3 text-xs text-slate-600">
              Each step that sends a message has one template per channel. "Default" sends the built-in text; WhatsApp sends only a written template.
            </p>
            <div class="mb-3 grid grid-cols-12 gap-3">
              <div class="col-span-12 md:col-span-4">
                <input appInput size="sm" class="w-full" placeholder="Search step or module..." [(ngModel)]="stepSearch" aria-label="Search steps" />
              </div>
            </div>
            <app-table [columns]="stepColumns" [data]="stepRows()" [loading]="loading()" itemUnit="steps" [pagination]="false"
              [customTemplates]="{ step: stepTpl, Sms: chTpl, Email: chTpl, WhatsApp: chTpl, InApp: chTpl }" />
          </app-section-card>
        }
        @case ('categories') {
          <app-section-card title="Message Categories">
            <p class="mb-3 text-xs text-slate-600">
              Switching a category or one of its channels off stops those messages for everyone. Users may switch off the categories that are not mandatory.
            </p>
            <app-table [columns]="categoryColumns" [data]="categories()" [loading]="loading()" itemUnit="categories" [pagination]="false"
              [customTemplates]="{ name: catNameTpl, isActive: catActiveTpl, isMandatory: catMandatoryTpl, channels: catChannelsTpl, action: catActionTpl }" />
          </app-section-card>
        }
      }
    </app-page-shell>

    <!-- templates -->
    <ng-template #stepTpl let-row>
      <span class="font-medium text-slate-800">{{ row.step }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.module }} · to {{ row.recipients }} · {{ row.code }}</span>
    </ng-template>
    <ng-template #chTpl let-row let-col="column">
      <div class="flex flex-col items-center gap-1">
        <app-status-badge [variant]="slotBadge(row, col.key)">{{ slotLabel(row, col.key) }}</app-status-badge>
        <button appButton variant="ghost" size="sm" type="button" (click)="editTemplate(row.code, col.key)">Edit</button>
      </div>
    </ng-template>

    <!-- categories -->
    <ng-template #catNameTpl let-row>
      <span class="font-medium text-slate-800">{{ row.name }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.code }} · {{ row.templates }} template(s)</span>
      @if (row.description) { <span class="block text-[11px] text-slate-500">{{ row.description }}</span> }
    </ng-template>
    <ng-template #catActiveTpl let-row>
      <app-switch color="navy" [checked]="row.isActive" [disabled]="busy()" [label]="row.name + ' on'" (toggled)="saveCategory(row, { isActive: $event })" />
    </ng-template>
    <ng-template #catMandatoryTpl let-row>
      <app-switch color="navy" [checked]="row.isMandatory" [disabled]="busy()" [label]="row.name + ' mandatory'" (toggled)="saveCategory(row, { isMandatory: $event })" />
    </ng-template>
    <ng-template #catChannelsTpl let-row>
      <div class="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
        @for (c of channels; track c) {
          <span class="flex items-center gap-1.5">
            <app-switch color="navy" [checked]="row[channelKey(c)]" [disabled]="busy()" [label]="row.name + ' ' + channelLabel(c)"
              (toggled)="saveChannel(row, c, $event)" />
            {{ channelLabel(c) }}
          </span>
        }
      </div>
    </ng-template>
    <ng-template #catActionTpl let-row>
      <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit" aria-label="Edit category" (click)="openCategory(row)">
        <app-icon name="edit" size="sm" />
      </button>
    </ng-template>

    <app-action-modal
      [isOpen]="editing() !== undefined"
      [title]="editing() ? 'Edit Category' : 'New Category'"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      primaryLabel="Save"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="submitCategory()"
      (secondaryAction)="editing.set(undefined)"
      (close)="editing.set(undefined)"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        @if (!editing()) {
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="mc-code">Code* (small letters, digits, - or _)</label>
            <input appInput id="mc-code" class="w-full tabular-nums" maxlength="40" [(ngModel)]="form.code" />
          </div>
        }
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="mc-name">Name*</label>
          <input appInput id="mc-name" class="w-full" maxlength="150" [(ngModel)]="form.name" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="mc-desc">Description</label>
          <textarea appInput id="mc-desc" rows="2" class="w-full" maxlength="500" [(ngModel)]="form.description"></textarea>
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="mc-order">Order</label>
          <input appInput id="mc-order" type="number" class="w-28 tabular-nums" [(ngModel)]="form.sortOrder" />
        </div>
        @if (dialogError()) { <p class="text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>
  `
})
export class MessagingAdminPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.MESSAGING;

  readonly tabs = [
    { id: 'templates', label: 'Templates' },
    { id: 'categories', label: 'Categories' }
  ];
  readonly channels = CHANNELS;
  readonly tab = signal<Tab>('templates');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dialogError = signal('');
  readonly steps = signal<MessageStep[]>([]);
  readonly categories = signal<MessageCategory[]>([]);
  /** undefined: closed; null: new; a category: editing it. */
  readonly editing = signal<MessageCategory | null | undefined>(undefined);
  form = { code: '', name: '', description: '', sortOrder: 0 };
  stepSearch = '';

  readonly stepColumns: TableColumn<MessageStep>[] = [
    { key: 'step', label: 'Workflow Step', type: 'custom', cellClass: 'min-w-[240px]' },
    { key: 'categoryCode', label: 'Category' },
    ...CHANNELS.map(c => ({ key: c, label: CHANNEL_LABEL[c], type: 'custom' as const, align: 'center' as const }))
  ];
  readonly categoryColumns: TableColumn<MessageCategory>[] = [
    { key: 'name', label: 'Category', type: 'custom', cellClass: 'min-w-[200px]' },
    { key: 'isActive', label: 'On', type: 'custom', align: 'center' },
    { key: 'isMandatory', label: 'Mandatory', type: 'custom', align: 'center' },
    { key: 'channels', label: 'Channels', type: 'custom' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly stepRows = () => {
    const q = this.stepSearch.trim().toLowerCase();
    return this.steps().filter(s => !q || [s.step, s.module, s.code, s.categoryCode].some(v => v.toLowerCase().includes(q)));
  };

  constructor() {
    if (this.route.snapshot.queryParamMap.get('tab') === 'categories') this.tab.set('categories');
    this.loadSteps();
    this.loadCategories();
  }

  channelLabel(c: string): string {
    return CHANNEL_LABEL[c as MessageChannel] ?? c;
  }

  channelKey(c: MessageChannel) {
    return categoryChannelKey(c);
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.error.set('');
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }

  private fail(err: unknown, fallback: string): void {
    this.loading.set(false);
    this.busy.set(false);
    this.error.set(err instanceof ApiError ? err.message : fallback);
  }

  // ------------------------------------------------------------------ templates

  private loadSteps(): void {
    this.loading.set(true);
    this.api.call<unknown>(this.e.STEPS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.steps.set(itemsOf<MessageStep>(r));
        this.loading.set(false);
      },
      error: err => this.fail(err, 'The workflow steps could not be loaded.')
    });
  }

  private slot(row: MessageStep, channel: string) {
    return row.channels.find(c => c.channel === channel);
  }

  slotLabel(row: MessageStep, channel: string): string {
    const s = this.slot(row, channel);
    if (s?.templateId) return s.isActive ? 'Custom' : 'Off';
    return s?.defaultBody ? 'Default' : 'Not set';
  }

  slotBadge(row: MessageStep, channel: string) {
    const s = this.slot(row, channel);
    if (s?.templateId) return s.isActive ? 'success' : 'neutral';
    return s?.defaultBody ? 'info' : 'neutral';
  }

  editTemplate(eventCode: string, channel: string): void {
    void this.router.navigate(['/admin/messaging/templates', eventCode, channel]);
  }

  // ------------------------------------------------------------------ categories

  private loadCategories(): void {
    this.api.call<unknown>(this.e.CATEGORIES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => this.categories.set(itemsOf<MessageCategory>(r)),
      error: err => this.fail(err, 'The message categories could not be loaded.')
    });
  }

  saveChannel(row: MessageCategory, channel: MessageChannel, on: boolean): void {
    this.saveCategory(row, { [categoryChannelKey(channel)]: on });
  }

  saveCategory(row: MessageCategory, changes: Record<string, unknown>, close?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.UPDATE_CATEGORY, { id: row.id, body: changes, ifMatch: row.concurrencyStamp })
      .pipe(map(r => unwrap<MessageCategory>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.busy.set(false);
          this.categories.update(list => list.map(c => (c.id === saved.id ? saved : c)));
          close?.();
        },
        error: err => {
          this.busy.set(false);
          if (close) this.dialogError.set(err instanceof ApiError ? err.message : 'The category could not be saved.');
          else this.notifications.error(err instanceof ApiError ? err.message : 'The category could not be saved.');
          this.loadCategories();
        }
      });
  }

  openCategory(row: MessageCategory | null): void {
    this.form = { code: '', name: row?.name ?? '', description: row?.description ?? '', sortOrder: row?.sortOrder ?? this.categories().length + 1 };
    this.dialogError.set('');
    this.editing.set(row);
  }

  submitCategory(): void {
    const row = this.editing();
    if (!this.form.name.trim()) return this.dialogError.set('Give the category a name.');
    const body = { name: this.form.name.trim(), description: this.form.description.trim(), sortOrder: Number(this.form.sortOrder) || 0 };
    if (row) {
      this.saveCategory(row, body, () => this.editing.set(undefined));
      return;
    }
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.CREATE_CATEGORY, { body: { ...body, code: this.form.code.trim().toLowerCase() } })
      .pipe(map(r => unwrap<MessageCategory>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: c => {
          this.busy.set(false);
          this.editing.set(undefined);
          this.categories.update(list => [...list, c]);
          this.notifications.success('Category added.');
        },
        error: err => {
          this.busy.set(false);
          this.dialogError.set(err instanceof ApiError ? err.message : 'The category could not be added.');
        }
      });
  }
}
