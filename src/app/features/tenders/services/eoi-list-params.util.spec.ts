import { eoiListParams, listItemToScheme, noticeToScheme, statusChoicesFrom } from './eoi-config.util';
import type { EoiListItem, EoiOpenNotice } from './eoi-config.model';

describe('Active EOI list (backend paged)', () => {
  it('sends page, search, status and the chosen filters, leaving out empty and "ALL"', () => {
    expect(eoiListParams(2, 10, '  mmyky ', 'Open', { schemeCategory: 'Rajvik', eoiCategoryId: '', isActive: 'ALL', publishedOn: '2026-12-30' }, false))
      .toEqual({ page: 2, pageSize: 10, search: 'mmyky', status: 'Open', schemeCategory: 'Rajvik', publishedOn: '2026-12-30' });
    expect(eoiListParams(1, 10, '', 'ALL', {}, true)).toEqual({ page: 1, pageSize: 10, filter: true });
  });

  it('offers "All Status" before the backend statuses', () => {
    const filters = [{ key: 'status', label: 'Status', choices: [{ value: 'Open', label: 'Open' }, { value: 'Closed', label: 'Closed' }] }];
    expect(statusChoicesFrom(filters)).toEqual([
      { value: 'ALL', label: 'All Status' },
      { value: 'Open', label: 'Open' },
      { value: 'Closed', label: 'Closed' }
    ]);
    expect(statusChoicesFrom(null)).toEqual([{ value: 'ALL', label: 'All Status' }]);
  });

  it('keeps the backend row actions and the NEW flag', () => {
    const item = {
      sNo: 1, id: 7, refNo: 'RSLDC/EOI/2026-27/06', schemeName: 'Scheme 1', schemeCategory: 'Rajvik', eoiCategory: 'General',
      publishedDate: '2026-12-30', closingDate: '2026-12-31', status: 'Open', isActive: true, isFrozen: false, isEditable: false,
      editDisabledReason: 'open', committeeCount: 0, hasApprover: false, responseCount: 0, createdAt: '2026-12-29T10:00:00Z',
      isNew: true, actions: { view: { method: 'GET', url: '/api/eoi/configurations/7' } }
    } as unknown as EoiListItem;
    const row = listItemToScheme(item);
    expect(row.isNew).toBe(true);
    expect(Object.keys(row.actions ?? {})).toEqual(['view']);
    expect(listItemToScheme({ ...item, actions: null }).actions).toBeUndefined();
  });

  it('reads the applicant row (GET /eoi/notices): backend row number, status, NEW flag and actions', () => {
    const notice = {
      id: 6, refNo: 'RSLDC/EOI/2026-27/02', schemeName: 'Scheme 1', schemeCategory: 'Rajvik', eoiCategory: 'General',
      description: null, publishedDate: '2026-11-10', closingDate: '2026-12-15', durationYears: 2, emdFee: 50000, processFee: 10000,
      isFeeExempted: false, myApplication: null, sNo: 11, status: 'Closed', isNew: false,
      actions: { view: { method: 'GET', url: '/api/eoi/notices/6' } }
    } as EoiOpenNotice;
    const row = noticeToScheme(notice, 0);
    expect(row.sNo).toBe(11);
    expect(row.status).toBe('Closed');
    expect(row.isNew).toBe(false);
    expect(Object.keys(row.actions ?? {})).toEqual(['view']);
    // The detail of one notice carries no list fields: an open EOI, numbered by its position.
    const detail = noticeToScheme({ ...notice, sNo: undefined, status: undefined, actions: undefined }, 2);
    expect(detail.sNo).toBe(3);
    expect(detail.status).toBe('Open');
    expect(detail.actions).toBeUndefined();
  });
});
