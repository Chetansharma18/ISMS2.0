import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  inject,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PortalNotificationService } from '../../services/portal-notification.service';
import { PortalNotification } from '../../models/portal-notification.model';
import { ClickOutsideDirective } from '../../../shared/directives/click-outside.directive';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-header-notification',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, ClickOutsideDirective, ButtonComponent, IconComponent],
  host: {
    class: 'relative block'
  },
  template: `
    <div class="relative inline-block text-left" (appClickOutside)="closeDropdown()">
      <!-- Notification Bell Trigger -->
      <button
        appButton
        iconOnly
        [variant]="isOpen() && !isClosing() ? 'secondary' : 'outline'"
        type="button"
        id="portal-notification-bell-btn"
        (click)="toggleDropdown()"
        class="relative"
        [attr.aria-expanded]="isOpen() && !isClosing()"
        aria-haspopup="dialog"
        aria-label="Notifications"
        [title]="unreadCount() > 0 ? (unreadCount() + ' unread notifications') : 'Notifications'"
      >
        <!-- Bell Icon -->
        <app-icon name="bell" size="auto" [stroke]="2" class="w-4 h-4 sm:w-[18px] sm:h-[18px]" />

        <!-- Unread Count Badge -->
        @if (unreadCount() > 0) {
          <span
            class="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[17px] h-[17px] px-1 text-[9.5px] font-bold text-white bg-[#EA580C] rounded-full shadow-xs ring-2 ring-white"
            aria-hidden="true"
          >
            {{ unreadCount() > 9 ? '9+' : unreadCount() }}

            @if (hasNewArrivals()) {
              <span class="absolute inset-0 rounded-full bg-[#EA580C] animate-ping opacity-70"></span>
            }
          </span>
        }
      </button>

      <!-- Connected Expanding Notification Popover -->
      @if (isOpen()) {
        <div
          class="absolute right-0 top-full mt-3 w-[340px] sm:w-[420px] max-w-[calc(100vw-24px)] z-[120]"
          [class.notification-popover-expand]="!isClosing()"
          [class.notification-popover-collapse]="isClosing()"
          role="dialog"
          aria-label="Notifications"
        >
          <!-- Connector Arrow pointing to the bell button -->
          <div
            class="absolute -top-1.5 right-[16px] w-3 h-3 rotate-45 bg-[#FCF8FA] border-l border-t border-[#EADCE2] z-10"
            aria-hidden="true"
          ></div>

          <div class="relative bg-white border border-[#EADCE2] rounded-xl shadow-2xl overflow-hidden flex flex-col font-sans">
            <!-- Header: Title, Mark all read, and Close -->
            <div class="px-4 py-3 bg-[#FCF8FA] border-b border-[#EADCE2] flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <app-icon name="bell" size="sm" [stroke]="2" class="text-[#7C0E44]" />
                <span class="text-xs sm:text-sm font-bold text-[#7C0E44]">Notifications</span>
                @if (unreadCount() > 0) {
                  <span class="text-[10px] font-bold px-1.5 py-0.5 bg-[#EA580C]/15 text-[#C2410C] rounded-full">
                    {{ unreadCount() }} New
                  </span>
                }
              </div>

              <div class="flex items-center gap-1">
                @if (unreadCount() > 0) {
                  <button
                    appButton
                    variant="ghost"
                    size="xs"
                    type="button"
                    (click)="markAllAsRead()"
                  >
                    Mark all read
                  </button>
                }
                <button
                  appButton
                  variant="ghost"
                  size="xs"
                  iconOnly
                  type="button"
                  (click)="closeDropdown()"
                  aria-label="Close notifications"
                  title="Close"
                >
                  <app-icon name="close" size="sm" [stroke]="2" />
                </button>
              </div>
            </div>

            <!-- Notification Items List -->
            <div class="max-h-[380px] overflow-y-auto divide-y divide-[#EADCE2] overscroll-contain">
              @for (item of notifications(); track item.id) {
                <div
                  (click)="onItemClick(item)"
                  class="p-3.5 transition-colors cursor-pointer flex items-start gap-3 border-l-[3px]"
                  [ngClass]="!item.isRead 
                    ? 'bg-[#FAF2F5] hover:bg-[#F8EDF1] border-l-[#7C0E44]' 
                    : 'bg-white hover:bg-slate-50 border-l-transparent'"
                >
                  <!-- Unread status dot -->
                  <div class="pt-1 shrink-0">
                    @if (!item.isRead) {
                      <span class="block w-2 h-2 rounded-full bg-[#EA580C]"></span>
                    } @else {
                      <span class="block w-2 h-2 rounded-full bg-slate-300"></span>
                    }
                  </div>

                  <!-- Main Content -->
                  <div class="flex-1 min-w-0">
                    <div class="flex items-baseline justify-between gap-2">
                      <h4
                        class="text-xs leading-snug m-0 truncate"
                        [ngClass]="!item.isRead ? 'font-bold text-[#7C0E44]' : 'font-medium text-[#25212A]'"
                      >
                        {{ item.title }}
                      </h4>
                      <span class="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                        {{ item.timeAgo }}
                      </span>
                    </div>

                    <p class="text-[11.5px] text-slate-600 mt-1 leading-relaxed m-0">
                      {{ item.message }}
                    </p>
                  </div>
                </div>
<<<<<<< Updated upstream
              } @empty {
                <div class="py-10 px-4 text-center">
                  <div class="mx-auto mb-2.5 w-10 h-10 rounded-full bg-[#FCF8FA] border border-[#EADCE2] text-[#7C0E44]/60 flex items-center justify-center">
                    <app-icon name="bell" size="sm" [stroke]="1.75" />
                  </div>
                  <p class="text-xs text-slate-500 m-0">No notifications at the moment.</p>
                </div>
              }
            </div>
=======
              </div>
            } @empty {
              <div class="py-8 px-4 text-center">
                @switch (state()) {
                  @case ('unavailable') {
                    <p class="text-xs text-slate-500 m-0">Notifications are not available yet.</p>
                  }
                  @case ('loading') {
                    <p class="text-xs text-slate-500 m-0">Loading notifications...</p>
                  }
                  @case ('error') {
                    <p class="text-xs text-slate-500 m-0">Notifications could not be loaded.</p>
                    <button appButton variant="outline" size="sm" type="button" class="mt-3" (click)="reload()">Retry</button>
                  }
                  @default {
                    <p class="text-xs text-slate-500 m-0">No notifications at the moment.</p>
                  }
                }
              </div>
            }
>>>>>>> Stashed changes
          </div>
        </div>
      }
    </div>
  `
})
export class HeaderNotificationComponent {
  private notificationService = inject(PortalNotificationService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  readonly isOpen = signal<boolean>(false);
  readonly isClosing = signal<boolean>(false);

  readonly notifications = this.notificationService.notifications;
  readonly loading = this.notificationService.loading;
  readonly unreadCount = this.notificationService.unreadCount;
  readonly hasNewArrivals = this.notificationService.hasNewArrivals;
  readonly state = this.notificationService.state;

  reload(): void {
    this.notificationService.reload();
  }

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.clearCloseTimer();
        this.isClosing.set(false);
        this.isOpen.set(false);
      });

    this.destroyRef.onDestroy(() => this.clearCloseTimer());
  }

  @HostListener('keydown.escape')
  onEscape(): void {
    if (this.isOpen() && !this.isClosing()) {
      this.closeDropdown();
    }
  }

  toggleDropdown(): void {
    if (this.isOpen() && !this.isClosing()) {
      this.closeDropdown();
    } else {
      this.clearCloseTimer();
      this.isClosing.set(false);
      this.isOpen.set(true);
      this.notificationService.refresh();
    }
  }

  closeDropdown(): void {
    if (!this.isOpen() || this.isClosing()) return;
    this.isClosing.set(true);
    this.clearCloseTimer();
    this.closeTimer = setTimeout(() => {
      this.isOpen.set(false);
      this.isClosing.set(false);
      this.closeTimer = null;
    }, 180);
  }

  private clearCloseTimer(): void {
    if (this.closeTimer !== null) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
  }

  markAllAsRead(): void {
    this.notificationService.markAllAsRead();
  }

  onItemClick(item: PortalNotification): void {
    this.notificationService.markAsRead(item.id);
    this.closeDropdown();
    if (item.route) {
      this.router.navigateByUrl(item.route);
    } else if (item.actionUrl && /^https?:\/\//i.test(item.actionUrl)) {
      window.open(item.actionUrl, '_blank', 'noopener');
    }
  }
}
