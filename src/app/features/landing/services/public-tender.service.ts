import { Injectable, inject, signal } from '@angular/core';
import { catchError, map, of, timeout } from 'rxjs';

/** The landing page gives up on the tenders after this and offers "Try Again" (the API's own limit is longer). */
export const PUBLIC_LOAD_TIMEOUT_MS = 15_000;

/** Shared smooth auto-scroll speed (px/sec) for Latest News ticker and Latest EOI list. */
export const LANDING_SCROLL_SPEED_PX_PER_SEC = 35;
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { toPaginated } from '../../../core/http/response-adapter';
import { formatDate } from '../../../shared/utils/date.util';
import type { EoiOpenNotice } from '../../tenders/services/eoi-config.model';

export type PublicTenderStatus = 'Open' | 'Upcoming' | 'Closed' | 'Cancelled';

export interface PublicTenderDocument {
  id?: string;
  title: string;
  fileName: string;
  documentType?: string;
  url?: string;
}

export interface PublicTenderItem {
  id: string;
  eoiId?: number;
  refNo?: string;
  eoiRefNo?: string;
  date: string;
  closingDate?: string;
  startDate?: string;
  preBidDate?: string;
  clarificationDeadline?: string;
  openingDate?: string;
  category: string;
  schemeName?: string;
  schemeCategory?: string;
  issuingAuthority?: string;
  tenderType?: string;
  isNew: boolean;
  status: PublicTenderStatus;
  title: string;
  estimatedBudget?: number | string;
  emdAmount?: number | string;
  processingFee?: number | string;
  applicationFee?: number | string;
  eligibleOrganizations?: string;
  qualificationCriteria?: string;
  experienceRequirements?: string;
  requiredDocuments?: string[];
  termsAndConditions?: string;
  description?: string;
  scopeOfWork?: string;
  applicationInstructions?: string;
  documents?: PublicTenderDocument[];
  /** Empanelment period, from the notice's `durationYears`. */
  durationYears?: number;
  /** The fees are waived for this EOI (`isFeeExempted`). */
  isFeeExempted?: boolean;
  /** The signed-in user's own application to this EOI, when there is one (`myApplication`). */
  myApplication?: { id: number; applicationNo: string; status: string } | null;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const amount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && value.trim() && !isNaN(+value) ? +value : undefined;

/** Today as YYYY-MM-DD in India time, the calendar every EOI date is in. */
function todayIst(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

/**
 * The notice's status: the backend's own when it sends one, else from its dates (before the publication date:
 * Upcoming; after the closing date: Closed; otherwise Open).
 */
export function noticeStatus(raw: Record<string, unknown>, today: string = todayIst()): PublicTenderStatus {
  const sent = text(raw['status']).toLowerCase();
  if (sent) {
    if (sent.includes('cancel')) return 'Cancelled';
    if (sent.includes('upcom')) return 'Upcoming';
    if (sent.includes('clos') || sent.includes('expir')) return 'Closed';
    return 'Open';
  }
  const published = text(raw['publishedDate'] ?? raw['dateOfOpening']).slice(0, 10);
  const closing = text(raw['closingDate'] ?? raw['dateOfClosing']).slice(0, 10);
  if (published && published > today) return 'Upcoming';
  if (closing && closing < today) return 'Closed';
  return 'Open';
}


/** One notice of GET /eoi/notices as the landing page shows it, read from the fields the API sends. */
export function mapNoticeToPublicTender(notice: EoiOpenNotice): PublicTenderItem {
  const n = notice as unknown as Record<string, unknown>;
  const ref = text(n['refNo']) || text(n['eoiRefNo']) || `EOI-${notice.id}`;
  const status = noticeStatus(n);
  const eoiCategory = n['eoiCategory'] && typeof n['eoiCategory'] === 'object' ? (n['eoiCategory'] as Record<string, unknown>) : {};
  const schemeName = text(n['schemeName']) || text(n['title']);
  const mine = n['myApplication'] && typeof n['myApplication'] === 'object' ? (n['myApplication'] as Record<string, unknown>) : null;
  const exempt = n['isFeeExempted'] === true;

  const rawPublished = text(n['publishedDate']) || text(n['dateOfOpening']);
  const rawClosing = text(n['closingDate']) || text(n['dateOfClosing']);

  return {
    id: ref,
    eoiId: typeof notice.id === 'number' ? notice.id : undefined,
    refNo: ref,
    eoiRefNo: ref,
    date: rawPublished ? formatDate(rawPublished) : '',
    closingDate: rawClosing ? formatDate(rawClosing) : undefined,
    category: text(eoiCategory['name']) || text(eoiCategory['code']) || text(n['schemeCategory']) || 'EOI',
    schemeName,
    schemeCategory: text(n['schemeCategory']) || text(n['schemeCategoryName']) || undefined,
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: status === 'Open',
    status,
    title: text(n['title']) || schemeName || ref,
    emdAmount: exempt ? undefined : amount(n['emdFee'] ?? n['emdAmount']),
    processingFee: exempt ? undefined : amount(n['processFee'] ?? n['processingFee']),
    description: text(n['description']) || undefined,
    durationYears: amount(n['durationYears']),
    isFeeExempted: exempt,
    myApplication: mine && typeof mine['id'] === 'number'
      ? { id: mine['id'] as number, applicationNo: text(mine['applicationNo']), status: text(mine['status']) }
      : null
  };
}

@Injectable({ providedIn: 'root' })
export class PublicTenderService {
  private readonly http = inject(HttpService, { optional: true });

  readonly tenders = signal<PublicTenderItem[]>([]);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  private loadedOnce = false;

  loadPublicTenders(force = false): void {
    if (this.loading() || (this.loadedOnce && !force)) return;
    if (!this.http) return;

    this.loading.set(true);
    this.error.set(null);
    this.http
      .call<unknown>(API_ENDPOINTS.EOI_APPLY.NOTICES, {
        params: { page: 1, pageSize: 50 },
        flags: { skipErrorToast: true }
      })
      .pipe(
        timeout({ first: PUBLIC_LOAD_TIMEOUT_MS }),
        map(res => toPaginated<EoiOpenNotice>(res).items.map(mapNoticeToPublicTender)),
        catchError(() => {
          this.error.set('Unable to load EOIs.');
          return of(null);
        })
      )
      .subscribe(items => {
        this.loading.set(false);
        this.loadedOnce = true;
        this.tenders.set(items ?? []);
      });
  }
}
