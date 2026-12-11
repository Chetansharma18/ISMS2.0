import { describe, expect, it } from 'vitest';
import type { ReadinessDto } from '../eoi/components/generate-empanelment-order-modal/result-orders.util';
import type { EoiReviewNotice } from '../eoi/pages/department-eoi-view/department-eoi-view.util';
import { filterResultsRows, needsReadiness, noticesFrom, resultsBadge, toResultsRow } from './eoi-results-publish.util';

const notice = (extra: Partial<EoiReviewNotice> = {}): EoiReviewNotice => ({
  sNo: 1,
  eoiId: 3,
  refNo: 'RSLDC/EOI/1',
  schemeName: 'Scheme 1',
  schemeCategory: 'Category 1',
  eoiCategory: null,
  publishedDate: '2026-06-01',
  closingDate: '2026-07-01',
  status: 'Closed',
  responseCount: 4,
  isLocked: true,
  myRoles: [],
  resultsPublishedAt: null,
  ...extra
});

const readiness = (extra: Partial<ReadinessDto> = {}): ReadinessDto => ({
  eoiId: 3,
  refNo: 'RSLDC/EOI/1',
  round: 1,
  ready: true,
  missing: [],
  resultsPublishedAt: null,
  canPublish: true,
  orders: [
    { type: 'Empanelment', required: true, applications: 3, orderId: 11, version: 1, status: 'Final', ready: true },
    { type: 'Rejection', required: true, applications: 1, orderId: 12, version: 1, status: 'Final', ready: true }
  ],
  ...extra
});

describe('toResultsRow', () => {
  it('shows a published EOI with its e-signed orders', () => {
    const row = toResultsRow(
      notice({ resultsPublishedAt: '2026-08-10T06:30:00' }),
      readiness({
        resultsPublishedAt: '2026-08-10T06:30:00',
        canPublish: false,
        orders: [{ type: 'Empanelment', required: true, applications: 3, orderId: 11, version: 1, status: 'Published', ready: true }]
      }),
      0
    );
    expect(row).toMatchObject({ state: 'published', stateLabel: 'Published', canPublish: false });
    expect(row.detail).toContain('Published on');
    expect(row.orders).toEqual([{ orderId: 11, type: 'Empanelment', title: 'Final Empanelment Order', status: 'Published' }]);
  });

  it('can publish when every order is e-signed and the user is a publisher', () => {
    expect(toResultsRow(notice(), readiness(), 0)).toMatchObject({ state: 'ready', canPublish: true });
    expect(toResultsRow(notice(), readiness({ canPublish: false }), 0)).toMatchObject({ state: 'ready', canPublish: false });
  });

  it('says what is missing while orders are pending, and lists no unsigned orders', () => {
    const row = toResultsRow(
      notice(),
      readiness({
        ready: false,
        canPublish: false,
        missing: ['The Rejection Order is not e-signed yet.'],
        orders: [{ type: 'Rejection', required: true, applications: 1, orderId: 12, version: 1, status: 'Draft', ready: false }]
      }),
      0
    );
    expect(row).toMatchObject({ state: 'pending', detail: 'The Rejection Order is not e-signed yet.', orders: [] });
  });

  it('has nothing to publish before closing or without responses', () => {
    expect(toResultsRow(notice({ status: 'Open' }), null, 0).state).toBe('notClosed');
    expect(toResultsRow(notice({ responseCount: 0 }), null, 0).state).toBe('noResponses');
    expect(toResultsRow(notice(), null, 0).state).toBe('unknown');
  });
});

describe('needsReadiness', () => {
  it('loads the readiness only for closed EOIs with responses, or published ones', () => {
    expect(needsReadiness(notice())).toBe(true);
    expect(needsReadiness(notice({ status: 'Open' }))).toBe(false);
    expect(needsReadiness(notice({ responseCount: 0 }))).toBe(false);
    expect(needsReadiness(notice({ status: 'Open', resultsPublishedAt: '2026-08-10T06:30:00' }))).toBe(true);
  });
});

describe('filterResultsRows', () => {
  it('filters by state and text and numbers the rows again', () => {
    const rows = [
      toResultsRow(notice({ eoiId: 1, refNo: 'A' }), readiness(), 0),
      toResultsRow(notice({ eoiId: 2, refNo: 'B', resultsPublishedAt: '2026-08-10T06:30:00' }), null, 1)
    ];
    expect(filterResultsRows(rows, '', 'published').map(r => [r.id, r.sNo])).toEqual([[2, 1]]);
    expect(filterResultsRows(rows, 'a', 'all').map(r => r.id)).toEqual([1]);
    expect(resultsBadge('ready')).toBe('info');
  });

  it('reads the EOI list whatever its envelope', () => {
    expect(noticesFrom({ items: [notice()], totalCount: 1 }).map(n => n.eoiId)).toEqual([3]);
  });
});
