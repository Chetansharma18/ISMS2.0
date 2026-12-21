/**
 * Which backend table each base path of `api.config.ts` belongs to (backend `AvailableTables`). Used to find a
 * table in GET /auth/permissions by its `apiEndpoint` when the backend has renamed it, and as the fallback path of
 * each call. Sign-in calls (`/auth/...`) and the alias `MasterData` are deliberately not listed. No imports here, so
 * every permissions helper can use it.
 */
export const TABLE_BASE_PATHS: Readonly<Record<string, string>> = {
  Users: '/users',
  Roles: '/roles',
  RolePermissions: '/roles/permissions',
  // A role's users (`/roles/{id}/users`, see NESTED_TABLE_PATHS); listed so a renamed UserRoles table
  // ("User Assigned Roles") is still matched to its own screen by apiEndpoint `/api/roles/users`.
  UserRoles: '/roles/users',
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
  EoiResultOrders: '/eoi/result-orders',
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
  MessageTemplates: '/messaging/templates',
  MessageLog: '/messaging/log',
  Reports: '/reports',
  ReportDesigner: '/reports/designer',
  ReportManage: '/reports/manage',
  ReportRuns: '/reports/runs',
  ReportSourceManage: '/reports/admin',
  ReportSensitiveData: '/reports/sensitive-data',
  Sdc: '/sdc',
  SdcInspectionAssign: '/sdc/assign-inspection',
  SdcInspect: '/sdc/inspections',
  SdcDecide: '/sdc/decide',
  FinanceSchemes: '/finance/schemes',
  FinanceCourses: '/finance/courses',
  Holidays: '/holidays',
  MasterEoiCategories: '/master/eoi-categories',
  MasterSchemes: '/master/schemes',
  MasterSchemeCategories: '/master/scheme-categories',
  MasterSectors: '/master/sectors',
  MasterCourses: '/master/courses',
  MasterStates: '/master/states',
  MasterDistricts: '/master/districts',
  MasterBlocks: '/master/blocks',
  MasterDesignations: '/master/designations',
  MasterDocs: '/master/doc-masters',
  MasterRemarks: '/master/remarks',
  MasterGradings: '/master/gradings',
  MasterAnnexures: '/master/annexures',
  Blacklists: '/master/blacklists',
  BlacklistRevoke: '/master/blacklists/revoke'
};

/** The configured base path of a table name (case-insensitive), or null. */
export function basePathOf(tableName: string): string | null {
  const wanted = tableName.trim().toLowerCase();
  const key = Object.keys(TABLE_BASE_PATHS).find(k => k.toLowerCase() === wanted);
  return key ? TABLE_BASE_PATHS[key] : null;
}
