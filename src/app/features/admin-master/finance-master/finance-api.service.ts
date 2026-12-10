import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import type {
  CourseFinance, CourseFinanceRequest, FinanceForm, FinanceHistory, FinanceList, FinanceType, FinanceTypeCode, SchemeFinance, SchemeFinanceRequest
} from './finance.models';

const quiet = { skipErrorToast: true };
type AnyFinance = SchemeFinance | CourseFinance;
const ep = (type: FinanceTypeCode) => (type === 'scheme' ? API_ENDPOINTS.FINANCE_SCHEMES : API_ENDPOINTS.FINANCE_COURSES);

/** Calls of the Finance Master API. Edits, deletes and approvals send the record's concurrency stamp as If-Match. */
@Injectable({ providedIn: 'root' })
export class FinanceApiService {
  private readonly http = inject(HttpService);

  types(): Observable<FinanceType[]> {
    return this.http.call(API_ENDPOINTS.FINANCE.TYPES, { flags: quiet });
  }

  list<T extends AnyFinance>(type: FinanceTypeCode, params: Record<string, string | number>): Observable<FinanceList<T>> {
    return this.http.call(ep(type).LIST, { params, flags: quiet });
  }

  /** The draft form; for Course Finance, `eoiId` limits the courses to the ones not priced for that EOI and `courseId` adds its Course Master facts. */
  form(type: FinanceTypeCode, eoiId?: number | null, courseId?: number | null): Observable<FinanceForm> {
    const params: Record<string, number> = {};
    if (eoiId) params['eoiId'] = eoiId;
    if (courseId) params['courseId'] = courseId;
    return this.http.call(ep(type).FORM, { params, flags: quiet });
  }

  history<T extends AnyFinance>(type: FinanceTypeCode, id: number): Observable<FinanceHistory<T>> {
    return this.http.call(ep(type).HISTORY, { id, flags: quiet });
  }

  add<T extends AnyFinance>(type: FinanceTypeCode, body: SchemeFinanceRequest | CourseFinanceRequest): Observable<T> {
    return this.http.call(ep(type).ADD, { body, flags: quiet });
  }

  save<T extends AnyFinance>(type: FinanceTypeCode, row: AnyFinance, body: SchemeFinanceRequest | CourseFinanceRequest): Observable<T> {
    return this.http.call(ep(type).SAVE, { id: row.id, body, headers: { 'If-Match': row.concurrencyStamp }, flags: quiet });
  }

  remove(type: FinanceTypeCode, row: AnyFinance): Observable<void> {
    return this.http.call(ep(type).DELETE, { id: row.id, headers: { 'If-Match': row.concurrencyStamp }, flags: quiet });
  }

  approve<T extends AnyFinance>(type: FinanceTypeCode, row: AnyFinance): Observable<T> {
    return this.http.call(ep(type).APPROVE, { id: row.id, headers: { 'If-Match': row.concurrencyStamp }, flags: quiet });
  }

  revise<T extends AnyFinance>(type: FinanceTypeCode, row: AnyFinance): Observable<T> {
    return this.http.call(ep(type).REVISE, { id: row.id, flags: quiet });
  }
}
