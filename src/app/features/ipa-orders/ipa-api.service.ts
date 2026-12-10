import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type { IpaContent, IpaDetail, IpaEoi, IpaLineRequest, IpaOptions, IpaSummary, IpaTemplate, MyIpa } from './ipa.models';

const E = API_ENDPOINTS.IPA_ORDERS;
const MY = API_ENDPOINTS.MY_IPA;
const quiet = { skipErrorToast: true };

/**
 * Calls of the IPA API. Edits send the IPA's concurrency stamp as If-Match. Sign / publish take the OTP of
 * ActionOtpService.send('ipa-sign' | 'ipa-publish', eoiId).
 */
@Injectable({ providedIn: 'root' })
export class IpaApiService {
  private readonly http = inject(HttpService);

  eois(): Observable<IpaEoi[]> {
    return this.http.call(E.EOIS);
  }

  summary(eoiRefNo: string): Observable<IpaSummary> {
    return this.http.call(E.SUMMARY, { params: { eoiRefNo }, flags: quiet });
  }

  template(eoiRefNo: string): Observable<IpaTemplate> {
    return this.http.call(E.TEMPLATE, { params: { eoiRefNo }, flags: quiet });
  }

  saveTemplate(eoiRefNo: string, content: IpaContent): Observable<IpaTemplate> {
    return this.http.call(E.SAVE_TEMPLATE, { body: { eoiRefNo, content }, flags: quiet });
  }

  options(): Observable<IpaOptions> {
    return this.http.call(E.OPTIONS);
  }

  get(id: number): Observable<IpaDetail> {
    return this.http.call(E.GET, { id, flags: quiet });
  }

  /** View the IPA: a draft as it will print, a signed one as signed. */
  pdf(id: number): Observable<Blob> {
    return this.http.blob(E.PDF, { id });
  }

  save(ipa: IpaDetail, body: { content?: IpaContent; lines?: IpaLineRequest[] }): Observable<IpaDetail> {
    return this.http.call(E.SAVE, { id: ipa.ipa.id, body, headers: { 'If-Match': ipa.concurrencyStamp }, flags: quiet });
  }

  discard(ipa: IpaDetail): Observable<IpaDetail> {
    return this.http.call(E.DISCARD, { id: ipa.ipa.id, headers: { 'If-Match': ipa.concurrencyStamp }, flags: quiet });
  }

  create(applicationId: number): Observable<IpaDetail> {
    return this.http.call(E.CREATE, { body: { applicationId }, flags: quiet });
  }

  withdraw(applicationId: number, reason: string): Observable<IpaSummary> {
    return this.http.call(E.WITHDRAW, { body: { applicationId, reason }, flags: quiet });
  }

  sign(eoiRefNo: string, otp: string): Observable<IpaSummary> {
    return this.http.call(E.SIGN, { body: { eoiRefNo, otp }, flags: quiet });
  }

  publish(eoiRefNo: string, otp: string): Observable<IpaSummary> {
    return this.http.call(E.PUBLISH, { body: { eoiRefNo, otp }, flags: quiet });
  }

  mine(): Observable<MyIpa[]> {
    return this.http.call(MY.LIST);
  }

  myPdf(id: number): Observable<Blob> {
    return this.http.blob(MY.PDF, { id });
  }
}
