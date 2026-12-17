import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type { AuthorityAppeal, AuthorityAppealPage } from './eoi-appeals.model';

const QUIET = { skipErrorToast: true };

/**
 * Appeal Authority API (`/api/eoi/appeals`, EoiAppeals permission). Errors reach the caller as `ApiError` (no toast).
 */
@Injectable({ providedIn: 'root' })
export class EoiAppealsService {
  private readonly http = inject(HttpService);

  list(status: string | null, page = 1, pageSize = 100): Observable<AuthorityAppealPage> {
    return this.http.call<AuthorityAppealPage>(API_ENDPOINTS.EOI_APPEALS.LIST, { params: { status, page, pageSize }, flags: QUIET });
  }

  get(id: number): Observable<AuthorityAppeal> {
    return this.http.call<AuthorityAppeal>(API_ENDPOINTS.EOI_APPEALS.GET, { id, flags: QUIET });
  }

  accept(id: number, remark: string): Observable<AuthorityAppeal> {
    return this.http.call<AuthorityAppeal>(API_ENDPOINTS.EOI_APPEALS.ACCEPT, { id, body: { remark: remark || null }, flags: QUIET });
  }

  reject(id: number, remark: string): Observable<AuthorityAppeal> {
    return this.http.call<AuthorityAppeal>(API_ENDPOINTS.EOI_APPEALS.REJECT, { id, body: { remark }, flags: QUIET });
  }

  document(id: number, documentId: number): Observable<Blob> {
    return this.http.blob(API_ENDPOINTS.EOI_APPEALS.DOCUMENT, { id: `${id}/${documentId}`, flags: QUIET });
  }
}
