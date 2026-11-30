import { Injectable, signal, computed, inject, effect, untracked } from '@angular/core';
import { map } from 'rxjs';
import { PortalNotification } from '../models/portal-notification.model';
import { AuthService } from '../auth/auth.service';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';
import { toItems } from '../http/response-adapter';

/**
 * Bell notifications of the signed-in user (resource `NOTIFICATIONS`). Loads the user's notifications and saves the
 * read state to the server.
 */
@Injectable({
  providedIn: 'root'
})
export class PortalNotificationService {
  private authService = inject(AuthService);
  private http = inject(HttpService);

  readonly notifications = signal<PortalNotification[]>([]);

  /** Total unread count */
  readonly unreadCount = computed(() => {
    return this.notifications().filter(n => !n.isRead).length;
  });

  /** Whether there is at least one unread notification */
  readonly hasUnread = computed(() => this.unreadCount() > 0);

  /** Whether any newly arrived unread notification exists */
  readonly hasNewArrivals = computed(() => {
    return this.notifications().some(n => n.isNew && !n.isRead);
  });

  constructor() {
    // Whenever the signed-in user changes, load that user's notifications.
    effect(() => {
      const user = this.authService.currentUser();
      untracked(() => (user ? this.loadFromApi() : this.notifications.set([])));
    });
  }

  private loadFromApi(): void {
    this.http
      .call<unknown>(API_ENDPOINTS.NOTIFICATIONS.LIST, { flags: { skipLoading: true, skipErrorToast: true } })
      .pipe(map(res => toItems<PortalNotification>(res)))
      .subscribe({ next: list => this.notifications.set(list), error: () => this.notifications.set([]) });
  }

  markAsRead(id: string): void {
    this.notifications.update(list =>
      list.map(n => (n.id === id ? { ...n, isRead: true, isNew: false } : n))
    );
    this.http.call(API_ENDPOINTS.NOTIFICATIONS.MARK_READ, { id, body: {}, flags: { skipLoading: true } }).subscribe({ error: () => {} });
  }

  markAllAsRead(): void {
    this.notifications.update(list =>
      list.map(n => ({ ...n, isRead: true, isNew: false }))
    );
    this.http.call(API_ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ, { body: {}, flags: { skipLoading: true } }).subscribe({ error: () => {} });
  }
}
