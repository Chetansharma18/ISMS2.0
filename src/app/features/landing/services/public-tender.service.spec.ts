import { describe, it, expect } from 'vitest';
import { mapNoticeToPublicTender, noticeStatus } from './public-tender.service';
import type { EoiOpenNotice } from '../../tenders/services/eoi-config.model';

/** A notice as GET /eoi/notices returns it. */
const NOTICE = {
  id: 10,
  refNo: 'RSLDC/EOI/2025-26/02',
  schemeName: 'Scheme 1',
  schemeCategory: 'samarth',
  eoiCategory: { code: null },
  description: 'Empanelment of Skill Training Centers',
  publishedDate: '2025-01-15',
  closingDate: '2025-03-31',
  durationYears: 2,
  emdFee: 75000.0,
  processFee: 15000.0,
  isFeeExempted: false,
  myApplication: { id: 14, applicationNo: 'APP-2025-000205', status: 'UnderReview' }
} as unknown as EoiOpenNotice;

describe('public tenders', () => {
  it('reads the fields the notices API sends', () => {
    const item = mapNoticeToPublicTender(NOTICE);
    expect(item.closingDate).toBe('2025-03-31');
    expect(item.date).toBe('2025-01-15');
    expect(item.category).toBe('samarth');
    expect(item.emdAmount).toBe(75000);
    expect(item.processingFee).toBe(15000);
    expect(item.durationYears).toBe(2);
    expect(item.myApplication).toEqual({ id: 14, applicationNo: 'APP-2025-000205', status: 'UnderReview' });
  });

  it('works out the status from the dates when the API sends none', () => {
    const dates = { publishedDate: '2025-01-15', closingDate: '2025-03-31' };
    expect(noticeStatus(dates, '2025-02-01')).toBe('Open');
    expect(noticeStatus(dates, '2025-04-01')).toBe('Closed');
    expect(noticeStatus(dates, '2025-01-01')).toBe('Upcoming');
    expect(noticeStatus({ ...dates, status: 'Cancelled' }, '2025-02-01')).toBe('Cancelled');
  });

  it('leaves the fees out when they are exempted', () => {
    const item = mapNoticeToPublicTender({ ...NOTICE, isFeeExempted: true } as unknown as EoiOpenNotice);
    expect(item.isFeeExempted).toBe(true);
    expect(item.emdAmount).toBeUndefined();
  });
});
