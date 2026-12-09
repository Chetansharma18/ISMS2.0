import { Injectable, inject } from '@angular/core';
import { Observable, finalize, of, shareReplay, tap } from 'rxjs';
import { StorageService } from '../services/storage.service';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const DEFAULT_TTL_MS = 30_000;
const NON_CACHEABLE_PATH_RE = /\/(auth|notifications|download|zip|template|result-order|view-token)(\/|$|\?)/i;

/**
 * Centralized session-scoped GET deduplication and short-lived response cache.
 * - Prevents duplicate concurrent GET requests for the same URL + query + role/user.
 * - Prevents 429 rate-limit bursts when switching rapidly between pages that share lookups
 *   (e.g., /users, /roles, /master/schemes, /master/sectors).
 * - Automatically invalidated on mutations (POST/PUT/PATCH/DELETE) and session/role changes.
 */
@Injectable({ providedIn: 'root' })
export class ApiReadCacheService {
  private readonly storage = inject(StorageService);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inFlight = new Map<string, Observable<unknown>>();

  isCacheable(url: string): boolean {
    return !NON_CACHEABLE_PATH_RE.test(url);
  }

  getOrFetch<T>(urlWithParams: string, factory: () => Observable<T>, ttlMs = DEFAULT_TTL_MS): Observable<T> {
    const key = this.scopedKey(urlWithParams);
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > now) {
      return of(cached.value as T);
    }
    if (cached) {
      this.cache.delete(key);
    }

    const existing = this.inFlight.get(key);
    if (existing) {
      return existing as Observable<T>;
    }

    const req$ = factory().pipe(
      tap(res => {
        this.cache.set(key, { value: res, expiresAt: Date.now() + ttlMs });
      }),
      finalize(() => {
        this.inFlight.delete(key);
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    );

    this.inFlight.set(key, req$);
    return req$;
  }

  invalidateForMutation(url: string): void {
    const basePath = this.resourcePrefix(url);
    for (const key of this.cache.keys()) {
      if (key.includes(basePath)) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }

  private scopedKey(urlWithParams: string): string {
    const user = this.storage.getItem<{ id?: string; role?: string }>('isms_user');
    const roles = this.storage.getItem<{ activeRoleId?: number | null }>('isms_session_roles');
    const scope = `${user?.id ?? 'anon'}:${roles?.activeRoleId ?? user?.role ?? 'none'}`;
    return `${scope}|${urlWithParams}`;
  }

  private resourcePrefix(url: string): string {
    const clean = url.split('?')[0].replace(/\/+$/, '');
    const parts = clean.split('/').filter(Boolean);
    // e.g. /api/master/courses/5 -> /api/master/courses ; /api/roles/1/users -> /api/roles
    if (parts.length >= 3 && parts[0] === 'api' && parts[1] === 'master') {
      return `/${parts.slice(0, 3).join('/')}`;
    }
    if (parts.length >= 2 && parts[0] === 'api') {
      return `/${parts.slice(0, 2).join('/')}`;
    }
    return clean;
  }
}
