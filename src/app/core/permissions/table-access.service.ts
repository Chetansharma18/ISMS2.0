import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, retry, shareReplay, tap, throwError, timer } from 'rxjs';
import { API_ENDPOINTS } from '../config/api.config';
import { ApiReadCacheService } from '../http/api-read-cache.service';
import { HttpService } from '../http/http.service';
import { StorageService } from '../services/storage.service';
import type { PermittedNavGroup, PermittedTablesState, TableMethod } from './permitted-tables.model';
import {
  MODULE_ROUTE_PREFIX,
  buildNavGroups,
  governingRoute,
  tableAllows,
  tableDescriptionForUrl,
  tableMenuTitleForUrl,
  tableNameFromModuleUrl,
  tablesByRoute,
  toPermittedTablesState
} from './permitted-tables.util';
import { TABLE_SCREENS } from './table-screens';
import { FORBIDDEN_RELOAD_GAP_MS, isPermissionsCacheStale, permissionsVersionChanged } from './permissions-cache.util';
import { isPublicPath, isSignedInPath } from './open-routes.util';
import { TableMetadataService } from './table-metadata.service';
import { PermittedEndpointsRegistry } from './permitted-endpoints.registry';

// v2: tables carry the menu fields (enableInMenu / menuCallingName). Copies under the old key are dropped.
const STORAGE_KEY = 'isms_permitted_tables_v2';
const OLD_STORAGE_KEY = 'isms_permitted_tables';

/** Retries of a failed permissions call, and the wait before each (ms). Only for errors that may pass. */
const PERMISSIONS_RETRIES = 2;
const PERMISSIONS_RETRY_DELAY_MS = 3000;

/** Too many requests (429), no connection (0) or a server error: worth trying again shortly. */
export function isTransientError(error: unknown): boolean {
  const status = error && typeof error === 'object' ? (error as { status?: unknown }).status : undefined;
  return typeof status === 'number' && (status === 0 || status === 429 || status >= 500);
}

/**
 * Table permissions of the signed-in user, from GET /auth/permissions (backend RolePermissions).
 *
 * - Loaded right after sign-in (and after a role switch), cached in sessionStorage, cleared on logout.
 *   A page reload shows the cache at once and fetches the permissions again in the background (AppComponent).
 * - Also reloaded when they may have changed: the backend sends a different `X-Permissions-Version` header on any
 *   response, an API call answers 403, or the cache is older than 15 minutes when the user returns to the tab
 *   (`refreshIfStale`).
 * - `navGroups()` drives the sidebar: only permitted tables that have a screen, grouped by the API's categories.
 * - `can(table, method)` / `canDataKey(dataKey, method)` drive buttons; `tableAccessGuard` drives routes.
 */
@Injectable({ providedIn: 'root' })
export class TableAccessService {
  private readonly http = inject(HttpService);
  private readonly apiCache = inject(ApiReadCacheService);
  private readonly storage = inject(StorageService);
  private readonly tableMetadata = inject(TableMetadataService);

  private readonly state = signal<PermittedTablesState | null>(this.readCache());
  private inFlight$: Observable<void> | null = null;
  /** Version header seen on the permissions response being loaded, stored with it. */
  private incomingVersion: string | null = null;
  private lastForbiddenReload = 0;

  /** True once permissions are known (from the API or the cache). */
  readonly loaded = computed(() => this.state() !== null);
  readonly loading = signal(false);
  /**
   * True when the last GET /auth/permissions failed (after its retries). The cached copy is then dropped: the
   * sidebar, buttons and routes show nothing the backend has not just confirmed, and the sidebar offers a retry.
   */
  readonly failed = signal(false);
  readonly tables = computed(() => this.state()?.tables ?? []);
  readonly categories = computed(() => this.state()?.categories ?? []);
  /** Sidebar groups built from the API response. */
  readonly navGroups = computed<PermittedNavGroup[]>(() => buildNavGroups(this.state(), TABLE_SCREENS));

  private readonly routeTables = tablesByRoute(TABLE_SCREENS);
  private readonly primaryRouteTables = tablesByRoute(TABLE_SCREENS, false);

  constructor() {
    // Every API call goes to the endpoint this response gives its table (HttpService).
    inject(PermittedEndpointsRegistry).connect(() => this.tables());
  }

