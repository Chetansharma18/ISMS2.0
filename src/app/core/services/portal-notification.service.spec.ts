import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../auth/auth.service';
import { buildApiUrl } from '../config/api.config';
import { provideApiHttp } from '../http/http.providers';
import { isMockEnabled, setResourceMock } from '../mock/mock.config';
import { PortalNotificationService, toPortalNotification } from './portal-notification.service';

describe('PortalNotificationService', () => {
  let service: PortalNotificationService;
  let backend: HttpTestingController;
  let auth: AuthService;
  let wasMocked: boolean;

  beforeEach(() => {
    wasMocked = isMockEnabled('NOTIFICATIONS');
    setResourceMock('NOTIFICATIONS', false);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideApiHttp(), provideHttpClientTesting()]
    });
    auth = TestBed.inject(AuthService);
    backend = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PortalNotificationService);
  });

  afterEach(() => {
    backend.verify();
    setResourceMock('NOTIFICATIONS', wasMocked);
  });

  it('normalizes backend NoticeDto records into PortalNotification items', () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const mapped = toPortalNotification({
      id: 42,
      title: 'OTR Submitted',
      message: 'Your registration is under review.',
      createdAtUtc: fiveMinutesAgo,
      actionUrl: '/registration',
      isRead: false
    });

    expect(mapped).toMatchObject({
      id: '42',
      title: 'OTR Submitted',
      message: 'Your registration is under review.',
      timeAgo: '5m ago',
      isRead: false,
      isNew: true,
      route: '/registration'
    });
  });

  it('syncs notifications from GET /api/notifications on refresh and marks read via PATCH/POST', () => {
    auth.currentUser.set({
      id: 'u1',
      ssoId: 'RJ.USER',
      label: 'Test User',
      subLabel: 'TP',
      role: 'existing_user',
      isProfileComplete: true
    });
    TestBed.flushEffects();

    const initialReq = backend.expectOne(buildApiUrl('/notifications'));
    expect(initialReq.request.method).toBe('GET');
    initialReq.flush({ items: [], totalCount: 0, unreadCount: 0 });
    expect(service.notifications()).toEqual([]);

    service.refresh();
    const syncReq = backend.expectOne(buildApiUrl('/notifications'));
    expect(syncReq.request.method).toBe('GET');
    syncReq.flush({
      items: [
        {
          id: 7,
          title: 'Notice Published',
          message: 'New EOI notice is open.',
          createdAtUtc: new Date().toISOString(),
          actionUrl: '/tenders',
          isRead: false
        }
      ],
      totalCount: 1,
      unreadCount: 1
    });

    expect(service.notifications()).toHaveLength(1);
    expect(service.unreadCount()).toBe(1);
    expect(service.notifications()[0].route).toBe('/tenders');

    service.markAsRead('7');
    const readReq = backend.expectOne(buildApiUrl('/notifications/7/read'));
    expect(readReq.request.method).toBe('PATCH');
    readReq.flush({ success: true, found: true, noticeId: 7 });
    expect(service.unreadCount()).toBe(0);

    service.markAllAsRead();
    const readAllReq = backend.expectOne(buildApiUrl('/notifications/read-all'));
    expect(readAllReq.request.method).toBe('POST');
    readAllReq.flush({ success: true, updatedCount: 1 });
  });
});
