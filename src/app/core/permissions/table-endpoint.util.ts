import type { PermittedTable } from './permitted-tables.model';
import { tableApiPath } from './permitted-tables.util';

/**
 * Which backend table each base path of `api.config.ts` belongs to (backend `AvailableTables`). The paths here are
 * only the fallback: when GET /auth/permissions gives the table an `apiEndpoint`, calls go there instead (see
 * `rebaseOnPermittedEndpoint`). Sign-in calls (`/auth/...`) and the alias `MasterData` are deliberately not listed.
 */
export const TABLE_BASE_PATHS: Readonly<Record<string, string>> = {
  Users: '/users',
  Roles: '/roles',
  departmentUserManagement: '/department-users',
  FormManager: '/form-manager',
  dynamicForms: '/dynamic-forms',
  dynamicFormVersions: '/dynamic-form-versions',
  dynamicFormSubmissions: '/dynamic-form-submissions',
  RoleTwoStepVerifications: '/roles/two-step-policies',
  UserTwoStepSecurityPins: '/user-security-pins',
  AuditLogs: '/audit-logs',
  PaymentTransactions: '/payments/transactions',
  PaymentRefunds: '/payments/refunds',
  News: '/news',
  Notices: '/notifications',
  System: '/system',
  TableList: '/tablelist',
  TableCategoryList: '/tablelist/categories',
  OtrOrganisationDetails: '/otr/organisation-details',
  OtrAuthorizedPersons: '/otr/authorized-persons',
  OtrBankDetails: '/otr/bank-details',
  OtrUpdateLogs: '/otr/update-logs',
  OtrForm: '/otr/form',
  OtrMeOrganisation: '/otr/me/organisation',
  OtrMeAuthorizedPerson: '/otr/me/authorized-person',
  OtrMeBankDetails: '/otr/me/bank-details',
  OtrMeRecordLimitation: '/otr/me/limitations',
  OtrMeRegistrationStatus: '/otr/me/reg-status',
  OtrMeSubmit: '/otr/me/submit',
  OtrMeUpdateLogs: '/otr/me/update-logs',
  EoiNotices: '/eoi/configurations',
  EoiApplications: '/eoi/apply',
  EoiResponses: '/eoi/responses',
  EoiResultsPublish: '/eoi/responses/notices/publish',
  EoiAppeals: '/eoi/appeals',
  EoiSanctionOrders: '/sanction-orders',
  EoiSanctionApprove: '/sanction-orders/approve',
  SanctionOrderTemplates: '/sanction-order-templates',
  Mou: '/mou',
  MouTemplates: '/mou/template',
  Ipa: '/ipa',
  IpaSign: '/ipa/sign',
  IpaPublish: '/ipa/publish',
  IpaTemplates: '/ipa/template',
  IpaPartialBatch: '/ipa/partial-batch',
  FinanceSchemes: '/finance/schemes',
  FinanceCourses: '/finance/courses',
  FinanceApprove: '/finance/approve',
  Holidays: '/holidays',
  MasterEoiCategories: '/master/eoi-categories',
  MasterSchemes: '/master/schemes',
  MasterSchemeCategories: '/master/scheme-categories',
  MasterSectors: '/master/sectors',
  MasterCourses: '/master/courses',
  MasterDistricts: '/master/districts',
  MasterBlocks: '/master/blocks',
  MasterDesignations: '/master/designations',
  MasterDocs: '/master/doc-masters',
  MasterRemarks: '/master/remarks',
  MasterGradings: '/master/gradings',
  MasterAnnexures: '/master/annexures'
};

/** Longest base first, so `/eoi/responses/notices/publish` wins over `/eoi/responses`. */
const BY_LENGTH = Object.entries(TABLE_BASE_PATHS).sort(([, a], [, b]) => b.length - a.length);

/** The rest of `path` after `base` ('' or starting with `/` or `?`), or null when `path` is not under `base`. */
function restAfter(path: string, base: string): string | null {
  const lower = path.toLowerCase();
  const b = base.toLowerCase();
  if (lower === b) return '';
  if (lower.startsWith(`${b}/`) || lower.startsWith(`${b}?`)) return path.slice(base.length);
  return null;
}

/**
 * The path to call: when `path` is under a table's configured base and the permissions response gives that table an
 * `apiEndpoint`, the base is replaced by it (`/master/sectors/5/status` -> `<apiEndpoint>/5/status`). Otherwise
 * `path` unchanged. Only API paths of our own backend are used (`tableApiPath`).
 */
export function rebaseOnPermittedEndpoint(path: string, tables: readonly PermittedTable[]): string {
  if (!path.startsWith('/') || path.toLowerCase().startsWith('/auth/') || tables.length === 0) return path;
  for (const [tableName, base] of BY_LENGTH) {
    const rest = restAfter(path, base);
    if (rest === null) continue;
    const wanted = tableName.toLowerCase();
    const table = tables.find(t => t.tableName.toLowerCase() === wanted);
    const permitted = tableApiPath(table?.apiEndpoint);
    return permitted ? `${permitted}${rest}` : path;
  }
  return path;
}
