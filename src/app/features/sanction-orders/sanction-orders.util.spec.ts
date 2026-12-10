import { describe, expect, it } from 'vitest';
import type { SanctionCandidate, SanctionFormSchema, SanctionLine } from './sanction-orders.models';
import {
  changeSummary,
  cleanApplicationKey,
  sanctionFileName,
  contentChanged,
  formatAmount,
  isSubClause,
  lineChanged,
  lineFormFromSchema,
  secondsUntil,
  timelineLabel,
  toContent,
  toContentForm,
  toLineForm,
  toLineRequest
} from './sanction-orders.util';

const line: SanctionLine = {
  id: 5, applicationId: 11, applicationNo: 'APP-2026-000001', agencyName: 'Company 1', grade: 'A',
  districtId: 3, districtName: 'District 1', sectors: [{ id: 7, name: 'Sector 1' }], target: 120,
  gradeMinTarget: 100, gradeMaxTarget: 120, gradeRange: '120 - 100', districtSource: 'EoiForm', sectorSource: 'Otr', sortOrder: 1,
  actions: {}
};

const candidate: SanctionCandidate = {
  applicationId: 12, applicationNo: 'APP-2026-000002', agencyName: 'Company 2', grade: 'B', state: 'Missing', lineCount: 0
};

/** The row form GET /sanction-orders/{id}/lines/form?applicationId= sends for an agency that has no row yet. */
const schema: SanctionFormSchema = {
  title: 'Sanction row - Company 2 (APP-2026-000002)',
  submitAction: { method: 'POST', url: '/api/sanction-orders/1/lines', ifMatch: 'abc' },
  fields: [
    { key: 'applicationId', label: 'Application ID', type: 'number', placeholder: '12', hint: 'APP-2026-000002' },
    { key: 'districtId', label: 'Sanction District', type: 'select', placeholder: '4', options: [{ value: '4', label: 'District 2 (EOI form)' }] },
    { key: 'sectorIds', label: 'Sanction Sector (s)', type: 'multiselect', placeholder: '7,9', options: [{ value: '7', label: 'Sector 1 (OTR)' }] },
    { key: 'target', label: 'Sanction Target', type: 'number', min: 60, max: 90, placeholder: '90', hint: 'Grade B (90 - 60): by default the Max Range.' }
  ]
};

describe('sanction-orders.util', () => {
  it('maps a row to the form and back to a request', () => {
    const form = toLineForm(line);
    expect(form.districtId).toBe('3');
    expect(form.sectorIds).toEqual(['7']);
    expect(lineChanged(form, line)).toBe(false);
    form.sectorIds = ['7', '9'];
    form.target = '110';
    expect(lineChanged(form, line)).toBe(true);
    const result = toLineRequest(form);
    expect('request' in result && result.request).toEqual({ applicationId: 11, districtId: 3, sectorIds: [7, 9], target: 110 });
  });

  it('needs a district, a sector and a whole target within the grade range', () => {
    expect('error' in toLineRequest({ ...toLineForm(line), districtId: '' })).toBe(true);
    expect('error' in toLineRequest({ ...toLineForm(line), sectorIds: [] })).toBe(true);
    expect('error' in toLineRequest({ ...toLineForm(line), target: '1.5' })).toBe(true);
    const low = toLineRequest({ ...toLineForm(line), target: '99' });
    expect('error' in low && low.error).toContain('100 to 120');
    expect('error' in toLineRequest({ ...toLineForm(line), target: '121' })).toBe(true);
    expect('request' in toLineRequest({ ...toLineForm(line), target: '100' })).toBe(true);
  });

  it('fills a new row from the empanelment order for an Application No.', () => {
    const row = lineFormFromSchema(candidate, schema);
    expect(row).toEqual({
      id: null, applicationId: 12, applicationNo: 'APP-2026-000002', agencyName: 'Company 2', grade: 'B',
      gradeRange: '90 - 60', minTarget: 60, maxTarget: 90, districtId: '4', sectorIds: ['7', '9'], target: '90'
    });
    const result = toLineRequest(row);
    expect('request' in result && result.request).toEqual({ applicationId: 12, districtId: 4, sectorIds: [7, 9], target: 90 });
    // An agency whose EOI form and OTR name no place: the officer chooses them.
    const empty = lineFormFromSchema(candidate, { ...schema, fields: schema.fields.map(f => ({ ...f, placeholder: f.key === 'target' ? '90' : '' })) });
    expect([empty.districtId, empty.sectorIds]).toEqual(['', []]);
    expect(cleanApplicationKey('  APP-2026- 000002 ')).toBe('APP-2026-000002');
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
    const added = { applicationNo: 'APP-1', agencyName: 'Company 1', district: 'District 1', sectors: 'Sector 1', grade: 'A', target: 30 };
    const lines = changeSummary({
      previousOrderNo: 'SAN/X/01', previousRevision: 1, totalTargetBefore: 100, totalTargetAfter: 120,
      linesAdded: [added], linesRemoved: [], agenciesAdded: ['APP-1'], agenciesRemoved: [], textChanged: ['Subject'], hasChanges: true,
      linesChanged: [{
        applicationNo: 'APP-2', agencyName: 'Company 2', districtBefore: 'District 1', districtAfter: 'District 1',
        sectorsBefore: 'Sector 1', sectorsAfter: 'Sector 1, Sector 2', targetBefore: 50, targetAfter: 60
      }]
    });
    expect(lines).toEqual([
      'Total target 100 → 120.',
      'Agencies added: APP-1.',
      'Row added: APP-1, District 1 / Sector 1, target 30.',
      'Row changed: APP-2: sectors Sector 1 → Sector 1, Sector 2, target 50 → 60.',
      'Text changed: Subject.'
    ]);
  });

  it('names the downloaded file after the order number', () => {
    expect(sanctionFileName('SAN/RSLDC/EOI/VYUPY/2026-27/01/02')).toBe('Sanction-Order-SAN-RSLDC-EOI-VYUPY-2026-27-01-02.pdf');
    expect(sanctionFileName(null)).toBe('Sanction-Order.pdf');
  });
});
