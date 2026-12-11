import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import type { PortalNotification } from '../../models/portal-notification.model';
import { PortalNotificationService } from '../../services/portal-notification.service';
import { HeaderNotificationComponent } from './header-notification.component';

describe('HeaderNotificationComponent', () => {
  it('syncs notifications from PortalNotificationService when opening the bell dropdown', () => {
    const refresh = vi.fn();
    const markAsRead = vi.fn();
    const markAllAsRead = vi.fn();
    const stub = {
      notifications: signal<PortalNotification[]>([]),
      loading: signal(false),
      unreadCount: signal(0),
      hasNewArrivals: signal(false),
      state: signal('ready'),
      refresh,
      reload: refresh,
      markAsRead,
      markAllAsRead
    };

    TestBed.configureTestingModule({
      imports: [HeaderNotificationComponent],
      providers: [provideRouter([]), { provide: PortalNotificationService, useValue: stub }]
    });

    const fixture = TestBed.createComponent(HeaderNotificationComponent);
    fixture.detectChanges();

    const bellBtn = fixture.nativeElement.querySelector('#portal-notification-bell-btn') as HTMLButtonElement;
    bellBtn.click();
    fixture.detectChanges();

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.isOpen()).toBe(true);

    // Closing the dropdown should not trigger another fetch.
    vi.useFakeTimers();
    try {
      bellBtn.click();
      fixture.detectChanges();
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.isClosing()).toBe(true);

      vi.advanceTimersByTime(180);
      expect(fixture.componentInstance.isOpen()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
