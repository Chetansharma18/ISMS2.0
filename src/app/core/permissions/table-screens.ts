import type { TableScreen } from './permitted-tables.model';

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
  EoiSanctionOrders: { route: '/admin/sanction-orders', icon: 'document' },
  EoiSanctionApprove: { route: '/admin/sanction-orders', icon: 'document' },
  /** MoU Management: the agencies' signed MoUs (Mou) and the MoU text (MouTemplates). */
  Mou: { route: '/admin/mou', icon: 'document' },
  MouTemplates: { route: '/admin/mou', icon: 'document' },
  /** In-Principal Approvals: prepare (Ipa), sign (IpaSign), publish (IpaPublish), text (IpaTemplates). */
  Ipa: { route: '/admin/ipa', icon: 'shield-check' },
  IpaSign: { route: '/admin/ipa', icon: 'shield-check' },
  IpaPublish: { route: '/admin/ipa', icon: 'shield-check' },
  IpaTemplates: { route: '/admin/ipa', icon: 'shield-check' },
  /** SDC Approvals: the SDCs of each EOI (Sdc), assigning the inspection (SdcInspectionAssign), deciding (SdcDecide). */
  Sdc: { route: '/sdc', icon: 'building' },
  SdcInspectionAssign: { route: '/sdc', icon: 'building' },
  SdcDecide: { route: '/sdc', icon: 'building' },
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
  Reports: { route: '/reports', icon: 'list' },
  ReportDesigner: { route: '/reports', icon: 'list', alsoGoverns: ['/reports/new'] },
  ReportManage: { route: '/reports', icon: 'list' },
  ReportRuns: { route: '/reports/runs', icon: 'clock' },
  ReportSourceManage: { route: '/reports/data-sources', icon: 'settings' },
  /**
   * Committee review of submitted EOI applications: the EOI list first (EOI Responses), then each EOI's
   * Applicant Submissions and the Scrutiny Desk of one application.
   */
<<<<<<< HEAD
  EoiResponses: {
    route: '/admin/eoi-view',
    icon: 'clipboard',
    // The committee also handles the appeals of its EOIs (/admin/appeals?eoiId=).
    alsoGoverns: ['/admin/responses', '/admin/review', '/admin/result-orders', '/admin/appeals']
  },
  /** Appeal Authority: every appeal against published EOI results (accept / reject). */
  EoiAppeals: { route: '/admin/appeals', icon: 'clipboard' },
  /** Result Orders register: every EOI's Empanelment / Rejection Orders (view; the signing authority e-signs). */
  EoiResultOrders: { route: '/admin/result-orders', icon: 'document' },
  /** Organization Registration Form of the organisation. */
=======
  EoiResponses: { route: '/admin/eoi-view', icon: 'clipboard', alsoGoverns: ['/admin/responses', '/admin/review', '/admin/result-orders'] },
  /** Appeal Authority: applicants' appeals against published results; each one opens on /admin/eoi-appeals/:id. */
  EoiAppeals: { route: '/admin/eoi-appeals', icon: 'clipboard' },
  /** One Time Registration of the organisation. */
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  OtrRegistrations: { route: '/registration', icon: 'clipboard' },
  OtrMeOrganisation: { route: '/registration', icon: 'clipboard' },
  OtrMeRegistrationStatus: { route: '/registration', icon: 'clipboard' },
  // OtrForm (OTR form builder, /api/otr/form) has no entry: it opens the module page, which edits the steps and fields.
  /** Form Manager (/api/form-manager): dynamic forms and their versions, on the Dynamic Form Builder screen. */
  FormManager: { route: '/admin/dynamic-form-builder', icon: 'list' },

  /** Holiday list (/api/holidays): dated holidays for working-day counts, with backend filters and a date field. */
  Holidays: { route: '/admin/holidays', icon: 'calendar' },
  // Category: finance. One Finance Master screen, a tab per table.
  FinanceSchemes: { route: '/admin/finance', icon: 'clipboard', query: { tab: 'schemes' } },
  FinanceCourses: { route: '/admin/finance', icon: 'clipboard', query: { tab: 'courses' } },
  FinanceApprove: { route: '/admin/finance', icon: 'check-circle', query: { tab: 'approvals' } },
  // Category: transactions
  PaymentTransactions: { route: '/payment-history', icon: 'clipboard', dataKey: 'PAYMENTS' }
};
