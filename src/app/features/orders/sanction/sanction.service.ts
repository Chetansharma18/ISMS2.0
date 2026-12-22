import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { FormSchema, OrderApi, itemsOf, unwrap } from '../order-api';
import { MySanctionOrder, SanctionCandidate, SanctionContent, SanctionDetail, SanctionEligibility, SanctionListItem, SanctionOptions } from './sanction.models';

/** The sanction order APIs (`/api/sanction-orders`, `/api/my/sanction-orders`). Writes carry the order's stamp as If-Match. */
@Injectable({ providedIn: 'root' })
export class SanctionService {
  private readonly api = inject(OrderApi);
  private readonly e = API_ENDPOINTS.SANCTION_ORDERS;

  list(params: { status?: string; search?: string } = {}): Observable<SanctionListItem[]> {
    const query: Record<string, string | number> = { page: 1, pageSize: 100 };
    if (params.status) query['status'] = params.status;
    if (params.search) query['search'] = params.search;
    return this.api.call<unknown>(this.e.LIST, { params: query }).pipe(map(r => itemsOf<SanctionListItem>(r)));
  }

  eligibility(eoiRefNo: string): Observable<SanctionEligibility> {
    return this.api.call<unknown>(this.e.ELIGIBILITY, { params: { eoiRefNo } }).pipe(map(r => unwrap<SanctionEligibility>(r)));
  }

  open(eoiRefNo: string): Observable<SanctionDetail> {
    return this.api.call<unknown>(this.e.OPEN, { body: { eoiRefNo } }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  get(id: number): Observable<SanctionDetail> {
    return this.api.call<unknown>(this.e.GET, { id }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  options(id: number): Observable<SanctionOptions> {
    return this.api.call<unknown>(this.e.OPTIONS, { id }).pipe(map(r => unwrap<SanctionOptions>(r)));
  }

  signers(id: number): Observable<{ ssoId: string; name: string }[]> {
    return this.api.call<unknown>(this.e.SIGNERS, { id }).pipe(map(r => itemsOf<{ ssoId: string; name: string }>(r)));
  }

  contentForm(): Observable<FormSchema> {
    return this.api.call<unknown>(this.e.CONTENT_FORM).pipe(map(r => unwrap<FormSchema>(r)));
  }

  /** Any applicant of the EOI with a published result (empanelled or not), by Application ID or SSO ID. */
  lookup(orderId: number, key: string): Observable<SanctionCandidate> {
    return this.api.call<unknown>(this.e.LOOKUP, { id: orderId, params: { key } }).pipe(map(r => unwrap<SanctionCandidate>(r)));
  }
  saveLine(
    order: SanctionDetail,
    body: { applicationId: number; districtId: number | null; sectorIds: number[]; target: number | null; grade?: string | null },
    lineId?: number
  ) {
    return (
      lineId
        ? this.api.call<unknown>(this.e.UPDATE_LINE, { id: `${order.id}/${lineId}`, body, ifMatch: order.concurrencyStamp })
        : this.api.call<unknown>(this.e.ADD_LINE, { id: order.id, body, ifMatch: order.concurrencyStamp })
    ).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  deleteLine(order: SanctionDetail, lineId: number) {
    return this.api.call<unknown>(this.e.DELETE_LINE, { id: `${order.id}/${lineId}`, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  exclude(order: SanctionDetail, applicationId: number, reason: string) {
    return this.api
      .call<unknown>(this.e.EXCLUDE, { id: `${order.id}/${applicationId}`, body: { reason }, ifMatch: order.concurrencyStamp })
      .pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  include(order: SanctionDetail, applicationId: number) {
    return this.api.call<unknown>(this.e.INCLUDE, { id: `${order.id}/${applicationId}`, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  saveContent(order: SanctionDetail, body: { content: SanctionContent | null; signerSsoId: string | null; financialYear: string | null }) {
    return this.api.call<unknown>(this.e.CONTENT, { id: order.id, body, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  reloadTemplate(order: SanctionDetail) {
    return this.api.call<unknown>(this.e.RELOAD_TEMPLATE, { id: order.id, body: {}, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  generate(order: SanctionDetail) {
    return this.api.call<unknown>(this.e.GENERATE, { id: order.id, body: {}, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  discard(order: SanctionDetail) {
    return this.api.call<unknown>(this.e.DISCARD, { id: order.id, body: {}, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  esign(order: SanctionDetail, otp: string) {
    return this.api.call<unknown>(this.e.ESIGN, { id: order.id, body: { otp } }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  publish(order: SanctionDetail, otp: string) {
    return this.api.call<unknown>(this.e.PUBLISH, { id: order.id, body: { otp } }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  cancel(order: SanctionDetail, reason: string) {
    return this.api.call<unknown>(this.e.CANCEL, { id: order.id, body: { reason }, ifMatch: order.concurrencyStamp }).pipe(map(r => unwrap<SanctionDetail>(r)));
  }

  draftPdf(id: number): Observable<Blob> {
    return this.api.blob(this.e.DRAFT, id);
  }

  signedPdf(id: number): Observable<Blob> {
    return this.api.blob(this.e.SIGNED, id);
  }

  mine(): Observable<MySanctionOrder[]> {
    return this.api.call<unknown>(this.e.MINE).pipe(map(r => itemsOf<MySanctionOrder>(r)));
  }

  mySignedPdf(id: number): Observable<Blob> {
    return this.api.blob(this.e.MY_SIGNED, id);
  }
}
