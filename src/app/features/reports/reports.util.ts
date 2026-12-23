import { replaceEmdLabel } from '../../shared/utils/field-label.util';
import type {
  ReportChartResult,
  ReportColumn,
  ReportDefinition,
  ReportDrill,
  ReportField,
  ReportFilter,
  ReportLevel,
  ReportMeasure,
  ReportResult,
  ReportType,
  ReportTypeMeta
} from './reports.models';

/* Pure helpers of the report screens (no I/O). The backend plans and runs every report; these only show its answer. */

const two = (n: number) => String(n).padStart(2, '0');

/** A date-only or date-time value as the portal shows it: dd/MM/yyyy (with hh:mm for DateTime). */
export function dateText(value: unknown, withTime: boolean): string {
  if (value === null || value === undefined || value === '') return '';
  const raw = String(value);
  // A date-only value ("2026-12-13") is a calendar day: never shifted by the time zone.
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (day) return `${day[3]}/${day[2]}/${day[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const date = `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
  return withTime ? `${date} ${two(d.getHours())}:${two(d.getMinutes())}` : date;
}

/** One cell as text, by the column's type and value labels. Empty group values read "(Not set)". */
export function cellText(value: unknown, column: ReportColumn): string {
  if (column.key.endsWith(':change')) {
    if (value === null || value === undefined) return 'New';
    const n = Number(value);
    return Number.isFinite(n) ? `${n > 0 ? '+' : ''}${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%` : String(value);
  }
  if (value === null || value === undefined || value === '') return column.isMeasure ? '0' : '(Not set)';
  const label = column.valueLabels?.[String(value)];
  if (label) return label;
  switch (column.type) {
    case 'Money': {
      const n = Number(value);
      return Number.isFinite(n) ? `₹ ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : String(value);
    }
    case 'Number': {
      const n = Number(value);
      return Number.isFinite(n) ? n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : String(value);
    }
    case 'Date':
      return dateText(value, false);
    case 'DateTime':
      return dateText(value, true);
    case 'Bool':
      return value === true || value === 'true' ? 'Yes' : value === false || value === 'false' ? 'No' : String(value);
    default:
      return String(value);
  }
}

/** The query value that opens the next drill-down level for a row: a JSON array of its key columns' values. */
export function drillKeys(row: readonly unknown[], drill: ReportDrill): string {
  return JSON.stringify(drill.keyColumns.map(i => (i < row.length ? row[i] : null)));
}

/** A prompt value counts only when it says something (the backend skips empty prompts too). */
export function hasValue(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0 && value.some(v => hasValue(v));
  return true;
}

/** Operators that take no value. */
export function opNeedsValue(op: string): boolean {
  return !['empty', 'notEmpty', 'yes', 'no'].includes(op);
}

/** Operators whose value is a list (in / notIn) or a pair (between). */
export function opValueShape(op: string): 'single' | 'list' | 'range' | 'none' {
  if (!opNeedsValue(op)) return 'none';
  if (op === 'in' || op === 'notIn') return 'list';
  if (op === 'between') return 'range';
  return 'single';
}

/** The `prompts` query parameter: field -> value, only the prompts that have a value; undefined when none. */
export function promptsParam(values: Record<string, unknown>): string | undefined {
  const given = Object.fromEntries(Object.entries(values).filter(([, v]) => hasValue(v)));
  return Object.keys(given).length ? JSON.stringify(given) : undefined;
}

/** "lastNDays:30" -> { period: 'lastNDays', days: 30 }; a fixed date / range -> null. */
export function parsePeriod(value: unknown): { period: string; days?: number } | null {
  if (typeof value !== 'string' || /^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const m = /^lastNDays:(\d+)$/i.exec(value);
  if (m) return { period: 'lastNDays', days: Number(m[1]) };
  return value ? { period: value } : null;
}

// ------------------------------------------------------------------ charts

export interface ChartData {
  categories: string[];
  series: { name: string; values: number[] }[];
}

/**
 * The chart of a result: categories from the category column; one series per value column, or (with a series column)
 * one series per series value of the first value column.
 */
export function chartData(result: Pick<ReportResult, 'columns' | 'rows'>, chart: ReportChartResult): ChartData {
  const { columns, rows } = result;
  const cat = columns[chart.categoryColumn];
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  if (chart.seriesColumn === null || chart.seriesColumn === undefined) {
    return {
      categories: rows.map(r => cellText(r[chart.categoryColumn], cat)),
      series: chart.valueColumns.map(i => ({ name: replaceEmdLabel(columns[i]?.label ?? ''), values: rows.map(r => num(r[i])) }))
    };
  }
  const seriesCol = columns[chart.seriesColumn];
  const valueIndex = chart.valueColumns[0] ?? columns.length - 1;
  const categories: string[] = [];
  const names: string[] = [];
  for (const r of rows) {
    const c = cellText(r[chart.categoryColumn], cat);
    const s = cellText(r[chart.seriesColumn], seriesCol);
    if (!categories.includes(c)) categories.push(c);
    if (!names.includes(s)) names.push(s);
  }
  const series = names.map(name => ({ name, values: categories.map(() => 0) }));
  for (const r of rows) {
    const ci = categories.indexOf(cellText(r[chart.categoryColumn], cat));
    const si = names.indexOf(cellText(r[chart.seriesColumn], seriesCol));
    series[si].values[ci] += num(r[valueIndex]);
  }
  return { categories, series };
}

// ------------------------------------------------------------------ definitions

export function emptyDefinition(): ReportDefinition {
  return { heading: { en: '' }, filters: [], columns: [], groupBy: [], measures: [], sort: [], levels: [], compare: null, chart: null };
}

/** Drill-down levels 0, 1, 2 (created when missing). */
export function drillLevels(def: ReportDefinition): ReportLevel[] {
  return [0, 1, 2].map(n => def.levels.find(l => l.level === n) ?? { level: n, groupBy: [], measures: n === 1 ? null : [], columns: [], sort: [] });
}

/** The definition with only what the type uses (the designer keeps the other parts while the user switches types). */
export function definitionFor(type: ReportType, meta: ReportTypeMeta | undefined, def: ReportDefinition): ReportDefinition {
  const has = (s: string) => meta?.sections.includes(s) ?? false;
  const measures = (list: ReportMeasure[] | null | undefined) =>
    (list ?? []).map(m => ({ ...m, field: m.fn === 'Count' && !m.field ? null : m.field, label: m.label?.en?.trim() ? m.label : null }));
  const out: ReportDefinition = {
    heading: { en: def.heading.en.trim() || 'Report', hi: def.heading.hi?.trim() || null },
    filters: def.filters.filter(f => f.field).map(f => ({ ...f, value: opNeedsValue(f.op) && hasValue(f.value) ? f.value : null })),
    columns: has('columns') ? [...def.columns] : [],
    groupBy: has('groupBy') ? [...def.groupBy] : [],
    measures: has('measures') ? measures(def.measures) : [],
    sort: has('sort') ? def.sort.filter(s => s.key) : [],
    levels: [],
    compare: has('compare') && def.compare?.dateField ? def.compare : null,
    chart: has('chart') && def.chart?.category ? def.chart : null
  };
  if (type === 'DrillDown') {
    out.levels = drillLevels(def).map(l => ({
      level: l.level,
      groupBy: l.level < 2 ? [...l.groupBy] : [],
      measures: l.level === 0 ? measures(l.measures) : l.level === 1 && l.measures?.length ? measures(l.measures) : null,
      columns: l.level === 2 ? [...l.columns] : [],
      sort: l.sort.filter(s => s.key),
      heading: l.heading?.en?.trim() ? l.heading : null
    }));
  }
  return out;
}

/** A new filter on a field: its first operator, fixed. */
export function newFilter(field: ReportField | undefined): ReportFilter {
  return { field: field?.key ?? '', op: field?.operators[0] ?? 'eq', value: null, mode: 'Fixed', required: false };
}

/** "Sum of Amount" style default label of a measure. */
export function measureLabel(m: ReportMeasure, fields: readonly ReportField[]): string {
  if (m.label?.en) return replaceEmdLabel(m.label.en);
  const f = fields.find(x => x.key === m.field);
  return m.fn === 'Count' && !f ? 'Count' : `${m.fn} of ${replaceEmdLabel(f?.label ?? m.field ?? '')}`;
}

/** Query parameters without the ones not given (undefined / null / ''). */
export function queryParams(values: Record<string, string | number | boolean | null | undefined>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(values)) if (v !== undefined && v !== null && v !== '') out[k] = v;
  return out;
}

/** A file name for a download when the server's name is not readable from the response. */
export function exportFileName(heading: string, format: string): string {
  const safe = (heading || 'report').replace(/[^A-Za-z0-9 _-]+/g, '').trim().replace(/\s+/g, '_').slice(0, 80) || 'report';
  return `${safe}.${format}`;
}
