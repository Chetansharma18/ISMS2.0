import { describe, expect, it } from 'vitest';
import { attachmentProblem, fileSizeLabel, grievanceListParams, grievanceStatusTabs, grievanceStatusVariant } from './grievance.models';

describe('grievance.models', () => {
  it('maps every backend status to a badge, unknown to neutral', () => {
    expect(grievanceStatusVariant('Open')).toBe('info');
    expect(grievanceStatusVariant('InProgress')).toBe('warning');
    expect(grievanceStatusVariant('Resolved')).toBe('success');
    expect(grievanceStatusVariant('Closed')).toBe('neutral');
    expect(grievanceStatusVariant('Escalated')).toBe('neutral');
    expect(grievanceStatusVariant(undefined)).toBe('neutral');
  });

  it('builds the status tabs from the backend statuses and counts', () => {
    const tabs = grievanceStatusTabs(
      [
        { value: 'Open', label: 'Open' },
        { value: 'InProgress', label: 'In Progress' }
      ],
      { Open: 2, InProgress: 1 }
    );
    expect(tabs).toEqual([
      { id: 'All', label: 'All', count: 3 },
      { id: 'Open', label: 'Open', count: 2 },
      { id: 'InProgress', label: 'In Progress', count: 1 }
    ]);
  });

  it('sends only the filters that are set', () => {
    expect(grievanceListParams({ status: 'All', search: '  pay ', schemeId: 0, issueType: '', priority: null, page: 2 })).toEqual({
      search: 'pay',
      schemeId: 0,
      page: 2
    });
  });

  it('checks a picked file like the backend', () => {
    const rules = { extensions: ['.pdf', '.png'], maxSizeMb: 1 };
    expect(attachmentProblem(new File(['x'], 'a.PDF'), rules)).toBe('');
    expect(attachmentProblem(new File(['x'], 'a.exe'), rules)).toContain('Only');
    expect(attachmentProblem(new File([new Uint8Array(2 * 1024 * 1024)], 'a.png'), rules)).toContain('larger');
    expect(fileSizeLabel(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(fileSizeLabel(500)).toBe('1 KB');
  });
});
