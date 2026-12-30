import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type {
  BlacklistFormSchema,
  BlacklistMasterDetail,
  BlacklistRecord,
  BlacklistSearchResult
} from './blacklist.model';

const QUIET = { skipErrorToast: true };

/**
 * Live backend integration for Blacklist Master (`/api/master/blacklists`).
 * Supports listing, PAN lookup, blacklisting, detail view with held applications, dynamic form schema, and revoke.
 */
@Injectable({ providedIn: 'root' })
export class BlacklistService {
  private readonly http = inject(HttpService);
  private formCache$?: Observable<BlacklistFormSchema | null>;

  list(params?: { search?: string; isActive?: boolean }): Observable<BlacklistRecord[]> {
    const query: Record<string, string | boolean> = {};
    if (params?.search?.trim()) query['search'] = params.search.trim();
    if (params?.isActive !== undefined) query['isActive'] = params.isActive;
    return this.http.call<BlacklistRecord[] | { items?: BlacklistRecord[] }>(API_ENDPOINTS.BLACKLISTS.LIST, {
      params: Object.keys(query).length ? query : undefined,
      flags: QUIET
    }).pipe(
      map(res => (Array.isArray(res) ? res : (res?.items ?? [])))
    );
  }

  getById(id: number): Observable<BlacklistMasterDetail> {
    return this.http.call<BlacklistMasterDetail>(API_ENDPOINTS.BLACKLISTS.GET, { id, flags: QUIET });
  }

  searchPan(pan: string): Observable<BlacklistSearchResult> {
    return this.http.call<BlacklistSearchResult>(API_ENDPOINTS.BLACKLISTS.SEARCH, {
      params: { pan: pan.trim().toUpperCase() },
      flags: QUIET
    });
  }

  create(pan: string, reason: string): Observable<BlacklistRecord> {
    return this.http.call<BlacklistRecord>(API_ENDPOINTS.BLACKLISTS.CREATE, {
      body: { pan: pan.trim().toUpperCase(), reason: reason.trim() },
      flags: QUIET
    });
  }

  revoke(id: number, reason: string): Observable<BlacklistRecord> {
    return this.http.call<BlacklistRecord>(API_ENDPOINTS.BLACKLISTS.REVOKE, {
      id,
      body: { reason: reason.trim() },
      flags: QUIET
    });
  }

  /** Dynamic form schema from GET /api/master/blacklists/form (cached per session). */
  getFormSchema(): Observable<BlacklistFormSchema | null> {
    if (!this.formCache$) {
      this.formCache$ = this.http
        .call<BlacklistFormSchema>(API_ENDPOINTS.BLACKLISTS.FORM, { flags: QUIET })
        .pipe(
          catchError(() => of(null)),
          shareReplay(1)
        );
    }
    return this.formCache$;
  }
}
