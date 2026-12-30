import { Injectable, inject, signal } from '@angular/core';
import { EMPTY, Observable, catchError, concatMap, defaultIfEmpty, from, last, map, of, switchMap, tap } from 'rxjs';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { toPaginated } from '../../../core/http/response-adapter';
import { TableAccessService } from '../../../core/permissions/table-access.service';
import { toModuleFilters } from '../../modules/table-module.util';
import type { MasterFilterConfig } from '../../../shared/components/master-crud/master-crud.types';
import type { CommitteeAdmin, EoiAttachment, EoiFormData, SchemeTenderItem } from '../tenders.models';
import {
  EoiCommittee,
  EoiDetail,
  EoiFormOptions,
  EoiListItem,
  EoiOpenNotice,
  EoiOpenNoticeDetail,
  EoiUser
} from './eoi-config.model';
import {
  attachmentChanges,
  detailToScheme,
  formToRequest,
  listItemToScheme,
  noticeToScheme,
  toCommitteeAdmin
} from './eoi-config.util';

/** Backend table that guards /api/eoi/configurations. */
const CONFIG_TABLE = 'EoiNotices';
const QUIET = { skipErrorToast: true };

/**
 * EOIs on the "Active Schemes" pages, from the backend:
 * - administrators (EoiNotices permission): `/api/eoi/configurations` (list, configure, edit, status, committee);
 * - applicants: `/api/eoi/apply/notices` (open EOIs, read only).
 * Errors reach the caller as `ApiError`; the backend checks every save.
 */
@Injectable({ providedIn: 'root' })
export class SchemeService {
  private readonly http = inject(HttpService);
  private readonly tableAccess = inject(TableAccessService);

  readonly schemes = signal<SchemeTenderItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  /** Dropdowns of the Configure EOI form (schemes, EOI categories, documents, annexures, limits). */
  readonly options = signal<EoiFormOptions | null>(null);
  /** Full details of EOIs opened for viewing or editing, by EOI id. */
  private readonly details = new Map<number, EoiDetail>();
  /** Open EOIs opened for viewing by an applicant, by EOI id. */
  private readonly noticeDetails = new Map<number, EoiOpenNoticeDetail>();

  /** True when the user manages EOIs (the configuration API), false for applicants. */
  isAdmin(): boolean {
    return this.tableAccess.can(CONFIG_TABLE, 'GET');
  }

  /** The list, paged on the backend: the total and the page held in `schemes`. */
  readonly total = signal(0);
  readonly page = signal(1);
  /** The backend's filters (availableFilters), read with the first page; null until then. */
  readonly listFilters = signal<MasterFilterConfig[] | null>(null);
  private listSeq = 0;

  /**
   * One page of the EOI list: administrators `GET /eoi/configurations`, applicants `GET /eoi/notices`. The backend
   * searches, filters, sorts and pages; the status, NEW flag and row actions come with each row. `params` from
   * `eoiListParams`. A slower earlier answer is dropped.
   */
  loadPage(params: Record<string, string | number | boolean>): Observable<SchemeTenderItem[]> {
    const seq = ++this.listSeq;
    const admin = this.isAdmin();
    this.loading.set(true);
    this.error.set(null);
    const endpoint = admin ? API_ENDPOINTS.EOI_CONFIG.LIST : API_ENDPOINTS.EOI_APPLY.NOTICES;
    return this.http.call<unknown>(endpoint, { params, flags: { skipCache: true } }).pipe(
      map(res => {
        if (seq !== this.listSeq) return this.schemes();
        const list = admin
          ? toPaginated<EoiListItem>(res).items.map(listItemToScheme)
          : toPaginated<EoiOpenNotice>(res).items.map(noticeToScheme);
        const result = toPaginated<unknown>(res);
        if (params['filter'] === true) this.listFilters.set(toModuleFilters(res) ?? []);
        this.schemes.set(list);
        this.total.set(result.total);
        this.page.set(result.page);
        this.loading.set(false);
        return list;
      }),
      catchError((err: unknown) => {
        if (seq === this.listSeq) {
          this.error.set((err as { message?: string })?.message || 'Failed to load schemes');
          this.loading.set(false);
        }
        return of(this.schemes());
      })
    );
  }

