import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { API_ENDPOINTS, EndpointDef, buildApiUrl } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { SectorMasterItem } from '../../../core/models/admin-masters.model';
import { DataEngineService } from '../../../core/services/data-engine.service';
import {
  OtrFormDef,
  OtrFullFormResponse,
  OtrLookups,
  OtrRecords,
  OtrRegistrationStatusDto,
  OtrStepDef,
  OtrStepFormDto,
  OtrStepRecord,
  OtrUpdateLogDto
} from '../models/otr-api.model';
import { OTR_STEP_KEYS, buildFormDef, isSubmitted, replaceStep, stepChanged, stepOfField, toOtrFormData } from '../otr-form.util';
import { OtrFormService } from './otr-form.service';

const READ: Record<string, EndpointDef> = {
  organisation: API_ENDPOINTS.OTR.ME,
  'authorized-person': API_ENDPOINTS.OTR.AUTHORIZED_PERSON,
  'bank-details': API_ENDPOINTS.OTR.BANK_DETAILS
};

const SAVE: Record<string, EndpointDef> = {
  organisation: API_ENDPOINTS.OTR.SAVE_ORGANISATION,
  'authorized-person': API_ENDPOINTS.OTR.SAVE_AUTHORIZED_PERSON,
  'bank-details': API_ENDPOINTS.OTR.SAVE_BANK_DETAILS
};

/** PATCH: a change to a saved step with the reason for it (recorded in the update logs). */
const UPDATE: Record<string, EndpointDef> = {
  organisation: API_ENDPOINTS.OTR.UPDATE_ORGANISATION,
  'authorized-person': API_ENDPOINTS.OTR.UPDATE_AUTHORIZED_PERSON,
  'bank-details': API_ENDPOINTS.OTR.UPDATE_BANK_DETAILS
};

const QUIET = { skipErrorToast: true };

/**
 * GET /otr/lookups `{ sectors: [{ id, name }], states: [{ id, code, name }], districts: [{ id, name, state, stateId }] }`
 * (also accepts `{ data }`). `states` is the State Master; an older backend without it is still read.
 */
export function toLookups(response: unknown): OtrLookups {
  const root = response && typeof response === 'object' ? (response as Record<string, unknown>) : {};
  const body = (root['sectors'] === undefined && root['data'] && typeof root['data'] === 'object' ? root['data'] : root) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : []);
  return {
    sectors: list(body['sectors'])
      .map(s => ({ id: Number(s['id']), name: String(s['name'] ?? s['sectorName'] ?? '').trim() }))
      .filter(s => Number.isFinite(s.id) && !!s.name),
    districts: list(body['districts'])
      .map(d => ({
        id: Number(d['id']),
        name: String(d['name'] ?? d['districtName'] ?? '').trim(),
        state: String(d['state'] ?? d['stateName'] ?? '').trim(),
        ...(d['stateId'] == null || d['stateId'] === '' ? {} : { stateId: Number(d['stateId']) })
      }))
      .filter(d => Number.isFinite(d.id) && !!d.name),
    states: list(body['states'])
      .map(s => ({ id: Number(s['id']), code: String(s['code'] ?? '').trim(), name: String(s['name'] ?? s['stateName'] ?? '').trim() }))
      .filter(s => Number.isFinite(s.id) && !!s.name)
  };
}

/** An empty body (204 / null) means "not saved yet". */
const asRecord = (value: unknown): OtrStepRecord | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as OtrStepRecord) : null;

function resolveOneTimeViewUrl(answer: unknown): string {
  const root = answer && typeof answer === 'object' ? (answer as Record<string, unknown>) : {};
  const data = (root['data'] && typeof root['data'] === 'object' ? root['data'] : root) as Record<string, unknown>;
  const relPath = typeof data['path'] === 'string' ? data['path'].trim() : '';
  if (relPath) return buildApiUrl(relPath);
  const fullUrl = typeof data['url'] === 'string' ? data['url'].trim() : '';
  if (fullUrl) return buildApiUrl(fullUrl.replace(/^\/api(?=\/)/i, ''));
  throw new Error('Could not generate a one-time document view URL.');
}

