import { Injectable, signal, computed, inject, effect, untracked } from '@angular/core';
import { Subscription, finalize, map } from 'rxjs';
import { PortalNotification } from '../models/portal-notification.model';
import { AuthService } from '../auth/auth.service';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';
import { toItems } from '../http/response-adapter';

<<<<<<< HEAD
function formatRelativeTime(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function toPortalNotification(raw: unknown): PortalNotification {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const isRead = Boolean(obj['isRead']);
  const actionUrl = typeof obj['actionUrl'] === 'string' && obj['actionUrl'].trim() ? obj['actionUrl'].trim() : undefined;
  const explicitRoute = typeof obj['route'] === 'string' && obj['route'].trim() ? obj['route'].trim() : undefined;
  const route = explicitRoute ?? (actionUrl && actionUrl.startsWith('/') && !actionUrl.startsWith('//') ? actionUrl : undefined);
  const timeAgo =
    typeof obj['timeAgo'] === 'string' && obj['timeAgo'].trim()
      ? obj['timeAgo'].trim()
      : formatRelativeTime(obj['createdAtUtc'] ?? obj['createdAt']);

  return {
    id: String(obj['id'] ?? ''),
    title: String(obj['title'] ?? ''),
    message: String(obj['message'] ?? ''),
    timeAgo,
    isRead,
    isNew: typeof obj['isNew'] === 'boolean' ? obj['isNew'] : !isRead,
    route,
    actionUrl: route ? undefined : actionUrl,
    category: typeof obj['category'] === 'string' ? obj['category'] : undefined
  };
}

/** Bell notifications of the signed-in user, from the API; the read state is saved to the server. */
=======
/**
 * Bell notifications of the signed-in user (resource `NOTIFICATIONS`). Loads the user's notifications and saves the
 * read state to the server.
 */
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
@Injectable({
  providedIn: 'root'
})
export class PortalNotificationService {
  private authService = inject(AuthService);
  private http = inject(HttpService);
  private inFlight: Subscription | null = null;

  readonly notifications = signal<PortalNotification[]>([]);
  readonly loading = signal(false);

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
<<<<<<< HEAD
      untracked(() => (user ? this.loadFromApi(true) : this.clearNotifications()));
    });
  }

  /** Syncs notifications from the backend API. */
  refresh(): void {
    this.loadFromApi(false);
  }

  private clearNotifications(): void {
    this.inFlight?.unsubscribe();
    this.inFlight = null;
    this.loading.set(false);
    this.notifications.set([]);
  }

  private loadFromApi(clearOnError: boolean): void {
    this.inFlight?.unsubscribe();
    this.loading.set(true);
    this.inFlight = this.http
=======
      untracked(() => (user ? this.loadFromApi() : this.notifications.set([])));
    });
  }

  private loadFromApi(): void {
    this.http
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
      .call<unknown>(API_ENDPOINTS.NOTIFICATIONS.LIST, { flags: { skipLoading: true, skipErrorToast: true } })
      .pipe(
        map(res => toItems(res, toPortalNotification)),
        finalize(() => this.loading.set(false))
      )
      .subscribe({
        next: list => this.notifications.set(list),
        error: () => {
          if (clearOnError) this.notifications.set([]);
        }
      });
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
