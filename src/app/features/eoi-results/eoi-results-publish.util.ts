import type { ReadinessDto } from '../eoi/components/generate-empanelment-order-modal/result-orders.util';
import { ORDER_TITLE, OrderType } from '../eoi/components/generate-empanelment-order-modal/result-orders.util';
import type { EoiReviewNotice } from '../eoi/pages/department-eoi-view/department-eoi-view.util';
import { toPaginated } from '../../core/http/response-adapter';
import { formatDateMedium, formatDateTime } from '../../shared/utils/date.util';

/**
 * Where an EOI's results stand:
 * - published: the e-signed orders were released to the applicants (and posted on the News page)
 * - ready:     every required order is e-signed; a results publisher can publish now
 * - pending:   orders are still to be generated or e-signed (`detail` says what is missing)
 * - notClosed: the EOI is still open (or scheduled): no results yet
 * - noResponses: closed without submitted applications: nothing to publish
 * - unknown:   the readiness could not be loaded
 */
export type ResultsState = 'published' | 'ready' | 'pending' | 'notClosed' | 'noResponses' | 'unknown';

export type ResultsFilter = 'all' | 'ready' | 'published' | 'pending';

/** An order of the EOI that has an e-signed copy to open. */
export interface ResultsOrderLink {
  orderId: number;
  type: OrderType;
  title: string;
  status: string;
}

export interface ResultsRow {
  id: number;
  sNo: number;
  refNo: string;
  scheme: string;
  closing: string;
  responses: number;
  state: ResultsState;
  stateLabel: string;
  /** Published date, what is missing, or why there is nothing to publish. */
  detail: string;
  canPublish: boolean;
  orders: ResultsOrderLink[];
}

const STATE_LABEL: Record<ResultsState, string> = {
  published: 'Published',
  ready: 'Ready to Publish',
  pending: 'Orders Pending',
  notClosed: 'EOI Not Closed',
  noResponses: 'No Responses',
  unknown: 'Not Available'
};

/** Order statuses with a signed copy: Final (signed copy uploaded), Signed (e-signed) and Published. */
const SIGNED_STATUSES = new Set(['final', 'signed', 'published']);

function utc(value: string | null | undefined): string | null {
  if (!value) return null;
  return /[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
}

function day(value: string | null | undefined): string {
  if (!value) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? formatDateMedium(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), '-') : value;
}

/** Does the EOI need its readiness loaded (closed with responses, or already published)? */
export function needsReadiness(n: Pick<EoiReviewNotice, 'status' | 'responseCount' | 'resultsPublishedAt'>): boolean {
  return !!n.resultsPublishedAt || (n.status === 'Closed' && (n.responseCount ?? 0) > 0);
}

/** One row from the EOI (GET /api/eoi/responses) and its readiness (GET .../results), null when not loaded. */
export function toResultsRow(n: EoiReviewNotice, readiness: ReadinessDto | null, index: number): ResultsRow {
  const publishedAt = readiness?.resultsPublishedAt ?? n.resultsPublishedAt ?? null;
  let state: ResultsState;
  let detail: string;
  if (publishedAt) {
    state = 'published';
    detail = `Published on ${formatDateTime(utc(publishedAt))}`;
  } else if (n.status !== 'Closed') {
    state = 'notClosed';
    detail = 'Results can be published after the EOI closes.';
  } else if ((n.responseCount ?? 0) === 0) {
    state = 'noResponses';
    detail = 'No applications were submitted.';
  } else if (!readiness) {
    state = 'unknown';
    detail = 'The result status could not be loaded.';
  } else if (readiness.ready) {
    state = 'ready';
    detail = readiness.canPublish ? 'All orders are e-signed.' : 'All orders are e-signed; a results publisher can publish them.';
  } else {
    state = 'pending';
    detail = readiness.missing?.length ? readiness.missing.join(' ') : 'The orders are not e-signed yet.';
  }

  const orders: ResultsOrderLink[] = (readiness?.orders ?? [])
    .filter(o => o.required && o.orderId != null && SIGNED_STATUSES.has((o.status ?? '').toLowerCase()))
    .map(o => ({ orderId: o.orderId as number, type: o.type, title: ORDER_TITLE[o.type] ?? `${o.type} Order`, status: o.status ?? '' }));

  return {
    id: n.eoiId,
    sNo: index + 1,
    refNo: n.refNo,
    scheme: n.schemeName,
    closing: day(n.closingDate),
    responses: n.responseCount ?? 0,
    state,
    stateLabel: STATE_LABEL[state],
    detail,
    canPublish: state === 'ready' && !!readiness?.canPublish,
    orders
  };
}

export function noticesFrom(res: unknown): EoiReviewNotice[] {
  return toPaginated<EoiReviewNotice>(res).items.filter(n => n && typeof n.eoiId === 'number');
}

export function filterResultsRows(rows: readonly ResultsRow[], query: string, filter: ResultsFilter): ResultsRow[] {
  const q = query.trim().toLowerCase();
  return rows
    .filter(r => filter === 'all' || r.state === filter)
    .filter(r => !q || [r.refNo, r.scheme, r.stateLabel].some(v => v.toLowerCase().includes(q)))
    .map((r, i) => ({ ...r, sNo: i + 1 }));
}

export function resultsBadge(state: ResultsState): 'success' | 'info' | 'warning' | 'neutral' {
  return state === 'published' ? 'success' : state === 'ready' ? 'info' : state === 'pending' ? 'warning' : 'neutral';
}
