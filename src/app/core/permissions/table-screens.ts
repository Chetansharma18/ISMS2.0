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
  Roles: { route: '/admin/master/user-role', icon: 'shield-check', dataKey: 'USER_ROLES' },
  RolePermissions: { route: '/admin/master/permission', icon: 'shield-check', dataKey: 'PERMISSIONS' },

  // Category: own work (EOI and One Time Registration)
  /** EOI configuration: create and edit EOIs, attachments and committees. */
  EoiNotices: { route: '/admin/eoi-configuration', icon: 'clipboard' },
  /** Apply for EOI: the applicant's own EOI applications. */
  EoiApplications: {
    route: '/tenders',
    icon: 'clipboard',
    alsoGoverns: ['/scheme-form', '/tender-status', '/tp/sanction-orders', '/tp/mou', '/ipa'],
    /** The applicant follows each application (clarifications, result, result order, appeal) on EOI Status. */
    extraLinks: [
      { key: 'eoi-status', label: 'EOI Status', route: '/tender-status', icon: 'clock' },
      { key: 'my-sanction-orders', label: 'Sanction Order', route: '/tp/sanction-orders', icon: 'inbox' },
      { key: 'my-mou', label: 'MoU', route: '/tp/mou', icon: 'file' },
      { key: 'my-ipa', label: 'In-Principal Approval (IPA)', route: '/ipa', icon: 'document' }
    ]
  },
  /**
   * Committee review of submitted EOI applications: the EOI list first (EOI Responses), then each EOI's
   * Applicant Submissions and the Scrutiny Desk of one application.
   */
  EoiResponses: { route: '/admin/eoi-view', icon: 'clipboard', alsoGoverns: ['/admin/responses', '/admin/review', '/admin/result-orders'] },
<<<<<<< Updated upstream
  /** Sanction orders: prepare (EoiSanctionOrders) and sign / publish (EoiSanctionApprove) share one screen and one link. */
  EoiSanctionOrders: { route: '/admin/sanction-orders', icon: 'document' },
  EoiSanctionApprove: { route: '/admin/sanction-orders', icon: 'document' },
  /** The sanction order text template (backend): one active version per scheme plus a default. */
  SanctionOrderTemplates: { route: '/admin/sanction-order-templates', icon: 'edit' },
  /**
   * After the sanction order: the agencies' MoUs (accept / reject) and their In-Principal Approvals (draft, sign, publish
   * share one screen). The texts are edited per EOI from those screens (MouTemplates, IpaTemplates).
   */
  Mou: { route: '/admin/mou', icon: 'document' },
  MouTemplates: { route: '/admin/mou', icon: 'edit', alsoGoverns: ['/admin/mou-template'] },
  Ipa: { route: '/admin/ipa', icon: 'shield-check' },
  IpaSign: { route: '/admin/ipa', icon: 'shield-check' },
  IpaPublish: { route: '/admin/ipa', icon: 'shield-check' },
  IpaTemplates: { route: '/admin/ipa', icon: 'edit', alsoGoverns: ['/admin/ipa-template'] },
=======
  /** Appeal Authority: applicants' appeals against published results; each one opens on /admin/eoi-appeals/:id. */
  EoiAppeals: { route: '/admin/eoi-appeals', icon: 'clipboard' },
  /** Results publisher: where each EOI's results stand; publishes the e-signed orders with an OTP. */
  EoiResultsPublish: { route: '/admin/eoi-results', icon: 'check-circle' },
>>>>>>> Stashed changes
  /** One Time Registration of the organisation. */
  OtrRegistrations: { route: '/registration', icon: 'clipboard' },
  OtrMeOrganisation: { route: '/registration', icon: 'clipboard' },
  OtrMeRegistrationStatus: { route: '/registration', icon: 'clipboard' },
  /** OTR form builder: steps, sections and fields of the registration form. */
  OtrForm: { route: '/admin/dynamic-form-builder', icon: 'list' },
  /** Form Manager (/api/form-manager): dynamic forms and their versions, on the Dynamic Form Builder screen. */
  FormManager: { route: '/admin/dynamic-form-builder', icon: 'list' },

  // Category: transactions
  PaymentTransactions: { route: '/payment-history', icon: 'clipboard', dataKey: 'PAYMENTS' },
  /** News & announcements of the public landing page: PDF or link attachments; EOI result orders are posted automatically. */
  News: { route: '/admin/news', icon: 'bell' },

  // Category: master data
  /** Finance Master (backend Features/Finance): one screen with a tab per finance type; any finance permission opens it. */
  FinanceSchemes: { route: '/admin/master/finance', icon: 'list' },
  FinanceCourses: { route: '/admin/master/finance', icon: 'list' },
  FinanceApprove: { route: '/admin/master/finance', icon: 'list' }
};