/**
 * The signed-in organisation's Organization Registration Form on the backend (`/api/otr`): the form definition, the master
 * lookups it needs (sectors, districts) and one saved record per step. Errors reach the caller as `ApiError`.
 */
@Injectable({ providedIn: 'root' })
export class OtrRegistrationService {
  private readonly http = inject(HttpService);
  private readonly dataEngine = inject(DataEngineService);
  private readonly legacy = inject(OtrFormService);

  private readonly _form = signal<OtrFormDef | null>(null);
  private readonly _records = signal<OtrRecords>({});
  private readonly _lookups = signal<OtrLookups>({ sectors: [], districts: [], states: [] });
  private readonly uploadedByFingerprint = new Map<string, { fileName: string; contentHash?: string; documentType: string }>();
  private loadedStepKeys: readonly string[] = OTR_STEP_KEYS;

  readonly form = this._form.asReadonly();
  readonly records = this._records.asReadonly();
  readonly lookups = this._lookups.asReadonly();

  /** Checks registration and per-step completion status via GET /api/otr/me/reg-status. */
  getRegistrationStatus(): Observable<OtrRegistrationStatusDto> {
    return this.http.call<OtrRegistrationStatusDto>(API_ENDPOINTS.OTR.REG_STATUS, { flags: QUIET });
  }

  /** The form definition, the lookups and permitted step records (defaults to all OTR steps). */
  load(stepKeys: readonly string[] = OTR_STEP_KEYS): Observable<{ form: OtrFormDef; records: OtrRecords }> {
    this.loadedStepKeys = stepKeys;
    return this.loadSteps(stepKeys);
  }

  /** Loads the form definition, lookups, and only the specified permitted step keys (used by /profile View Details). */
  loadForProfile(allowedStepKeys: readonly string[]): Observable<{ form: OtrFormDef; records: OtrRecords }> {
    return this.loadSteps(allowedStepKeys);
  }

  private loadSteps(stepKeys: readonly string[]): Observable<{ form: OtrFormDef; records: OtrRecords }> {
    return forkJoin({
      response: this.http.call<OtrFullFormResponse>(API_ENDPOINTS.OTR.FORM, { flags: QUIET }),
      lookups: this.loadLookups(),
      records: this.loadRecords(stepKeys)
    }).pipe(
      map(({ response, lookups, records }) => {
        this._lookups.set(lookups);
        const form = buildFormDef(response, lookups);
        this._form.set(form);
        this.setRecords(records);
        return { form, records };
      })
    );
  }

  /**
   * Only the form definition (with its lookups), without the signed-in user's records. Used to show another
   * organisation's registration, e.g. on the department's Scrutiny Desk. Does not change this service's state.
   */
  loadForm(source: EndpointDef = API_ENDPOINTS.OTR.FORM): Observable<OtrFormDef> {
    return forkJoin({
      response: this.http.call<OtrFullFormResponse>(source, { flags: QUIET }),
      lookups: this.loadLookups()
    }).pipe(map(({ response, lookups }) => buildFormDef(response, lookups)));
  }

  /**
   * Re-reads one step's definition (GET /otr/form/steps/{stepKey}, not cached) and puts it in the form, so a
   * FormManager schema published meanwhile is used. Answers the new step, or null when nothing changed or the call
   * failed (the step loaded with the form stays).
   */
  refreshStep(stepKey: string): Observable<OtrStepDef | null> {
    return this.http.call<OtrStepFormDto>(API_ENDPOINTS.OTR.STEP_FORM, { id: stepKey, flags: QUIET }).pipe(
      map(dto => {
        const form = this._form();
        const current = form?.steps.find(s => s.key === stepKey);
        if (!form || !current || !dto || dto.stepKey !== stepKey) return null;
        const next = replaceStep(form, dto, this._lookups());
        const step = next.steps.find(s => s.key === stepKey)!;
        if (!stepChanged(current, step)) return null;
        this._form.set(next);
        return step;
      }),
      catchError(() => of(null))
    );
  }

  /** The registration's change history, newest first by the screen; `section` narrows it to one step. */
  updateLogs(section?: string): Observable<OtrUpdateLogDto[]> {
    return this.http
      .call<unknown>(API_ENDPOINTS.OTR.UPDATE_LOGS, { params: section ? { section } : undefined, flags: QUIET })
      .pipe(map(res => (Array.isArray(res) ? (res as OtrUpdateLogDto[]) : [])));
  }