  /** Loads the permissions from the API (parallel callers share one request). */
  load(): Observable<void> {
    if (!this.storage.getItem('isms_user')) return of(undefined);
    this.inFlight$ ??= this.http
      .call<unknown>(API_ENDPOINTS.AUTH.PERMISSIONS, { flags: { skipErrorToast: true } })
      .pipe(
        retry({
          count: PERMISSIONS_RETRIES,
          delay: (error, attempt) =>
            isTransientError(error) ? timer(attempt * PERMISSIONS_RETRY_DELAY_MS) : throwError(() => error)
        }),
        map(res => ({ ...toPermittedTablesState(res), version: this.incomingVersion })),
        tap({
          next: state => {
            this.state.set(state);
            this.failed.set(false);
            this.storage.setSessionItem(STORAGE_KEY, state);
          },
          // Never keep showing permissions the backend did not confirm.
          error: () => {
            this.state.set(null);
            this.failed.set(true);
          }
        }),
        map(() => undefined),
        finalize(() => {
          this.inFlight$ = null;
          this.loading.set(false);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    this.loading.set(true);
    return this.inFlight$;
  }

  /** Reloads in the background. When the call fails the cached permissions are dropped (`failed()`). */
  refresh(): void {
    this.load().subscribe({ error: () => {} });
  }

  /** Reloads only when the cache is older than the allowed age (page reload, user returns to the tab). */
  refreshIfStale(now: number = Date.now()): void {
    if (!this.loaded() || this.inFlight$) return;
    if (isPermissionsCacheStale(this.state(), now)) this.refresh();
  }

  /**
   * Called by `permissionsSyncInterceptor` for every API response that carries the version header.
   * The permissions response itself records the version; any other response reloads when it differs.
   */
  noteVersion(version: string | null, fromPermissionsRequest: boolean): void {
    if (fromPermissionsRequest) {
      this.incomingVersion = version?.trim() || null;
      return;
    }
    if (!this.inFlight$ && permissionsVersionChanged(this.state(), version)) {
      this.apiCache.clear();
      this.refresh();
    }
  }

  /** Called on a 403: the role may have lost access, so reload (at most once per short window). */
  noteForbidden(now: number = Date.now()): void {
    if (!this.loaded() || this.inFlight$) return;
    if (now - this.lastForbiddenReload < FORBIDDEN_RELOAD_GAP_MS) return;
    this.lastForbiddenReload = now;
    this.apiCache.clear();
    this.refresh();
  }

  /** Resolves once permissions are known: true when they are, false when they could not be loaded. */
  ensureLoaded(): Observable<boolean> {
    if (this.loaded()) return of(true);
    return this.load().pipe(
      map(() => true),
      catchError(() => of(false))
    );
  }

  /** True when the user may use the method on the backend table. */
  can(tableName: string, method: TableMethod = 'GET'): boolean {
    return tableAllows(this.state(), tableName, method);
  }

  /** The same check for a screen's DataEngine key (true when no table is mapped to the key). */
  canDataKey(dataKey: string | undefined, method: TableMethod): boolean {
    if (!dataKey) return true;
    const tables = Object.entries(TABLE_SCREENS)
      .filter(([, screen]) => screen.dataKey === dataKey)
      .map(([tableName]) => tableName);
    return tables.length === 0 || tables.some(t => this.can(t, method));
  }

  /** The screen route that governs a URL, or null when the URL is not tied to a backend table. */
  governingRoute(url: string): string | null {
    if (tableNameFromModuleUrl(url) !== null) return MODULE_ROUTE_PREFIX;
    return governingRoute(url, this.routeTables.keys());
  }

  /**
   * True when the signed-in user may open the screen at the URL: the landing, sign-in and profile pages, or a screen
   * whose backend table the user may read. Any other screen (no table, or a table not permitted) is closed.
   */
  canOpenUrl(url: string): boolean {
    if (isPublicPath(url) || isSignedInPath(url)) return true;
    const moduleTable = tableNameFromModuleUrl(url);
    if (moduleTable !== null) return this.can(moduleTable, 'GET');
    const route = this.governingRoute(url);
    if (!route) return false;
    if (route === '/registration') {
      const otrTables = [...(this.routeTables.get(route) ?? []), 'OtrMeAuthorizedPerson', 'OtrMeBankDetails'];
      return otrTables.some(t => this.can(t, 'GET') || this.can(t, 'PUT') || this.can(t, 'POST'));
    }
    return (this.routeTables.get(route) ?? []).some(t => this.can(t, 'GET'));
  }

  /** The permitted table with this name (for the generic module page), or undefined. */
  table(tableName: string) {
    const wanted = tableName.toLowerCase();
    return this.tables().find(t => t.tableName.toLowerCase() === wanted);
  }

  /** Backend description of the permitted table governing `url`, or empty string when none. */
  descriptionForUrl(url: string): string {
    return tableDescriptionForUrl(this.state(), url, this.routeTables);
  }

  /** Dynamic sidebar menu label (`menuCallingName`) of the permitted table(s) governing `url`, or '' when unset. */
  menuTitleForUrl(url: string): string {
    return tableMenuTitleForUrl(this.state(), url, this.primaryRouteTables);
  }

  /** The first link of the permission-driven sidebar, or null when the user has none. */
  firstPermittedRoute(): string | null {
    return this.navGroups()[0]?.items[0]?.route ?? null;
  }

  clear(): void {
    this.state.set(null);
    this.failed.set(false);
    this.incomingVersion = null;
    this.storage.removeSessionItem(STORAGE_KEY);
    this.dropOldCaches();
    this.tableMetadata.clear();
  }

  /** The tab's cached permissions. Drops the copies older builds kept (localStorage, pre-menu format). */
  private readCache(): PermittedTablesState | null {
    this.dropOldCaches();
    return this.storage.getSessionItem<PermittedTablesState>(STORAGE_KEY);
  }

  private dropOldCaches(): void {
    this.storage.removeItem(OLD_STORAGE_KEY);
    this.storage.removeSessionItem(OLD_STORAGE_KEY);
  }
}