  /** The EOI with this reference number (a deep link to a row that is not on the page shown). */
  findByRefNo(refNo: string): Observable<SchemeTenderItem | null> {
    const admin = this.isAdmin();
    const endpoint = admin ? API_ENDPOINTS.EOI_CONFIG.LIST : API_ENDPOINTS.EOI_APPLY.NOTICES;
    return this.http
      .call<unknown>(endpoint, { params: { search: refNo, page: 1, pageSize: 20 }, flags: QUIET })
      .pipe(
        map(res => {
          const rows = admin
            ? toPaginated<EoiListItem>(res).items.map(listItemToScheme)
            : toPaginated<EoiOpenNotice>(res).items.map(noticeToScheme);
          return rows.find(s => s.refNo === refNo) ?? null;
        }),
        catchError(() => of(null))
      );
  }

  loadOptions(): Observable<EoiFormOptions> {
    return this.http
      .call<EoiFormOptions>(API_ENDPOINTS.EOI_CONFIG.OPTIONS)
      .pipe(tap(options => this.options.set(options)));
  }

  /** The full EOI (documents, attachments, committee, custom fields). */
  getDetail(id: number): Observable<EoiDetail> {
    return this.http.call<EoiDetail>(API_ENDPOINTS.EOI_CONFIG.GET, { id }).pipe(tap(d => this.remember(d)));
  }

  cachedDetail(id: number): EoiDetail | null {
    return this.details.get(id) ?? null;
  }

  /** An open EOI as applicants see it (required documents, annexures, published files). */
  getNoticeDetail(id: number): Observable<EoiOpenNoticeDetail> {
    return this.http
      .call<EoiOpenNoticeDetail>(API_ENDPOINTS.EOI_APPLY.NOTICE, { id })
      .pipe(tap(d => this.noticeDetails.set(id, d)));
  }

  /**
   * Opens one of the EOI's published files, matched by title or file name, through the API the user may call
   * (configuration API for administrators, apply API for applicants). Emits nothing when the file is unknown.
   */
  openAttachment(eoiId: number, title: string): Observable<Blob> {
    const admin = this.isAdmin();
    const files = admin ? this.details.get(eoiId)?.attachments : this.noticeDetails.get(eoiId)?.attachments;
    const file = files?.find(a => a.title === title || a.fileName === title);
    if (!file) return EMPTY;
    const endpoint = admin ? API_ENDPOINTS.EOI_CONFIG.ATTACHMENT : API_ENDPOINTS.EOI_APPLY.ATTACHMENT;
    return this.http.blob(endpoint, { id: `${eoiId}/${file.id}` });
  }

  /**
   * Creates the EOI (or a draft), then uploads the files attached on the form.
   * Returns the saved EOI as the backend has it after the uploads.
   */
  createEoi(form: EoiFormData, saveAsDraft: boolean): Observable<EoiDetail> {
    const body = formToRequest(form, this.options(), saveAsDraft);
    return this.http.call<EoiDetail>(API_ENDPOINTS.EOI_CONFIG.ADD, { body, flags: QUIET }).pipe(
      switchMap(created => this.syncAttachments(created, form, null).pipe(catchError(() => of(created)))),
      tap(saved => this.upsert(saved))
    );
  }

  /** Updates the EOI, then removes and uploads attachments to match the form. */
  updateEoi(id: number, form: EoiFormData, saveAsDraft: boolean): Observable<EoiDetail> {
    const existing = this.details.get(id) ?? null;
    const body = formToRequest(form, this.options(), saveAsDraft, existing);
    const headers = existing?.concurrencyStamp ? { 'If-Match': existing.concurrencyStamp } : undefined;
    return this.http.call<EoiDetail>(API_ENDPOINTS.EOI_CONFIG.UPDATE, { id, body, headers, flags: QUIET }).pipe(
      switchMap(updated => this.syncAttachments(updated, form, existing)),
      tap(saved => this.upsert(saved))
    );
  }