  /** Saves one step (create or update); the answer is the saved record. With a reason, the change goes by PATCH. */
  saveStep(stepKey: string, body: Record<string, unknown>, reason?: string): Observable<OtrStepRecord> {
    const call = reason !== undefined
      ? this.http.call<unknown>(UPDATE[stepKey], { body: { ...body, reason }, flags: QUIET })
      : this.http.call<unknown>(SAVE[stepKey], { body, flags: QUIET });
    return call.pipe(
      map(asRecord),
      map(record => record ?? ({ id: null, status: 'Draft' } as OtrStepRecord)),
      tap(record => this.setRecords({ ...this._records(), [stepKey]: record }))
    );
  }

  /**
   * Attaches a document by sending only `{ fileName, contentHash }` JSON if this exact file was already uploaded
   * in the session; otherwise uploads the file bytes once via multipart/form-data and caches its fingerprint/hash.
   */
  uploadDocument(fieldKey: string, documentType: string, file: File): Observable<OtrRecords> {
    const endpoint = isSubmitted(this._records())
      ? API_ENDPOINTS.OTR.REPLACE_DOCUMENT
      : API_ENDPOINTS.OTR.UPLOAD_DOCUMENT;
    const fingerprint = `${file.size}:${file.lastModified}:${file.name}`;
    const cached = this.uploadedByFingerprint.get(fingerprint);

    if (cached) {
      return this.http
        .call<unknown>(endpoint, {
          id: documentType,
          body: {
            fileName: file.name,
            contentHash: cached.contentHash ?? null,
            sourceDocumentType: cached.documentType,
            sizeBytes: file.size
          },
          flags: QUIET
        })
        .pipe(
          catchError(() => this.sendMultipartUpload(endpoint, documentType, file, fingerprint)),
          switchMap(org => this.afterDocumentChange(fieldKey, org))
        );
    }

    return this.sendMultipartUpload(endpoint, documentType, file, fingerprint).pipe(
      switchMap(org => this.afterDocumentChange(fieldKey, org))
    );
  }

