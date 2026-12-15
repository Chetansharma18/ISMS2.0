/*
 * Dynamic Report (backend Features/Reports, ReportDtos.cs and Engine/ReportDefinitionModel.cs). Enums arrive as text.
 * A report is a saved definition on one data source; GET /reports/{id}/run answers columns + rows (each row an array in
 * column order) for one page of one level. What the caller may do is in `actions` (booleans), never decided here.
 */

export type ReportType = 'Transactional' | 'Summary' | 'DrillDown' | 'Graphical';
export type ReportFieldType = 'Text' | 'Number' | 'Money' | 'Date' | 'DateTime' | 'Bool' | 'Enum';
export type ReportStatus = 'Draft' | 'Saved' | 'Archived';
export type ReportFilterMode = 'Fixed' | 'Prompt';
export type ReportAggregate = 'Count' | 'CountDistinct' | 'Sum' | 'Avg' | 'Min' | 'Max';
export type ReportScopeProvider =
  | 'None'
  | 'All'
  | 'OwnRecords'
  | 'OwnDistricts'
  | 'OwnBlocks'
  | 'OwnSchemes'
  | 'OwnDepartment'
  | 'EoiCommittee'
  | 'FieldOfficer';

export type ReportActions = Record<string, boolean | undefined>;

// ------------------------------------------------------------------ meta

export interface ReportTypeMeta {
  type: ReportType;
  /** Which parts of the designer apply: columns, groupBy, measures, filters, sort, compare, chart, levels. */
  sections: string[];
  maxGroupBy: number;
  levels?: number[];
}

export interface ReportLimits {
  pageSize: number;
  maxPageSize: number;
  directExportRows: number;
  maxRowsCsv: number;
  maxRowsXlsx: number;
  maxRowsPdf: number;
  maxRowsDocx: number;
}

export interface ReportMeta {
  types: ReportTypeMeta[];
  /** Field type -> operators it accepts. */
  operators: Record<string, string[]>;
  aggregates: ReportAggregate[];
  relativePeriods: string[];
  chartTypes: string[];
  formats: string[];
  languages: string[];
  limits: ReportLimits;
  /** design, manage, runLog, dataSources */
  actions: ReportActions;
}

// ------------------------------------------------------------------ reports

export interface ReportListItem {
  id: number;
  name: string;
  nameHi?: string | null;
  type: ReportType;
  source: string;
  module: string;
  category?: string | null;
  isTemplate: boolean;
  templateStage?: string | null;
  shared: boolean;
  mine: boolean;
  status: ReportStatus;
  pinnedInMenu: boolean;
  updatedAt: string;
  actions: ReportActions;
}

export interface Paged<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface LocalText {
  en: string;
  hi?: string | null;
}

export interface ReportFilter {
  field: string;
  op: string;
  value?: unknown;
  mode: ReportFilterMode;
  required: boolean;
}

export interface ReportMeasure {
  fn: string;
  field?: string | null;
  where?: ReportFilter | null;
  label?: LocalText | null;
}

export interface ReportSort {
  key: string;
  dir: 'asc' | 'desc';
}

export interface ReportLevel {
  level: number;
  groupBy: string[];
  measures?: ReportMeasure[] | null;
  columns: string[];
  sort: ReportSort[];
  heading?: LocalText | null;
}

export interface ReportCompare {
  dateField: string;
  with: 'previousPeriod' | 'lastYear';
}

export interface ReportChartDef {
  type: string;
  category: string;
  series?: string | null;
  measures: number[];
  dataLabels: boolean;
}

/** The stored definition (ReportDefinitionModel). Which members apply depends on the type. */
export interface ReportDefinition {
  heading: LocalText;
  filters: ReportFilter[];
  columns: string[];
  groupBy: string[];
  measures: ReportMeasure[];
  sort: ReportSort[];
  levels: ReportLevel[];
  compare?: ReportCompare | null;
  chart?: ReportChartDef | null;
}

export interface ReportPrompt {
  field: string;
  label: string;
  type: ReportFieldType;
  op: string;
  value?: unknown;
  required: boolean;
}

export interface ReportShare {
  roleId: number;
  roleName: string;
}

export interface ReportView {
  id: number;
  name: string;
  headingEn?: string | null;
  headingHi?: string | null;
  hiddenColumns: string[];
  filterValues: Record<string, unknown> | null;
  isDefault: boolean;
}

export interface ReportDetail {
  id: number;
  name: string;
  nameHi?: string | null;
  type: ReportType;
  sourceCode: string;
  sourceName: string;
  category?: string | null;
  isTemplate: boolean;
  templateStage?: string | null;
  pinnedInMenu: boolean;
  status: ReportStatus;
  version: number;
  ownerSsoId: string;
  concurrencyStamp: string;
  /** Only for those who may change it; a shared member gets the prompts only. */
  definition?: ReportDefinition | null;
  prompts: ReportPrompt[];
  shares: ReportShare[];
  myViews: ReportView[];
  actions: ReportActions;
}

// ------------------------------------------------------------------ run results

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportFieldType;
  align: 'left' | 'right';
  isMeasure: boolean;
  hidden: boolean;
  valueLabels?: Record<string, string> | null;
}

export interface ReportCrumb {
  level: number;
  label: string;
  /** The JSON keys that open this level (k0 for level 1, k1 for level 2). */
  keys?: string | null;
}

export interface ReportDrill {
  nextLevel: number;
  keyColumns: number[];
  keyParam: 'k0' | 'k1';
}

