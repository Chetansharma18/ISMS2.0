import { describe, it, expect } from 'vitest';
import type { ApplicantResponse, Scheme } from './eoi-state.models';
import { applyScrutinyDecision, filterResponsesByScheme, findDecisionTargetIndex, findSchemeById, matchesApplicationId } from './eoi-state.util';

const response = (over: Partial<ApplicantResponse>): ApplicantResponse =>
  ({ id: 'APP-1', regNumber: 'REG-1', schemeId: 'S-1', eoiRefNo: 'RSLDC/EOI/S-1', status: 'UNDER_SCRUTINY', uploadedDocuments: [], ...over }) as unknown as ApplicantResponse;

describe('eoi-state.util', () => {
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
  });
});
