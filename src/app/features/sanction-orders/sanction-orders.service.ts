import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type {
  MySanctionOrder,
  PagedResult,
  PublishedSanctionOrder,
  SanctionEoiHistory,
  SanctionContent,
  SanctionContentRequest,
  SanctionEffectiveTemplate,
  SanctionTemplate,
  SanctionTemplateScheme,
  SanctionCandidate,
  SanctionEligibility,
  SanctionFormSchema,
  SanctionLineRequest,
  SanctionListItem,
  SanctionOptions,
  SanctionOrderDetail,
  SanctionSigner
} from './sanction-orders.models';

const E = API_ENDPOINTS.SANCTION;
const T = API_ENDPOINTS.SANCTION_TEMPLATES;

/**
 * Calls of the sanction order API. Edits send the order's concurrency stamp as `If-Match`, so a change made by
 * someone else in the meantime is refused (409 STALE_VERSION) instead of being overwritten.
 */
@Injectable({ providedIn: 'root' })
export class SanctionOrdersService {
  private readonly http = inject(HttpService);

  list(query: { eoiId?: number; status?: string; search?: string; page?: number; pageSize?: number }): Observable<PagedResult<SanctionListItem>> {
    return this.http.call(E.LIST, { params: { ...query } });
  }

  published(query: { eoiRefNo?: string; search?: string; from?: string; to?: string; page?: number; pageSize?: number }): Observable<PagedResult<PublishedSanctionOrder>> {
    return this.http.call(E.PUBLISHED, { params: { ...query } });
  }

  history(eoiRefNo: string): Observable<SanctionEoiHistory> {
    return this.http.call(E.HISTORY, { params: { eoiRefNo }, flags: { skipErrorToast: true } });
  }

  eligibility(eoiRefNo: string): Observable<SanctionEligibility> {
    return this.http.call(E.ELIGIBILITY, { params: { eoiRefNo }, flags: { skipErrorToast: true } });
  }

  open(eoiRefNo: string): Observable<SanctionOrderDetail> {
    return this.http.call(E.OPEN, { body: { eoiRefNo }, flags: { skipErrorToast: true } });
  }

  get(id: number): Observable<SanctionOrderDetail> {
    return this.http.call(E.GET, { id });
  }

  options(id: number): Observable<SanctionOptions> {
    return this.http.call(E.OPTIONS, { id });
  }

  signers(id: number): Observable<SanctionSigner[]> {
    return this.http.call(E.SIGNERS, { id });
  }

  /** An empanelled agency of the order's EOI by Application No. (or SSO ID); 404 when the empanelment order has none. */
  lookup(orderId: number, key: string): Observable<SanctionCandidate> {
    return this.http.call(E.LOOKUP, { id: orderId, params: { key }, flags: { skipErrorToast: true } });
  }
  /** The agency's row as the backend fills it from the empanelment order: district, sectors and target with their limits. */
  lineForm(orderId: number, applicationId: number): Observable<SanctionFormSchema> {
    return this.http.call(E.LINE_FORM, { id: orderId, params: { applicationId }, flags: { skipErrorToast: true } });
  }
  addLine(order: SanctionOrderDetail, body: SanctionLineRequest): Observable<SanctionOrderDetail> {
    return this.edit(E.ADD_LINE, order, `${order.id}`, body);
  }

  updateLine(order: SanctionOrderDetail, lineId: number, body: SanctionLineRequest): Observable<SanctionOrderDetail> {
    return this.edit(E.UPDATE_LINE, order, `${order.id}/${lineId}`, body);
  }

  deleteLine(order: SanctionOrderDetail, lineId: number): Observable<SanctionOrderDetail> {
    return this.edit(E.DELETE_LINE, order, `${order.id}/${lineId}`);
  }

  exclude(order: SanctionOrderDetail, applicationId: number, reason: string): Observable<SanctionOrderDetail> {
    return this.edit(E.EXCLUDE, order, `${order.id}/${applicationId}`, { reason });
  }

  include(order: SanctionOrderDetail, applicationId: number): Observable<SanctionOrderDetail> {
    return this.edit(E.INCLUDE, order, `${order.id}/${applicationId}`);
  }

  saveContent(order: SanctionOrderDetail, body: SanctionContentRequest): Observable<SanctionOrderDetail> {
    return this.edit(E.CONTENT, order, `${order.id}`, body);
  }

  reloadTemplate(order: SanctionOrderDetail): Observable<SanctionOrderDetail> {
    return this.edit(E.RELOAD_TEMPLATE, order, `${order.id}`);
  }

  // ---- templates (kept on the backend)

  templateSchemes(): Observable<SanctionTemplateScheme[]> {
    return this.http.call(T.SCHEMES);
  }

  effectiveTemplate(schemeId: number | null): Observable<SanctionEffectiveTemplate> {
    return this.http.call(T.EFFECTIVE, { params: { schemeId: schemeId ?? undefined } });
  }

  templateVersions(schemeId: number | null): Observable<SanctionTemplate[]> {
    // No schemeId lists every scheme; the default's versions are SchemeKey 0.
    return this.http.call(T.LIST, { params: { schemeId: schemeId ?? 0 } });
  }

  saveTemplate(schemeId: number | null, content: SanctionContent): Observable<SanctionTemplate> {
    return this.http.call(T.SAVE, { body: { schemeId, content }, flags: { skipErrorToast: true } });
  }

  generate(order: SanctionOrderDetail): Observable<SanctionOrderDetail> {
    return this.edit(E.GENERATE, order, `${order.id}`);
  }

  discard(order: SanctionOrderDetail): Observable<SanctionOrderDetail> {
    return this.edit(E.DISCARD, order, `${order.id}`);
  }

  cancel(order: SanctionOrderDetail, reason: string): Observable<SanctionOrderDetail> {
    return this.edit(E.CANCEL, order, `${order.id}`, { reason });
  }

  /** E-sign with the OTP of ActionOtpService.send('sanction-sign', id). */
  eSign(id: number, otp: string): Observable<SanctionOrderDetail> {
    return this.http.call(E.ESIGN, { id, body: { otp }, flags: { skipErrorToast: true } });
  }

  /** Publish with the OTP of ActionOtpService.send('sanction-publish', id). */
  publish(id: number, otp: string): Observable<SanctionOrderDetail> {
    return this.http.call(E.PUBLISH, { id, body: { otp }, flags: { skipErrorToast: true } });
  }

  /** Latest draft PDF, or draft `draftNo`. */
  draftPdf(id: number, draftNo?: number): Observable<Blob> {
    return this.http.blob(E.DRAFT, { id: draftNo ? `${id}/${draftNo}` : `${id}` });
  }

  signedPdf(id: number): Observable<Blob> {
    return this.http.blob(E.SIGNED, { id });
  }

  mine(): Observable<MySanctionOrder[]> {
    return this.http.call(E.MINE);
  }

  mySignedPdf(id: number): Observable<Blob> {
    return this.http.blob(E.MY_SIGNED, { id });
  }

  private edit(endpoint: (typeof E)[keyof typeof E], order: SanctionOrderDetail, id: string, body?: unknown): Observable<SanctionOrderDetail> {
    return this.http.call(endpoint, { id, body, headers: { 'If-Match': order.concurrencyStamp }, flags: { skipErrorToast: true } });
  }
}