export interface ReportChartResult {
  type: string;
  categoryColumn: number;
  seriesColumn?: number | null;
  valueColumns: number[];
  dataLabels: boolean;
}

export interface ReportSubtotal {
  keys: unknown[];
  values: unknown[];
}

export interface ReportResult {
  reportId?: number | null;
  type: ReportType;
  level: number;
  heading: string;
  filterLine: string;
  breadcrumb: ReportCrumb[];
  columns: ReportColumn[];
  rows: unknown[][];
  totals?: unknown[] | null;
  page: number;
  pageSize: number;
  totalCount: number;
  drill?: ReportDrill | null;
  chart?: ReportChartResult | null;
  subtotals?: ReportSubtotal[] | null;
  prompts: ReportPrompt[];
  notes: string[];
  actions: ReportActions;
}

// ------------------------------------------------------------------ sources

export interface ReportSourceSummary {
  code: string;
  name: string;
  nameHi?: string | null;
  module: string;
  kind: 'Entity' | 'DynamicForm';
}

export interface ReportField {
  key: string;
  label: string;
  labelHi?: string | null;
  table: string;
  type: ReportFieldType;
  canFilter: boolean;
  canGroup: boolean;
  canSort: boolean;
  aggregates: ReportAggregate[];
  operators: string[];
  isSensitive: boolean;
  valueLabels?: Record<string, string> | null;
}

export interface ReportSourceFields {
  code: string;
  name: string;
  module: string;
  fields: ReportField[];
}

export interface ReportOption {
  value: unknown;
  label: string;
}

export interface ReportRunLog {
  id: number;
  reportId?: number | null;
  reportName?: string | null;
  userSsoId: string;
  kind: 'View' | 'Drill' | 'Export' | 'Preview';
  level?: number | null;
  format?: string | null;
  rowCount: number;
  fileSizeBytes: number;
  durationMs: number;
  outcome: 'Success' | 'TooLarge' | 'Denied' | 'Error';
  errorCode?: string | null;
  createdAt: string;
}

// ------------------------------------------------------------------ Data Source Master

export interface ReportAdminField {
  id: number;
  key: string;
  path: string;
  labelEn: string;
  labelHi?: string | null;
  table: string;
  type: ReportFieldType;
  canFilter: boolean;
  canGroup: boolean;
  canSort: boolean;
  /** Flags as text, e.g. "Count, Sum, Avg". */
  aggregates: string;
  isSensitive: boolean;
  mayBePersonal: boolean;
  isVisible: boolean;
  order: number;
  missing: boolean;
  valueLabelsJson?: string | null;
}

export interface ReportAdminScope {
  roleId: number;
  roleName: string;
  provider: ReportScopeProvider;
}

export interface ReportAdminSource {
  id: number;
  code: string;
  nameEn: string;
  nameHi?: string | null;
  module: string;
  kind: 'Entity' | 'DynamicForm';
  rootEntity?: string | null;
  dynamicFormId?: number | null;
  joins: string[];
  scopeBindings: Record<string, string>;
  scopes: ReportAdminScope[];
  permissionName: string;
  isActive: boolean;
  concurrencyStamp: string;
  fields: ReportAdminField[];
}

export interface ReportEntity {
  name: string;
  navigations: string[];
}

// ------------------------------------------------------------------ labels

export const REPORT_TYPE_LABEL: Readonly<Record<ReportType, string>> = {
  Transactional: 'Transactional',
  Summary: 'Summary',
  DrillDown: 'Drill-down',
  Graphical: 'Graphical'
};

export const OPERATOR_LABEL: Readonly<Record<string, string>> = {
  eq: 'is',
  neq: 'is not',
  contains: 'contains',
  startsWith: 'starts with',
  in: 'is one of',
  notIn: 'is not one of',
  empty: 'is empty',
  notEmpty: 'is not empty',
  gt: 'greater / after',
  gte: 'from',
  lt: 'less / before',
  lte: 'up to',
  between: 'between',
  yes: 'is Yes',
  no: 'is No'
};

export const PERIOD_LABEL: Readonly<Record<string, string>> = {
  today: 'Today',
  yesterday: 'Yesterday',
  thisWeek: 'This week',
  lastWeek: 'Last week',
  thisMonth: 'This month',
  lastMonth: 'Last month',
  thisFinancialYear: 'This financial year',
  lastFinancialYear: 'Last financial year',
  lastNDays: 'Last N days'
};

export const AGGREGATE_LABEL: Readonly<Record<string, string>> = {
  Count: 'Count',
  CountDistinct: 'Count (distinct)',
  Sum: 'Sum',
  Avg: 'Average',
  Min: 'Minimum',
  Max: 'Maximum'
};

export const CHART_LABEL: Readonly<Record<string, string>> = {
  column: 'Column',
  bar: 'Bar',
  stackedColumn: 'Stacked column',
  line: 'Line',
  pie: 'Pie',
  doughnut: 'Doughnut'
};

export const FORMAT_LABEL: Readonly<Record<string, string>> = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', csv: 'CSV' };

export const SCOPE_LABEL: Readonly<Record<ReportScopeProvider, string>> = {
  None: 'No rows',
  All: 'All rows',
  OwnRecords: 'Own records',
  OwnDistricts: 'Own districts',
  OwnBlocks: 'Own blocks',
  OwnSchemes: 'Own schemes',
  OwnDepartment: 'Own department',
  EoiCommittee: 'EOIs on whose committee the user sits',
  FieldOfficer: 'Assigned as field officer'
};