  private sendMultipartUpload(endpoint: EndpointDef, documentType: string, file: File, fingerprint: string): Observable<unknown> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.call<unknown>(endpoint, { id: documentType, body, flags: QUIET }).pipe(
      tap(() => {
        const entry: { fileName: string; contentHash?: string; documentType: string } = {
          fileName: file.name,
          documentType
        };
        this.uploadedByFingerprint.set(fingerprint, entry);
        void this.computeSha256Hex(file).then(hash => {
          if (hash) entry.contentHash = hash;
        });
      })
    );
  }

  private async computeSha256Hex(file: File): Promise<string | null> {
    try {
      if (typeof crypto === 'undefined' || !crypto.subtle || typeof file.arrayBuffer !== 'function') return null;
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      return null;
    }
  }

  deleteDocument(fieldKey: string, documentType: string): Observable<OtrRecords> {
    return this.http
      .call<unknown>(API_ENDPOINTS.OTR.DELETE_DOCUMENT, { id: documentType, flags: QUIET })
      .pipe(switchMap(org => this.afterDocumentChange(fieldKey, org)));
  }

  documentBlob(documentType: string): Observable<Blob> {
    return this.http.blob(API_ENDPOINTS.OTR.DOCUMENT, { id: documentType, flags: QUIET });
  }

  /**
   * Requests a short-lived single-use viewing URL for the authenticated user (passing only the file name)
   * and opens the document inline in a single new browser tab.
   */
  openDocumentInNewTab(documentType: string, fileName?: string | null): Observable<void> {
    const previewTab = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    if (previewTab) previewTab.opener = null;

    return this.http
      .call<unknown>(API_ENDPOINTS.OTR.DOCUMENT_VIEW_TOKEN, {
        id: documentType,
        body: { fileName: fileName ?? null },
        flags: QUIET
      })
      .pipe(
        map(answer => {
          const viewUrl = resolveOneTimeViewUrl(answer);
          if (previewTab && !previewTab.closed) {
            previewTab.location.replace(viewUrl);
          } else if (typeof window !== 'undefined') {
            window.open(viewUrl, '_blank', 'noopener');
          }
        }),
        catchError(err => {
          if (previewTab && !previewTab.closed) previewTab.close();
          throw err;
        })
      );
  }

  /** Submits the registration; the answer is the organisation record with its new status. */
  submit(declarationAccepted: boolean): Observable<OtrRecords> {
    return this.http
      .call<unknown>(API_ENDPOINTS.OTR.SUBMIT, { body: { declarationAccepted }, flags: QUIET })
      .pipe(
        switchMap(() => this.loadRecords(this.loadedStepKeys)),
        tap(records => this.setRecords(records))
      );
  }

  private afterDocumentChange(fieldKey: string, orgAnswer: unknown): Observable<OtrRecords> {
    const next: OtrRecords = { ...this._records(), organisation: asRecord(orgAnswer) ?? this._records()['organisation'] ?? null };
    const form = this._form();
    const stepKey = form ? stepOfField(form, fieldKey)?.key : undefined;
    const reread = stepKey && stepKey !== 'organisation'
      ? this.http.call<unknown>(READ[stepKey], { flags: QUIET }).pipe(map(r => ({ ...next, [stepKey]: asRecord(r) })))
      : of(next);
    return reread.pipe(tap(records => this.setRecords(records)));
  }

  private loadRecords(stepKeys: readonly string[] = OTR_STEP_KEYS): Observable<OtrRecords> {
    if (stepKeys.length === 0) return of({});
    const calls = Object.fromEntries(
      stepKeys
        .filter(key => !!READ[key])
        .map(key => [key, this.http.call<unknown>(READ[key], { flags: QUIET }).pipe(map(asRecord), catchError(() => of(null)))])
    ) as Record<string, Observable<OtrStepRecord | null>>;
    return Object.keys(calls).length > 0 ? forkJoin(calls) : of({});
  }

  /**
   * Sectors, states and districts for the dropdowns, from GET /otr/lookups: it needs only the OTR permission, which every
   * applicant has (the default role of new users cannot read the Sector / District masters). When that call fails,
   * the masters are read instead (department users have them).
   */
  private loadLookups(): Observable<OtrLookups> {
    return this.http.call<unknown>(API_ENDPOINTS.OTR.LOOKUPS, { flags: QUIET }).pipe(
      map(res => toLookups(res)),
      catchError(() => this.loadMasterLookups())
    );
  }

  /** The same lookups from the Sector, State and District masters. A failing master only leaves its dropdown empty. */
  private loadMasterLookups(): Observable<OtrLookups> {
    const sectors = this.dataEngine.for<SectorMasterItem>('SECTORS').getAll().pipe(
      map(list =>
        list
          .filter(s => s.status !== 'Inactive')
          .map(s => ({ id: Number(s.id), name: s.sectorName }))
          .filter(s => Number.isFinite(s.id) && !!s.name)
      ),
      catchError(() => of([]))
    );
    const districts = this.dataEngine.for<Record<string, unknown>>('DISTRICT_MASTERS').getAll().pipe(
      map(list =>
        list
          .filter(d => d['isActive'] !== false)
          .map(d => ({
            id: Number(d['id']),
            name: String(d['name'] ?? d['districtName'] ?? ''),
            state: String(d['stateName'] ?? d['state'] ?? ''),
            ...(d['stateId'] == null ? {} : { stateId: Number(d['stateId']) })
          }))
          .filter(d => Number.isFinite(d.id) && !!d.name)
      ),
      catchError(() => of([]))
    );
    const states = this.dataEngine.for<Record<string, unknown>>('STATE_MASTERS').getAll().pipe(
      map(list =>
        list
          .filter(s => s['isActive'] !== false && s['status'] !== 'Inactive')
          .map(s => ({ id: Number(s['id']), code: String(s['code'] ?? ''), name: String(s['name'] ?? s['stateName'] ?? '').trim() }))
          .filter(s => Number.isFinite(s.id) && !!s.name)
      ),
      catchError(() => of([]))
    );
    return forkJoin({ sectors, districts, states });
  }

  private setRecords(records: OtrRecords): void {
    this._records.set(records);
    this.legacy.applyServerData(toOtrFormData(records, this._form(), this._lookups()));
  }
}
