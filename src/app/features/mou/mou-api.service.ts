import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import type { MouContent, MouDetail, MouEoi, MouList, MouStatus, MouTemplate, MyMou } from './mou.models';

const E = API_ENDPOINTS.MOU;
const MY = API_ENDPOINTS.MY_MOU;
const quiet = { skipErrorToast: true };

/** Calls of the MoU API. Accept / reject send the MoU's concurrency stamp as If-Match. */
@Injectable({ providedIn: 'root' })
export class MouApiService {
  private readonly http = inject(HttpService);

  eois(): Observable<MouEoi[]> {
    return this.http.call(E.EOIS);
  }

  template(eoiRefNo: string): Observable<MouTemplate> {
    return this.http.call(E.TEMPLATE, { params: { eoiRefNo }, flags: quiet });
  }

  saveTemplate(eoiRefNo: string, content: MouContent): Observable<MouTemplate> {
    return this.http.call(E.SAVE_TEMPLATE, { body: { eoiRefNo, content }, flags: quiet });
  }

  publishTemplate(eoiRefNo: string): Observable<MouTemplate> {
    return this.http.call(E.PUBLISH_TEMPLATE, { body: { eoiRefNo }, flags: quiet });
  }

  templatePdf(eoiRefNo: string, version?: number | null): Observable<Blob> {
    return this.http.blob(E.TEMPLATE_PDF, { params: { eoiRefNo, version: version ?? undefined } });
  }

  list(eoiRefNo: string, status?: MouStatus | ''): Observable<MouList> {
    return this.http.call(E.LIST, { params: { eoiRefNo, status: status || undefined }, flags: quiet });
  }

  get(id: number): Observable<MouDetail> {
    return this.http.call(E.GET, { id });
  }

  file(id: number, uploadNo?: number): Observable<Blob> {
    return this.http.blob(E.FILE, { id, params: { uploadNo } });
  }

  accept(item: { id: number | null; concurrencyStamp: string | null }): Observable<MouDetail> {
    return this.http.call(E.ACCEPT, { id: item.id!, headers: { 'If-Match': item.concurrencyStamp ?? '' }, flags: quiet });
  }

  reject(item: { id: number | null; concurrencyStamp: string | null }, reason: string): Observable<MouDetail> {
    return this.http.call(E.REJECT, { id: item.id!, body: { reason }, headers: { 'If-Match': item.concurrencyStamp ?? '' }, flags: quiet });
  }

  // ---- the agency

  mine(): Observable<MyMou[]> {
    return this.http.call(MY.LIST);
  }

  myPdf(eoiId: number): Observable<Blob> {
    return this.http.blob(MY.PDF, { id: eoiId });
  }

  upload(eoiId: number, file: File): Observable<MyMou> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.call(MY.UPLOAD, { id: eoiId, body, flags: quiet });
  }

  myFile(eoiId: number): Observable<Blob> {
    return this.http.blob(MY.FILE, { id: eoiId });
  }
}
