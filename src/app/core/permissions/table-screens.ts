import type { TableScreen } from './permitted-tables.model';

// Labels of the screens several tables share (used when the backend sends no menuCallingName). They differ from the
// applicant's own links of EoiApplications ("Sanction Orders", "MoU", "In-Principal Approval (IPA)").
const SANCTION_ORDERS = 'Sanction Order Management';
const MOU = 'MoU Management';
const IPA = 'IPA Management';
const SDC = 'SDC Approvals';
const REPORTS = 'Reports';
const REGISTRATION = 'Organization Registration Form';

/**
 * Backend table name (TableList.TableName) -> the frontend screen that shows it.
 *
 * Everything else about navigation is dynamic: whether a link is shown (the user has a permission on the table),
 * its label (the table name), its group and the group order (the table's category), and which buttons work
 * (the allowed methods). A permitted table that has no entry here has no screen yet, so it gets no link.
 * Add an entry when a screen for a new backend table is built.
 */
export const TABLE_SCREENS: Readonly<Record<string, TableScreen>> = {
  // Category: user and role administration
  Users: { route: '/admin/users', icon: 'users', dataKey: 'USERS' },
  UserRoles: { route: '/admin/user-roles', icon: 'users-group' },
  departmentUserManagement: { route: '/admin/department-users', icon: 'users' },
  RolePermissions: { route: '/admin/master/permission', icon: 'shield-check', dataKey: 'PERMISSIONS' },

  // Category: own work (EOI and Organization Registration Form)
  /** EOI configuration: create and edit EOIs, attachments and committees. */
  EoiNotices: { route: '/admin/eoi-configuration', icon: 'clipboard' },
  /** Apply for EOI: the applicant's own EOI applications. */
  EoiApplications: {
    route: '/tenders',
    icon: 'clipboard',
    // After the results: the agency's released sanction orders, its MoUs and its IPAs (all need EoiApplications GET).
    alsoGoverns: ['/scheme-form', '/tender-status', '/tp/sanction-orders', '/tp/mou', '/ipa', '/sdcs'],
    /** The applicant follows each application (clarifications, result, result order, appeal) on EOI Status. */
    extraLinks: [
      { key: 'eoi-status', label: 'EOI Status', route: '/tender-status', icon: 'clock' },
      { key: 'my-sanction-orders', label: 'Sanction Orders', route: '/tp/sanction-orders', icon: 'inbox' },
      { key: 'my-mou', label: 'MoU', route: '/tp/mou', icon: 'document' },
      { key: 'my-ipa', label: 'In-Principal Approval (IPA)', route: '/ipa', icon: 'document' },
      // The company's SDCs for the district + sector slots of its published IPAs (/api/my/sdc).
      { key: 'my-sdc', label: 'SDC Registration', route: '/sdcs', icon: 'building' }
    ]
  },
  /** Sanction orders: prepare (EoiSanctionOrders) and e-sign / release (EoiSanctionApprove), one screen. */
  EoiSanctionOrders: { route: '/admin/sanction-orders', label: SANCTION_ORDERS, icon: 'document' },
  EoiSanctionApprove: { route: '/admin/sanction-orders', label: SANCTION_ORDERS, icon: 'document' },
  /** MoU Management: the agencies' signed MoUs (Mou) and the MoU text (MouTemplates). */
  Mou: { route: '/admin/mou', label: MOU, icon: 'document' },
  MouTemplates: { route: '/admin/mou', label: MOU, icon: 'document' },
  /** In-Principal Approvals: prepare (Ipa), sign (IpaSign), publish (IpaPublish), text (IpaTemplates). */
  Ipa: { route: '/admin/ipa', label: IPA, icon: 'shield-check' },
  IpaSign: { route: '/admin/ipa', label: IPA, icon: 'shield-check' },
  IpaPublish: { route: '/admin/ipa', label: IPA, icon: 'shield-check' },
  IpaTemplates: { route: '/admin/ipa', label: IPA, icon: 'shield-check' },
  /** SDC Approvals: the SDCs of each EOI (Sdc), assigning the inspection (SdcInspectionAssign), deciding (SdcDecide). */
  Sdc: { route: '/sdc', label: SDC, icon: 'building' },
  SdcInspectionAssign: { route: '/sdc', label: SDC, icon: 'building' },
  SdcDecide: { route: '/sdc', label: SDC, icon: 'building' },
  /** SDC Inspections: the field officer's assigned inspections (SdcInspect). */
  SdcInspect: { route: '/sdc-inspections', icon: 'clipboard-check' },

  /** Messaging System: templates and categories (MessageTemplates), the message log (MessageLog). */
  MessageTemplates: { route: '/admin/messaging', icon: 'mail', alsoGoverns: ['/admin/messaging/templates'] },
  MessageLog: { route: '/admin/message-log', icon: 'mail' },

  /** Grievance desk: every grievance raised on the portal (assign, reply, resolve, close). Raising one's own: /grievance. */
  GrievanceManagement: { route: '/admin/grievance', icon: 'users-group' },

  /** Chatbot: the knowledge base, the questions asked and a test box. The chat window itself is on every page. */
  ChatbotManage: { route: '/admin/chatbot', icon: 'chat-bubble' },

  // Category: Reports (Dynamic Report). One screen; the backend decides what each user may do there.
  Reports: { route: '/reports', label: REPORTS, icon: 'list' },
  ReportDesigner: { route: '/reports', label: REPORTS, icon: 'list', alsoGoverns: ['/reports/new'] },
  ReportManage: { route: '/reports', label: REPORTS, icon: 'list' },
  ReportRuns: { route: '/reports/runs', icon: 'clock' },
  ReportSourceManage: { route: '/reports/data-sources', icon: 'settings' },
  /**
   * Committee review of submitted EOI applications: the EOI list first (EOI Responses), then each EOI's
   * Applicant Submissions and the Scrutiny Desk of one application.
   */
  EoiResponses: {
    route: '/admin/eoi-view',
    icon: 'clipboard',
    // The committee also handles the appeals of its EOIs (/admin/appeals?eoiId=) and their supplementary orders.
    alsoGoverns: ['/admin/responses', '/admin/review', '/admin/result-orders', '/admin/appeals', '/admin/supplementary-orders']
  },
  /** Appeal Authority: every appeal against published EOI results (accept / reject). */
  EoiAppeals: { route: '/admin/appeals', icon: 'clipboard' },
  /** Result Orders register: every EOI's Empanelment / Rejection Orders (view; the signing authority e-signs). */
  EoiResultOrders: { route: '/admin/result-orders', icon: 'document' },
  /** Organization Registration Form of the organisation. */
  OtrRegistrations: { route: '/registration', label: REGISTRATION, icon: 'clipboard' },
  OtrMeOrganisation: { route: '/registration', label: REGISTRATION, icon: 'clipboard' },
  OtrMeRegistrationStatus: { route: '/registration', label: REGISTRATION, icon: 'clipboard' },
  // OtrForm (OTR form builder, /api/otr/form) has no entry: it opens the module page, which edits the steps and fields.
  /** Form Manager (/api/form-manager): dynamic forms and their versions, on the Dynamic Form Builder screen. */
  FormManager: { route: '/admin/dynamic-form-builder', icon: 'list' },

  /** Holiday list (/api/holidays): dated holidays for working-day counts, with backend filters and a date field. */
  Holidays: { route: '/admin/holidays', icon: 'calendar' },
  // Category: finance. One Finance Master screen, a tab per table.
  FinanceSchemes: { route: '/admin/finance', icon: 'clipboard', query: { tab: 'schemes' } },
  FinanceCourses: { route: '/admin/finance', icon: 'clipboard', query: { tab: 'courses' } },
  // Category: transactions
  PaymentTransactions: { route: '/payment-history', icon: 'clipboard', dataKey: 'PAYMENTS' }
};

