import { describe, expect, it } from 'vitest';
import type { ReportColumn, ReportDefinition, ReportTypeMeta } from './reports.models';
import {
  cellText,
  chartData,
  dateText,
  definitionFor,
  drillKeys,
  emptyDefinition,
  hasValue,
  opValueShape,
  parsePeriod,
  promptsParam
} from './reports.util';

const col = (key: string, type: ReportColumn['type'], extra: Partial<ReportColumn> = {}): ReportColumn => ({
  key,
  label: key,
  type,
  align: 'left',
  isMeasure: false,
  hidden: false,
  ...extra
});

describe('reports.util', () => {
  it('formats cells by type and value labels', () => {
    expect(cellText(1234.5, col('a', 'Money'))).toBe('₹ 1,234.50');
    expect(cellText(1200, col('a', 'Number'))).toBe('1,200');
    expect(cellText('2026-12-13', col('a', 'Date'))).toBe('13/12/2026');
    expect(cellText(true, col('a', 'Bool'))).toBe('Yes');
    expect(cellText('Approved', col('a', 'Enum', { valueLabels: { Approved: 'Approved (A+)' } }))).toBe('Approved (A+)');
    expect(cellText(null, col('a', 'Text'))).toBe('(Not set)');
    expect(cellText(null, col('m', 'Number', { isMeasure: true }))).toBe('0');
  });

  it('shows change % with a sign and "New" when there was nothing before', () => {
    expect(cellText(12.5, col('measure:0:change', 'Number', { isMeasure: true }))).toBe('+12.5%');
    expect(cellText(-3, col('measure:0:change', 'Number', { isMeasure: true }))).toBe('-3%');
    expect(cellText(null, col('measure:0:change', 'Number', { isMeasure: true }))).toBe('New');
  });

  it('keeps a date-only value on its calendar day', () => {
    expect(dateText('2026-01-01', false)).toBe('01/01/2026');
  });

  it('builds the drill keys from the key columns', () => {
    expect(drillKeys(['Jaipur', 'Agriculture', 5], { nextLevel: 1, keyColumns: [0, 1], keyParam: 'k0' })).toBe('["Jaipur","Agriculture"]');
    expect(drillKeys([null, 3], { nextLevel: 2, keyColumns: [0], keyParam: 'k1' })).toBe('[null]');
  });

  it('sends only the prompts that have a value', () => {
    expect(promptsParam({ a: '', b: null, c: [], d: 'x', e: ['', ''] })).toBe('{"d":"x"}');
    expect(promptsParam({ a: '' })).toBeUndefined();
    expect(hasValue(0)).toBe(true);
  });

  it('knows the value shape of an operator', () => {
    expect(opValueShape('eq')).toBe('single');
    expect(opValueShape('in')).toBe('list');
    expect(opValueShape('between')).toBe('range');
    expect(opValueShape('empty')).toBe('none');
  });

  it('reads relative periods', () => {
    expect(parsePeriod('thisMonth')).toEqual({ period: 'thisMonth' });
    expect(parsePeriod('lastNDays:30')).toEqual({ period: 'lastNDays', days: 30 });
    expect(parsePeriod('2026-01-01')).toBeNull();
  });

  it('builds chart series from value columns or a series column', () => {
    const columns = [col('district', 'Text'), col('status', 'Text'), col('measure:0', 'Number', { isMeasure: true, label: 'Count' })];
    const rows = [
      ['Jaipur', 'Approved', 2],
      ['Jaipur', 'Draft', 1],
      ['Kota', 'Approved', 4]
    ];
    expect(chartData({ columns, rows }, { type: 'column', categoryColumn: 0, valueColumns: [2], dataLabels: false })).toEqual({
      categories: ['Jaipur', 'Jaipur', 'Kota'],
      series: [{ name: 'Count', values: [2, 1, 4] }]
    });
    expect(chartData({ columns, rows }, { type: 'stackedColumn', categoryColumn: 0, seriesColumn: 1, valueColumns: [2], dataLabels: false })).toEqual({
      categories: ['Jaipur', 'Kota'],
      series: [
        { name: 'Approved', values: [2, 4] },
        { name: 'Draft', values: [1, 0] }
      ]
    });
  });

  it('keeps only the parts of the definition the type uses', () => {
    const summary: ReportTypeMeta = { type: 'Summary', sections: ['groupBy', 'measures', 'filters', 'sort', 'compare'], maxGroupBy: 4 };
    const def: ReportDefinition = {
      ...emptyDefinition(),
      heading: { en: ' Fees ' },
      columns: ['a'],
      groupBy: ['purpose'],
      measures: [{ fn: 'Count', field: '' }],
      filters: [{ field: 'status', op: 'empty', value: 'x', mode: 'Fixed', required: false }, { field: '', op: 'eq', mode: 'Fixed', required: false }]
    };
    const out = definitionFor('Summary', summary, def);
    expect(out.heading.en).toBe('Fees');
    expect(out.columns).toEqual([]);
    expect(out.groupBy).toEqual(['purpose']);
    expect(out.measures).toEqual([{ fn: 'Count', field: null, label: null }]);
    expect(out.filters).toEqual([{ field: 'status', op: 'empty', value: null, mode: 'Fixed', required: false }]);
  });

  it('gives a drill-down report its three levels', () => {
    const drill: ReportTypeMeta = { type: 'DrillDown', sections: ['levels', 'filters', 'compare'], maxGroupBy: 2, levels: [0, 1, 2] };
    const out = definitionFor('DrillDown', drill, { ...emptyDefinition(), levels: [{ level: 0, groupBy: ['district'], measures: [{ fn: 'Count' }], columns: [], sort: [] }] });
    expect(out.levels.map(l => l.level)).toEqual([0, 1, 2]);
    expect(out.levels[0].groupBy).toEqual(['district']);
    expect(out.levels[1].measures).toBeNull();
  });
});
