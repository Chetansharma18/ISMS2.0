import { describe, it, expect } from 'vitest';
<<<<<<< HEAD
import type { ApplicantResponse, Scheme } from './eoi-state.models';
import { applyScrutinyDecision, filterResponsesByScheme, findDecisionTargetIndex, findSchemeById, matchesApplicationId } from './eoi-state.util';

const response = (over: Partial<ApplicantResponse>): ApplicantResponse =>
  ({ id: 'APP-1', regNumber: 'REG-1', schemeId: 'S-1', eoiRefNo: 'RSLDC/EOI/S-1', status: 'UNDER_SCRUTINY', uploadedDocuments: [], ...over }) as unknown as ApplicantResponse;
=======
import { formatDate, formatTime } from '../../../shared/utils/date.util';
import type { ApplicantResponse, Scheme } from './eoi-state.models';
import {
  applyScrutinyDecision,
  filterResponsesByScheme,
  findDecisionTargetIndex,
  findSchemeById,
  matchesApplicationId
} from './eoi-state.util';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

/** Only the fields the helpers read; the rest of a response does not matter here. */
function response(id: string, regNumber: string, schemeId: string): ApplicantResponse {
  return {
    id,
    regNumber,
    schemeId,
    eoiRefNo: `RSLDC/EOI/2026/${schemeId}`,
    anonymousLabel: `Company ${id.slice(-1)}`,
    status: 'UNDER_SCRUTINY',
    statusDisplay: 'Under Review',
    emdStatus: 'PAID',
    activityLog: [],
    uploadedDocuments: []
  } as unknown as ApplicantResponse;
}

function scheme(id: string, refNo: string): Scheme {
  return { id, refNo } as Scheme;
}

const responses = (): ApplicantResponse[] => [
  response('APP-1', 'REG-1', 'SCH-A'),
  response('APP-2', 'REG-2', 'SCH-A'),
  response('APP-3', 'REG-3', 'SCH-B')
];

describe('eoi-state.util', () => {
<<<<<<< HEAD
  it('matches a response by id or registration number only', () => {
    const r = response({});
    expect(matchesApplicationId(r, 'APP-1')).toBe(true);
    expect(matchesApplicationId(r, 'REG-1')).toBe(true);
    expect(matchesApplicationId(r, 'APP-2')).toBe(false);
    expect(findDecisionTargetIndex([response({ id: 'A' }), r], 'APP-1')).toBe(1);
  });

  it('filters responses by scheme', () => {
    const list = [response({ id: 'A', schemeId: 'S-1' }), response({ id: 'B', schemeId: 'S-2', eoiRefNo: 'RSLDC/EOI/S-2' })];
    expect(filterResponsesByScheme(list, 'S-2').map(r => r.id)).toEqual(['B']);
    expect(filterResponsesByScheme(list, 'ALL')).toHaveLength(2);
  });

  it('finds a scheme by id or ref number', () => {
    const schemes = [{ id: 'S-1', refNo: 'RSLDC/EOI/2026/S-1' }] as unknown as Scheme[];
    expect(findSchemeById(schemes, 'S-1')?.id).toBe('S-1');
    expect(findSchemeById(schemes, 'X')).toBeUndefined();
  });

  it('applies a decision: rejection refunds the EMD and the score is clamped', () => {
    const rejected = applyScrutinyDecision(response({}), { status: 'REJECTED', technicalScore: 140 } as never);
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.emdStatus).toBe('REFUNDED');
    expect(rejected.scrutinyDetails?.technicalScore).toBe(100);
    expect(applyScrutinyDecision(response({}), { status: 'APPROVED' } as never).emdStatus).toBe('PAID');
=======
  it('findSchemeById matches by id or ref number', () => {
    const schemes = [scheme('SCH-A', 'RSLDC/EOI/2026/SCH-A'), scheme('SCH-B', 'RSLDC/EOI/2026/SCHEME-B-02')];
    expect(findSchemeById(schemes, 'SCH-A')?.id).toBe('SCH-A');
    expect(findSchemeById(schemes, 'SCHEME-B-02')?.id).toBe('SCH-B');
    expect(findSchemeById(schemes, 'unknown')).toBeUndefined();
  });

  it('filterResponsesByScheme returns everything for no id or ALL', () => {
    const list = responses();
    expect(filterResponsesByScheme(list)).toBe(list);
    expect(filterResponsesByScheme(list, 'ALL')).toBe(list);
    expect(filterResponsesByScheme(list, 'SCH-A').length).toBe(2);
    expect(filterResponsesByScheme(list, 'NOPE')).toEqual([]);
  });

  it('matchesApplicationId accepts the id or the registration number', () => {
    const [first] = responses();
    expect(matchesApplicationId(first, 'APP-1')).toBe(true);
    expect(matchesApplicationId(first, 'REG-1')).toBe(true);
    expect(matchesApplicationId(first, 'APP-2')).toBe(false);
  });

  it('findDecisionTargetIndex resolves ids and returns -1 when missing', () => {
    const list = responses();
    expect(findDecisionTargetIndex(list, 'APP-3')).toBe(2);
    expect(findDecisionTargetIndex(list, 'REG-2')).toBe(1);
    expect(findDecisionTargetIndex(list, 'APP-9')).toBe(-1);
  });

  it('applyScrutinyDecision approves with a clamped score and keeps the EMD paid', () => {
    const [target] = responses();
    const now = new Date(2026, 8, 10, 16, 40);
    const result = applyScrutinyDecision(
      target,
      { status: 'APPROVED', grade: 'Grade A', technicalScore: 140, remarks: 'ok' },
      now
    );
    expect(result).not.toBe(target);
    expect(result.status).toBe('APPROVED');
    expect(result.statusDisplay).toBe('Approved');
    expect(result.emdStatus).toBe('PAID');
    expect(result.scrutinyDetails?.technicalScore).toBe(100);
    expect(result.scrutinyDetails?.scrutinyOfficer).toBe('Committee Member 1');
    expect(result.scrutinyDetails?.decisionTimestamp).toBe(`${formatDate(now)} ${formatTime(now)}`);
  });

  it('applyScrutinyDecision rejects, refunds the EMD and clamps a negative score', () => {
    const [target] = responses();
    const result = applyScrutinyDecision(target, {
      status: 'REJECTED',
      grade: 'Grade E',
      technicalScore: -5,
      remarks: 'no',
      disqualificationReason: 'Incomplete',
      scrutinyOfficer: 'Officer X'
    });
    expect(result.status).toBe('REJECTED');
    expect(result.statusDisplay).toBe('Rejected');
    expect(result.emdStatus).toBe('REFUNDED');
    expect(result.scrutinyDetails?.technicalScore).toBe(0);
    expect(result.scrutinyDetails?.disqualificationReason).toBe('Incomplete');
    expect(result.scrutinyDetails?.scrutinyOfficer).toBe('Officer X');
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  });
});
