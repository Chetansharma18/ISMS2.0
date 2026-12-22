import { Injectable, inject } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { API_ENDPOINTS, ApiMethod, EndpointDef } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';

/*
 * The conventions the sanction order, MoU and IPA APIs share (backend Features/Orders/ApiLinks.cs):
 * - `actions`: { name: { method, url, ifMatch?, fields?, otp? } }, only the actions the caller may take now;
 * - writes send the record's concurrency stamp as `If-Match` (409 when it changed meanwhile);
 * - e-sign / publish first ask POST /api/otp/send { action, id } and then send the code as `otp`;
 * - forms: { title, submitAction, fields } with every field's label, type, limits and options.
 */

export interface FieldOption {
  value: string;
  label: string;
  count?: number | null;
  parent?: string | null;
}

/** text, textarea, number, select, multiselect, file, list (texts), group (objects of `items`), boolean, info. */
export interface FormField {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  maxLength?: number | null;
  minLength?: number | null;
  min?: number | null;
  max?: number | null;
  placeholder?: string | null;
  options?: FieldOption[] | null;
  accept?: string | null;
  maxSizeMb?: number | null;
  maxItems?: number | null;
  items?: FormField[] | null;
  hint?: string | null;
  readOnly?: boolean;
}

export interface OtpStep {
  action: string;
  id: number;
}

export interface ApiLink {
  method: ApiMethod;
  url: string;
  ifMatch?: string | null;
  fields?: FormField[] | null;
  otp?: OtpStep | null;
}

export type ApiLinks = Record<string, ApiLink | null | undefined>;

export interface FormSchema {
  title: string;
  submitAction?: ApiLink | null;
  fields: FormField[];
  placeholders?: string[] | null;
}

/** POST /api/otp/send answer: where the code went and until when it is valid. DemoOtp: test systems without SMS only. */
export interface OtpSent {
  action: string;
  id: number;
  destinationMasked: string;
  expiresAt: string;
  resendAllowedAt: string;
  demoOtp?: string | null;
}

/** One entry of a record's timeline. */
export interface WorkflowEvent {
  action?: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  by?: string | null;
  byName?: string | null;
  at?: string;
  remark?: string | null;
  [key: string]: unknown;
}

/** A backend link `/api/mou/7/accept` as a path for HttpService (`/mou/7/accept`). Only our own `/api/...` paths. */
export function apiPathOf(url: string): string | null {
  const value = (url ?? '').trim();
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  const match = /^\/api(\/.*)$/i.exec(value);
  return match ? match[1] : null;
}

/** The action named `name` when the backend offers it (else null): the screen shows the button only then. */
export function linkOf(actions: ApiLinks | null | undefined, name: string): ApiLink | null {
  const link = actions?.[name];
  return link && link.url && apiPathOf(link.url) ? link : null;
}

/** Calls the backend's own links and endpoints with its conventions (If-Match, OTP). */
@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly http = inject(HttpService);

  /** Calls an endpoint of `api.config.ts`, with the record's concurrency stamp as If-Match when given. */
  call<T>(endpoint: EndpointDef, options: { id?: string | number; body?: unknown; params?: Record<string, string | number | boolean>; ifMatch?: string | null } = {}): Observable<T> {
    return this.http.call<T>(endpoint, {
      id: options.id,
      body: options.body,
      params: options.params,
      headers: options.ifMatch ? new HttpHeaders({ 'If-Match': options.ifMatch }) : undefined,
      flags: { skipCache: true }
    });
  }

  /** Follows one of a record's action links (`actions.accept`), sending its If-Match, the body and query params. */
  follow<T>(link: ApiLink, body?: unknown, params?: Record<string, string | number | boolean>): Observable<T> {
    const path = apiPathOf(link.url);
    if (!path) throw new Error(`Not an API link: ${link.url}`);
    const endpoint: EndpointDef = { method: link.method, url: path };
    return this.call<T>(endpoint, { body: link.method === 'GET' || link.method === 'DELETE' ? undefined : body ?? {}, ifMatch: link.ifMatch, params });
  }

  /** A file of a registered endpoint (a PDF, an uploaded scan). */
  blob(endpoint: EndpointDef, id?: string | number, params?: Record<string, string | number | boolean>): Observable<Blob> {
    return this.http.blob(endpoint, { id, params, flags: { skipCache: true } });
  }

  /** A file behind a backend link (`/api/sanction-orders/3/signed`), for viewing in a new tab. */
  file(url: string): Observable<Blob> {
    const path = apiPathOf(url);
    if (!path) throw new Error(`Not an API link: ${url}`);
    return this.http.blob({ method: 'GET', url: path });
  }

  /** Sends the OTP that confirms an action (e-sign, publish ...) to the caller's own mobile. */
  sendOtp(action: string, id: number): Observable<OtpSent> {
    return this.http
      .call<unknown>(API_ENDPOINTS.OTP.SEND, { body: { action, id }, flags: { skipCache: true } })
      .pipe(map(res => unwrap<OtpSent>(res)));
  }
}

/** The body of a `{ data }` envelope, or the answer itself. */
export function unwrap<T>(response: unknown): T {
  if (response && typeof response === 'object' && !Array.isArray(response)) {
    const r = response as Record<string, unknown>;
    if ('data' in r && Object.keys(r).length <= 3 && r['data'] && typeof r['data'] === 'object') return r['data'] as T;
  }
  return response as T;
}

/** The rows of a list answer: an array, `{ items }` (any casing) or `{ data }`. */
export function itemsOf<T>(response: unknown): T[] {
  const body = unwrap<unknown>(response);
  if (Array.isArray(body)) return body as T[];
  const r = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const items = r['items'] ?? r['Items'];
  return Array.isArray(items) ? (items as T[]) : [];
}

/** Opens a downloaded file in a new tab. */
export function openBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** "9876543210" style amounts and counts for display. */
export function formatNumber(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n.toLocaleString('en-IN') : '0';
}

/** A file picked in a file input, as multipart form data. */
export function fileBody(field: string, file: File, extra: Record<string, string> = {}): FormData {
  const body = new FormData();
  body.append(field, file, file.name);
  for (const [k, v] of Object.entries(extra)) body.append(k, v);
  return body;
}
