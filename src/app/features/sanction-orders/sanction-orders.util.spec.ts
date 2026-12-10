import { describe, expect, it } from 'vitest';
import type { SanctionLine } from './sanction-orders.models';
import {
  changeSummary,
  sanctionFileName,
  contentChanged,
  formatAmount,
  isSubClause,
  lineChanged,
  secondsUntil,
  timelineLabel,
  toContent,
  toContentForm,
  toLineForm,
  toLineRequest
} from './sanction-orders.util';

const line: SanctionLine = {
  id: 5, applicationId: 11, applicationNo: 'APP-2026-000001', agencyName: 'Company 1', grade: 'A',
  districtId: 3, districtName: 'District 1', sectorId: null, sectorName: null, target: 150, amount: null, category: 'A-1 (Skill)', sortOrder: 1
};

describe('sanction-orders.util', () => {
  it('maps a line to the form and back to a request', () => {
    const form = toLineForm(line);
    expect(form.districtId).toBe('3');
    expect(form.sectorId).toBe('');
    expect(lineChanged(form, line)).toBe(false);
    form.sectorId = '7';
    form.amount = '6,00,000.555';
    expect(lineChanged(form, line)).toBe(true);
    const result = toLineRequest(form);
    expect('request' in result && result.request).toEqual({
      applicationId: 11, districtId: 3, sectorId: 7, target: 150, amount: 600000.56, category: 'A-1 (Skill)'
    });
  });

  it('refuses a target below 1 or a negative amount, and allows empty values on a draft', () => {
    expect('error' in toLineRequest({ ...toLineForm(line), target: '0' })).toBe(true);
    expect('error' in toLineRequest({ ...toLineForm(line), target: '1.5' })).toBe(true);
    expect('error' in toLineRequest({ ...toLineForm(line), amount: '-1' })).toBe(true);
    const empty = toLineRequest({ ...toLineForm(line), districtId: '', target: '', category: ' ' });
    expect('request' in empty && empty.request).toEqual(expect.objectContaining({ districtId: null, target: null, category: null }));
  });

  it('sends empty text as null and drops empty list rows', () => {
    const form = toContentForm({ title: 'Sanction Order', subject: null, terms: ['1. First', ''], copyTo: ['File Copy'] });
    expect(form.subject).toBe('');
    form.terms.push({ text: '  ' });
    const content = toContent(form);
    expect(content.subject).toBeNull();
    expect(content.terms).toEqual(['1. First']);
    expect(contentChanged(form, { title: 'Sanction Order', terms: ['1. First'], copyTo: ['File Copy'] })).toBe(false);
    form.title = 'Annual Sanction Order';
    expect(contentChanged(form, { title: 'Sanction Order', terms: ['1. First'], copyTo: ['File Copy'] })).toBe(true);
  });

  it('formats and labels', () => {
    expect(formatAmount(1234567.5)).toBe('12,34,567.50');
    expect(formatAmount(null)).toBe('');
    expect(timelineLabel('esign')).toBe('E-signed');
    expect(timelineLabel('other')).toBe('other');
    expect(isSubClause('6.1. Installation')).toBe(true);
    expect(isSubClause('ii. The masked')).toBe(true);
    expect(isSubClause('7. Logo')).toBe(false);
    expect(secondsUntil(new Date(10_500).toISOString(), 1_000)).toBe(10);
    expect(secondsUntil(null, 0)).toBe(0);
  });

  it('summarises the changes against the previous order', () => {
    const line = { applicationNo: 'APP-1', agencyName: 'Company 1', district: 'District 1', sector: 'Sector 1', category: 'A-1', grade: 'A', target: 30, amount: null };
    const lines = changeSummary({
      previousOrderNo: 'SAN/X/01', previousRevision: 1, totalTargetBefore: 100, totalTargetAfter: 120, totalAmountBefore: 0, totalAmountAfter: 0,
      linesAdded: [line], linesRemoved: [], agenciesAdded: ['APP-1'], agenciesRemoved: [], textChanged: ['Subject'], hasChanges: true,
      linesChanged: [{ ...line, applicationNo: 'APP-2', targetBefore: 50, targetAfter: 60, amountBefore: null, amountAfter: null, categoryBefore: 'A-1', categoryAfter: 'A-1' }]
    });
    expect(lines).toEqual([
      'Total target 100 → 120.',
      'Agencies added: APP-1.',
      'Line added: APP-1, District 1 / Sector 1, target 30.',
      'Line changed: APP-2, District 1 / Sector 1: target 50 → 60.',
      'Text changed: Subject.'
    ]);
  });

  it('names the downloaded file after the order number', () => {
    expect(sanctionFileName('SAN/RSLDC/EOI/VYUPY/2026-27/01/02')).toBe('Sanction-Order-SAN-RSLDC-EOI-VYUPY-2026-27-01-02.pdf');
    expect(sanctionFileName(null)).toBe('Sanction-Order.pdf');
  });
});