import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  ButtonComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  SwitchComponent
} from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf } from '../orders/order-api';
import { CHANNEL_LABEL, MessageChannel, MessagePreference } from './messaging.models';

/**
 * The signed-in user's message settings (`/message-settings`, GET / PUT /api/messaging/my-preferences): each message
 * category with a switch per channel. Mandatory categories (e.g. OTP and security) stay on; a channel the department
 * switched off for the category cannot be chosen.
 */
@Component({
  selector: 'app-my-message-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, PageHeaderComponent, PageShellComponent, SectionCardComponent, SkeletonComponent, StatusBadgeComponent, SwitchComponent],
  template: `
    <app-page-shell>
      <app-page-header title="Message Settings" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Message Settings' }]">
        @if (dirty()) {
          <button appButton size="sm" type="button" [loading]="busy()" [disabled]="busy()" (click)="save()">Save Settings</button>
        }
      </app-page-header>

      @if (loading()) {
        <app-skeleton shape="cards" [items]="3" label="Loading your message settings" />
      } @else if (error()) {
        <p class="text-sm text-rose-700" role="alert">{{ error() }}</p>
      } @else {
        <app-section-card title="Messages I Receive">
          <p class="mb-4 text-xs text-slate-600">Choose which messages reach you on each channel. Some messages are mandatory and always sent.</p>
          <div class="divide-y divide-slate-200">
            @for (c of prefs(); track c.categoryId) {
              <div class="py-3 grid grid-cols-12 gap-3 items-center">
                <div class="col-span-12 md:col-span-4">
                  <p class="text-[13px] font-semibold text-slate-800">
                    {{ c.name }} @if (c.isMandatory) { <app-status-badge variant="neutral">Mandatory</app-status-badge> }
                  </p>
                  @if (c.description) { <p class="text-[11px] text-slate-500">{{ c.description }}</p> }
                </div>
                <div class="col-span-12 md:col-span-8 flex flex-wrap gap-x-6 gap-y-2">
                  @for (ch of c.channels; track ch.channel) {
                    <span class="flex items-center gap-2 text-[13px] text-slate-700" [class.opacity-50]="!ch.available">
                      <app-switch color="navy" [checked]="ch.enabled && ch.available" [disabled]="c.isMandatory || !ch.available || busy()"
                        [label]="c.name + ' ' + label(ch.channel)" (toggled)="toggle(c, ch.channel, $event)" />
                      {{ label(ch.channel) }}
                    </span>
                  }
                </div>
              </div>
            }
          </div>
        </app-section-card>
      }
    </app-page-shell>
  `
})
export class MyMessageSettingsComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly prefs = signal<MessagePreference[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly dirty = signal(false);

  constructor() {
    this.api.call<unknown>(API_ENDPOINTS.MESSAGING.MY_PREFERENCES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.prefs.set(itemsOf<MessagePreference>(r));
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(err instanceof ApiError ? err.message : 'Your message settings could not be loaded.');
      }
    });
  }

  label(c: MessageChannel): string {
    return CHANNEL_LABEL[c] ?? c;
  }

  toggle(c: MessagePreference, channel: MessageChannel, on: boolean): void {
    this.prefs.update(list =>
      list.map(p => (p.categoryId !== c.categoryId ? p : { ...p, channels: p.channels.map(ch => (ch.channel === channel ? { ...ch, enabled: on } : ch)) }))
    );
    this.dirty.set(true);
  }

  save(): void {
    if (this.busy()) return;
    this.busy.set(true);
    const items = this.prefs()
      .filter(c => !c.isMandatory)
      .flatMap(c => c.channels.filter(ch => ch.available).map(ch => ({ categoryId: c.categoryId, channel: ch.channel, enabled: ch.enabled })));
    this.api
      .call<unknown>(API_ENDPOINTS.MESSAGING.SAVE_MY_PREFERENCES, { body: { items } })
      .pipe(
        map(r => itemsOf<MessagePreference>(r)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: list => {
          this.busy.set(false);
          this.dirty.set(false);
          this.prefs.set(list);
          this.notifications.success('Message settings saved.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.notifications.error(err instanceof ApiError ? err.message : 'Your message settings could not be saved.');
        }
      });
  }
}
