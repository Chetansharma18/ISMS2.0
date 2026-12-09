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

  // Category: master data
  MasterEoiCategories: { route: '/admin/master/eoi-category', icon: 'list', dataKey: 'EOI_CATEGORIES' },
  MasterSchemes: { route: '/admin/master/scheme', icon: 'list', dataKey: 'SCHEME_MASTERS' },
  MasterSchemeCategories: { route: '/admin/master/scheme-category', icon: 'list', dataKey: 'SCHEME_CATEGORIES' },
  MasterSectors: { route: '/admin/master/sector', icon: 'list', dataKey: 'SECTORS' },
  MasterCourses: { route: '/admin/master/course', icon: 'list', dataKey: 'COURSES' },
  // Districts and blocks share one screen (District / Block tabs); either permission opens it. DISTRICTS is the block list.
  MasterDistricts: { route: '/admin/master/district-block', icon: 'list', dataKey: 'DISTRICT_MASTERS' },
  MasterBlocks: { route: '/admin/master/district-block', icon: 'list', dataKey: 'DISTRICTS' },
  MasterDesignations: { route: '/admin/master/designation', icon: 'list', dataKey: 'DESIGNATIONS' },
  MasterDocs: { route: '/admin/master/doc', icon: 'list', dataKey: 'DOC_MASTERS' },
  MasterAnnexures: { route: '/admin/master/annexure', icon: 'list', dataKey: 'ANNEXURE_MASTERS' },
  MasterRemarks: { route: '/admin/master/remark', icon: 'list', dataKey: 'REMARK_MASTERS' },
  MasterGradings: { route: '/admin/master/grading', icon: 'list', dataKey: 'GRADING_MASTERS' }
};