/**
 * Permission tables that are an option on another table's screen (a button, a step, a field), not a screen of their
 * own: backend table name -> the table whose screen holds the option. They get no sidebar link, so a role holding
 * them does not see a second link (or a generic module page) for a screen it already has. Access is unchanged: the
 * screen still checks the option's methods (e.g. PaymentRefunds POST shows the refund button).
 */
export const SCREEN_OPTION_TABLES: Readonly<Record<string, string>> = {
  // Organization Registration Form: the steps, limits, submit and change history of the applicant's own OTR.
  OtrMeAuthorizedPerson: 'OtrMeOrganisation',
  OtrMeBankDetails: 'OtrMeOrganisation',
  OtrMeRecordLimitation: 'OtrMeOrganisation',
  OtrMeSubmit: 'OtrMeOrganisation',
  OtrMeUpdateLogs: 'OtrMeOrganisation',
  // Dynamic Form Builder (Form Manager): the forms, their versions and submissions.
  dynamicForms: 'FormManager',
  dynamicFormVersions: 'FormManager',
  dynamicFormSubmissions: 'FormManager',
  // Committee review: publishing the signed result orders.
  EoiResultsPublish: 'EoiResponses',
  // Sanction orders: the order text and a target other than the grade's.
  SanctionOrderTemplates: 'EoiSanctionOrders',
  SanctionTargetEdit: 'EoiSanctionOrders',
  // IPA draft: removing or shrinking the short last batch.
  IpaPartialBatch: 'Ipa',
  // Finance Master: approving drafts (never by their preparer).
  FinanceApprove: 'FinanceCourses',
  // Payment history: the refund button.
  PaymentRefunds: 'PaymentTransactions',
  // Dynamic Report: sensitive fields unmasked. Each data source ("Report{Code}Source") is matched in isScreenOptionTable.
  ReportSensitiveData: 'Reports',
  // Retired by the backend (now PUT on Blacklists); listed for a database that still has the old row.
  BlacklistRevoke: 'Blacklists'
};

/** A report data source permission ("ReportPaymentsSource"); "ReportSourceManage" is a screen and does not match. */
const REPORT_SOURCE_TABLE = /^Report[A-Za-z0-9]+Source$/;

/** True when the backend table is an option on another screen and gets no sidebar link (see SCREEN_OPTION_TABLES). */
export function isScreenOptionTable(tableName: string): boolean {
  const wanted = tableName.trim().toLowerCase();
  return REPORT_SOURCE_TABLE.test(tableName.trim()) || Object.keys(SCREEN_OPTION_TABLES).some(t => t.toLowerCase() === wanted);
}
