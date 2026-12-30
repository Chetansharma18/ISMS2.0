import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { API_ENDPOINTS } from '../../../../core/config/api.config';
import { HttpService } from '../../../../core/http/http.service';
import { AppealPage, EoiAppeal, toAppeal, toAppealPage } from './appeals.util';

/** Where an appeal is handled: the Appeal Authority (every EOI) or the committee of one EOI. */
export type AppealScope = { kind: 'authority' } | { kind: 'committee'; eoiId: number };

export interface AppealListQuery {
  status?: string;
  search?: string;
  eoiId?: number;
  page: number;
  pageSize: number;
}

const QUIET = { skipErrorToast: false, skipCache: true } as const;

/**
 * The department's side of EOI appeals, on the backend's own endpoints:
 * - Appeal Authority (EoiAppeals permission): GET /eoi/appeals, accept / reject;
 * - committee of an EOI: GET /eoi/responses/notices/{eoiId}/appeals, response window, re-decide.
 * Which buttons may be used comes with each appeal (canAuthorityDecide, canSetWindow, canRedecide).
 */
@Injectable({ providedIn: 'root' })
export class AppealsService {
  private readonly http = inject(HttpService);

  list(scope: AppealScope, query: AppealListQuery): Observable<AppealPage> {
    const params: Record<string, string | number> = { page: query.page, pageSize: query.pageSize };
    if (query.status) params['status'] = query.status;
    if (query.search?.trim()) params['search'] = query.search.trim();
    const call$ =
      scope.kind === 'authority'
        ? this.http.call<unknown>(API_ENDPOINTS.EOI_APPEALS.LIST, {
            params: query.eoiId ? { ...params, eoiId: query.eoiId } : params,
            flags: QUIET
          })
        : this.http.call<unknown>(API_ENDPOINTS.EOI_RESPONSES.APPEALS, { id: scope.eoiId, params, flags: QUIET });
    return call$.pipe(map(toAppealPage));
  }

  /** Every appeal matching the filters: page after page of 100 (bounded at 20 pages). */
  listAll(scope: AppealScope, query: Omit<AppealListQuery, 'page' | 'pageSize'>): Observable<EoiAppeal[]> {
    const page = (n: number) => this.list(scope, { ...query, page: n, pageSize: 100 }).pipe(map(p => ({ n, ...p })));
    return page(1).pipe(
      expand(p => (p.n < p.totalPages && p.n < 20 ? page(p.n + 1) : EMPTY)),
      reduce((all, p) => [...all, ...p.items], [] as EoiAppeal[])
    );
  }

  get(scope: AppealScope, appealId: number): Observable<EoiAppeal | null> {
    const call$ =
      scope.kind === 'authority'
        ? this.http.call<unknown>(API_ENDPOINTS.EOI_APPEALS.GET, { id: appealId, flags: QUIET })
        : this.http.call<unknown>(API_ENDPOINTS.EOI_RESPONSES.APPEAL, { id: `${scope.eoiId}/${appealId}`, flags: QUIET });
    return call$.pipe(map(toAppeal));
  }

  /** Appeal Authority: accept (remark optional). */
  accept(appealId: number, remark: string): Observable<EoiAppeal | null> {
    return this.http
      .call<unknown>(API_ENDPOINTS.EOI_APPEALS.ACCEPT, { id: appealId, body: { remark: remark.trim() || null } })
      .pipe(map(toAppeal));
  }

  /** Appeal Authority: reject (remark required). */
  reject(appealId: number, remark: string): Observable<EoiAppeal | null> {
    return this.http.call<unknown>(API_ENDPOINTS.EOI_APPEALS.REJECT, { id: appealId, body: { remark: remark.trim() } }).pipe(map(toAppeal));
  }

  /** Committee approver: set (or extend once) the applicant's response window. */
  setWindow(eoiId: number, appealId: number, body: { start: string; end: string; documents: string[]; comment: string }): Observable<EoiAppeal | null> {
    return this.http
      .call<unknown>(API_ENDPOINTS.EOI_RESPONSES.APPEAL_WINDOW, {
        id: `${eoiId}/${appealId}`,
        body: { start: body.start, end: body.end, documents: body.documents, comment: body.comment.trim() || null }
      })
      .pipe(map(toAppeal));
  }

  /** Committee approver: re-decide the appealed application. */
  redecide(eoiId: number, appealId: number, body: { decision: 'Approved' | 'Rejected'; grade: string; remark: string }): Observable<EoiAppeal | null> {
    return this.http
      .call<unknown>(API_ENDPOINTS.EOI_RESPONSES.APPEAL_REDECIDE, {
        id: `${eoiId}/${appealId}`,
        body: { decision: body.decision, grade: body.grade || null, remark: body.remark.trim() || null }
      })
      .pipe(map(toAppeal));
  }

  document(scope: AppealScope, appealId: number, documentId: number): Observable<Blob> {
    return scope.kind === 'authority'
      ? this.http.blob(API_ENDPOINTS.EOI_APPEALS.DOCUMENT, { id: `${appealId}/${documentId}` })
      : this.http.blob(API_ENDPOINTS.EOI_RESPONSES.APPEAL_DOCUMENT, { id: `${scope.eoiId}/${appealId}/${documentId}` });
  }
}
