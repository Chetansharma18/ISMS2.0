import { describe, expect, it } from 'vitest';
import {
  APPEAL_STATUS_FILTERS,
  appealStatusText,
  appealStatusVariant,
  authorityRemarkError,
  nextStepText,
  resultText
} from './eoi-appeals.util';

describe('eoi-appeals.util', () => {
  it('labels and colours appeal statuses, falling back for unknown ones', () => {
    expect(appealStatusText('Submitted')).toBe('Pending decision');
    expect(appealStatusText('AwaitingResponse')).toBe('Awaiting applicant response');
    expect(appealStatusText('Something')).toBe('Something');
    expect(appealStatusText(null)).toBe('-');
    expect(appealStatusVariant('Accepted')).toBe('success');
    expect(appealStatusVariant('Rejected')).toBe('danger');
    expect(appealStatusVariant('Unknown')).toBe('neutral');
  });

  it('offers every backend status as a filter, after "All"', () => {
    expect(APPEAL_STATUS_FILTERS[0]).toEqual({ value: '', label: 'All' });
    expect(APPEAL_STATUS_FILTERS.map(f => f.value)).toContain('ResponseSubmitted');
    expect(APPEAL_STATUS_FILTERS).toHaveLength(9);
  });

  it('shows the result with its grade', () => {
    expect(resultText('Approved', 'A')).toBe('Approved (Grade A)');
    expect(resultText('Rejected', null)).toBe('Rejected');
    expect(resultText(null)).toBe('-');
  });

  it('requires a remark only to reject, and caps its length', () => {
    expect(authorityRemarkError('accept', '')).toBe('');
    expect(authorityRemarkError('reject', '   ')).toBe('A remark is required to reject an appeal.');
    expect(authorityRemarkError('reject', 'Not enough evidence')).toBe('');
    expect(authorityRemarkError('accept', 'x'.repeat(1001))).toBe('Remark cannot exceed 1000 characters.');
  });

  it('explains the next step of the flow', () => {
    expect(nextStepText('Accepted')).toContain('response window');
    expect(nextStepText('Rejected')).toBe('The published result stands.');
    expect(nextStepText('Other')).toBe('');
  });
});