  /**
   * Issues a corrigendum. A closed EOI is edited only after one is uploaded (the backend checks it), so the
   * edit is saved after this; the cached EOI takes the new concurrency stamp from the response.
   */
  addCorrigendum(id: number, title: string, file: File): Observable<EoiDetail> {
    return this.uploadAttachment(id, 'Corrigendum', title, file).pipe(tap(saved => this.upsert(saved)));
  }

  /** Uploads the office order constituting the committee (required before Save Committee). */
  addCommitteeOrder(id: number, title: string, file: File): Observable<EoiDetail> {
    return this.uploadAttachment(id, 'CommitteeOrder', title, file).pipe(tap(saved => this.remember(saved)));
  }

  setActive(id: number, isActive: boolean): Observable<EoiDetail> {
    return this.http
      .call<EoiDetail>(API_ENDPOINTS.EOI_CONFIG.SET_STATUS, { id, body: { isActive }, flags: QUIET })
      .pipe(tap(saved => this.upsert(saved)));
  }

  getCommittee(id: number): Observable<EoiCommittee> {
    return this.http.call<EoiCommittee>(API_ENDPOINTS.EOI_CONFIG.COMMITTEE, { id });
  }

  /** People who can sit on a committee. */
  committeeCandidates(search = ''): Observable<CommitteeAdmin[]> {
    return this.http
      .call<EoiUser[]>(API_ENDPOINTS.EOI_CONFIG.COMMITTEE_CANDIDATES, { params: { search, limit: 100 } })
      .pipe(map(list => (list ?? []).map(toCommitteeAdmin)));
  }

  saveCommittee(id: number, approverSsoId: string, memberSsoIds: string[]): Observable<EoiCommittee> {
    return this.http
      .call<EoiCommittee>(API_ENDPOINTS.EOI_CONFIG.SAVE_COMMITTEE, { id, body: { approverSsoId, memberSsoIds }, flags: QUIET })
      .pipe(
        tap(c => {
          const count = (c.approver ? 1 : 0) + (c.members?.length ?? 0);
          this.schemes.update(list =>
            list.map(s =>
              s.id === String(id)
                ? {
                    ...s,
                    committeeCount: count,
                    ...(count > 0
                      ? {
                          isEditable: false,
                          editDisabledReason: 'A committee has already been created for this EOI, so it can no longer be edited.'
                        }
                      : {})
                  }
                : s
            )
          );
        })
      );
  }

  // ---------------------------------------------------------------- internals

  private syncAttachments(saved: EoiDetail, form: EoiFormData, existing: EoiDetail | null): Observable<EoiDetail> {
    const { removed, added } = attachmentChanges(form, existing);
    const steps: Observable<EoiDetail>[] = [
      ...removed.map(attId => this.http.call<EoiDetail>(API_ENDPOINTS.EOI_CONFIG.DELETE_ATTACHMENT, { id: `${saved.id}/${attId}`, flags: QUIET })),
      ...added.map((a: EoiAttachment) => this.uploadAttachment(saved.id, 'Document', a.title, a.file))
    ];
    if (steps.length === 0) return of(saved);
    return from(steps).pipe(concatMap(step => step), last(), defaultIfEmpty(saved));
  }

  private uploadAttachment(
    id: number,
    kind: 'Document' | 'Corrigendum' | 'CommitteeOrder',
    title: string,
    file: File
  ): Observable<EoiDetail> {
    const body = new FormData();
    body.append('title', title);
    body.append('kind', kind);
    body.append('file', file, file.name);
    return this.http.call<EoiDetail>(API_ENDPOINTS.EOI_CONFIG.ADD_ATTACHMENT, { id, body, flags: QUIET });
  }

  private remember(detail: EoiDetail): void {
    this.details.set(detail.id, detail);
  }

  private upsert(detail: EoiDetail): void {
    this.remember(detail);
    const row = detailToScheme(detail);
    this.schemes.update(list => {
      const exists = list.some(s => s.id === row.id);
      const next = exists ? list.map(s => (s.id === row.id ? { ...s, ...row } : s)) : [row, ...list];
      return next.map((s, i) => ({ ...s, sNo: i + 1 }));
    });
  }
}
