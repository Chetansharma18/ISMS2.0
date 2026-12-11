import { Injectable, signal, computed, inject, effect, untracked } from '@angular/core';
import { Subscription, finalize, map } from 'rxjs';
import { PortalNotification } from '../models/portal-notification.model';
import { AuthService, UserRole } from '../auth/auth.service';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';
import { toItems } from '../http/response-adapter';
import { ROLE_NOTIFICATIONS } from '../mock/data/portal-notifications.mock';
import { isMockEnabled } from '../mock/mock.config';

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

/**
<<<<<<< Updated upstream
 * Bell notifications of the signed-in user (resource `NOTIFICATIONS`). Mock mode shows the dummy list of the active
 * role; API mode loads the user's notifications and saves the read state to the server.
=======
 * Whether the backend serves `API_ENDPOINTS.NOTIFICATIONS`. It does not yet (GET /api/notifications is a 404), so the
 * bell does not call it on every page and says notifications are not available. Set to true when the API ships.
 */
export const NOTIFICATIONS_API_AVAILABLE = false;

/** What the bell panel shows besides the list. */
export type NotificationsState = 'unavailable' | 'loading' | 'ready' | 'error';

/**
 * Bell notifications of the signed-in user (resource `NOTIFICATIONS`). Loads the user's notifications and saves the
 * read state to the server.
>>>>>>> Stashed changes
 */
@Injectable({
  providedIn: 'root'
})
export class PortalNotificationService {
  private authService = inject(AuthService);
  private http = inject(HttpService);
  private inFlight: Subscription | null = null;

  readonly notifications = signal<PortalNotification[]>([]);
  readonly loading = signal(false);

  /** 'error' when the last load failed, so the panel does not claim there are no notifications. */
  readonly state = signal<NotificationsState>(NOTIFICATIONS_API_AVAILABLE ? 'loading' : 'unavailable');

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
<<<<<<< Updated upstream
    // Whenever the logged-in user or active role changes, load the notifications of that user / role.
=======
    if (!NOTIFICATIONS_API_AVAILABLE) return;
    // Whenever the signed-in user changes, load that user's notifications.
>>>>>>> Stashed changes
    effect(() => {
      const user = this.authService.currentUser();
      const role: UserRole = user?.role || 'existing_user';
      untracked(() => (this.isMock() ? this.loadRoleNotifications(role) : user ? this.loadFromApi(true) : this.clearNotifications()));
    });
  }

<<<<<<< Updated upstream
  /** Syncs notifications cleanly from the backend API (or mock store when mocked). */
  refresh(): void {
    const user = this.authService.currentUser();
    if (this.isMock()) {
      this.loadRoleNotifications(user?.role || 'existing_user');
      return;
    }
    this.loadFromApi(false);
  }

  private isMock(): boolean {
    return isMockEnabled('NOTIFICATIONS');
  }

  private clearNotifications(): void {
    this.inFlight?.unsubscribe();
    this.inFlight = null;
    this.loading.set(false);
    this.notifications.set([]);
  }

  private loadRoleNotifications(role: UserRole): void {
    const list = ROLE_NOTIFICATIONS[role] || ROLE_NOTIFICATIONS['existing_user'];
    // Deep clone to allow read state mutation
    this.notifications.set(list.map(item => ({ ...item })));
  }

  private loadFromApi(clearOnError: boolean): void {
    this.inFlight?.unsubscribe();
    this.loading.set(true);
    this.inFlight = this.http
      .call<unknown>(API_ENDPOINTS.NOTIFICATIONS.LIST, { flags: { skipLoading: true, skipErrorToast: true } })
      .pipe(
        map(res => toItems(res, toPortalNotification)),
        finalize(() => this.loading.set(false))
      )
      .subscribe({
        next: list => this.notifications.set(list),
        error: () => {
          if (clearOnError) this.notifications.set([]);
=======
  /** Loads the list again (the panel's Retry after a failed load). */
  reload(): void {
    if (NOTIFICATIONS_API_AVAILABLE && this.authService.currentUser()) this.loadFromApi();
  }

  private loadFromApi(): void {
    this.state.set('loading');
    this.http
      .call<unknown>(API_ENDPOINTS.NOTIFICATIONS.LIST, { flags: { skipLoading: true, skipErrorToast: true } })
      .pipe(map(res => toItems<PortalNotification>(res)))
      .subscribe({
        next: list => {
          this.notifications.set(list);
          this.state.set('ready');
        },
        error: () => {
          this.notifications.set([]);
          this.state.set('error');
>>>>>>> Stashed changes
        }
      });
  }

  markAsRead(id: string): void {
    this.notifications.update(list =>
      list.map(n => (n.id === id ? { ...n, isRead: true, isNew: false } : n))
    );
<<<<<<< Updated upstream
    if (!this.isMock()) {
      this.http.call(API_ENDPOINTS.NOTIFICATIONS.MARK_READ, { id, body: {}, flags: { skipLoading: true } }).subscribe({ error: () => {} });
    }
=======
    if (!NOTIFICATIONS_API_AVAILABLE) return;
    this.http.call(API_ENDPOINTS.NOTIFICATIONS.MARK_READ, { id, body: {}, flags: { skipLoading: true } }).subscribe({ error: () => {} });
>>>>>>> Stashed changes
  }

  markAllAsRead(): void {
    this.notifications.update(list =>
      list.map(n => ({ ...n, isRead: true, isNew: false }))
    );
<<<<<<< Updated upstream
    if (!this.isMock()) {
      this.http.call(API_ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ, { body: {}, flags: { skipLoading: true } }).subscribe({ error: () => {} });
    }
=======
    if (!NOTIFICATIONS_API_AVAILABLE) return;
    this.http.call(API_ENDPOINTS.NOTIFICATIONS.MARK_ALL_READ, { body: {}, flags: { skipLoading: true } }).subscribe({ error: () => {} });
>>>>>>> Stashed changes
  }
}
