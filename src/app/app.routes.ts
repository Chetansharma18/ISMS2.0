import { Routes } from '@angular/router';
import { EXTERNAL_LEGAL_URL } from './core/layout/sidebar/sidebar-nav.config';

export const routes: Routes = [
  { path: 'zz-table-debug', loadComponent: () => import('./table-debug.component').then(m => m.TableDebugComponent) }, // TEMPORARY
  {
    path: '',
    loadComponent: () =>
      import('./features/landing/landing.component').then(
        (m) => m.LandingComponent
      )
  },
  {
    path: 'dashboard',
    redirectTo: 'registration',
    pathMatch: 'full'
  },
  {
    path: 'registration',
    loadComponent: () =>
      import('./features/registration/registration-shell.component').then(
        (m) => m.RegistrationShellComponent
      )
  },
  {
    path: 'otr',
    redirectTo: 'registration'
  },
  {
    path: 'scheme-form',
    loadComponent: () =>
      import('./features/eoi/components/scheme-form/scheme-form.component').then(
        (m) => m.SchemeFormComponent
      )
  },
  {
    path: 'tenders',
    loadComponent: () =>
      import('./features/tenders/tenders-page.component').then(
        (m) => m.TendersPageComponent
      )
  },
  {
    path: 'profile',
    loadComponent: () =>
      import('./features/profile/profile-page.component').then(
        (m) => m.ProfilePageComponent
      )
  },
  {
    path: 'training-calendar',
    loadComponent: () =>
      import('./features/aspirant/pages/training-calendar.component').then(
        (m) => m.TrainingCalendarComponent
      )
  },
  {
    path: 'expressed-interest',
    loadComponent: () =>
      import('./features/aspirant/pages/expressed-interest.component').then(
        (m) => m.ExpressedInterestComponent
      )
  },
  {
    path: 'grievance',
    loadComponent: () =>
      import('./features/grievance/grievance-list.component').then(
        (m) => m.GrievanceListComponent
      )
  },
  {
    path: 'tender-status',
    loadComponent: () =>
      import('./features/tenders/eoi-status/eoi-status.component').then(
        (m) => m.EoiStatusComponent
      )
  },
  {
    path: 'payment-history',
    loadComponent: () =>
      import('./features/payment-history/payment-history.component').then(
        (m) => m.PaymentHistoryComponent
      )
  },
  {
    path: 'payments/claim-verification',
    loadComponent: () =>
      import('./features/scheme-payments/components/claim-verification.component').then(
        (m) => m.ClaimVerificationComponent
      )
  },
  {
    path: 'payments/claim-verification/:claimId',
    loadComponent: () =>
      import('./features/scheme-payments/components/claim-verification-detail.component').then(
        (m) => m.ClaimVerificationDetailComponent
      )
  },
  {
    path: 'privacy-policy',
    canActivate: [
      () => {
        if (typeof window !== 'undefined') {
          window.location.replace(EXTERNAL_LEGAL_URL);
        }
        return false;
      }
    ],
    children: []
  },
  {
    path: 'terms-and-conditions',
    canActivate: [
      () => {
        if (typeof window !== 'undefined') {
          window.location.replace(EXTERNAL_LEGAL_URL);
        }
        return false;
      }
    ],
    children: []
  },
  {
    path: 'help-support',
    loadComponent: () =>
      import('./features/help-support/help-support.component').then(
        (m) => m.HelpSupportComponent
      )
  },
  {
    path: 'history',
    redirectTo: 'payment-history',
    pathMatch: 'full'
  },
  {
    path: 'transactions',
    redirectTo: 'payment-history',
    pathMatch: 'full'
  },
  {
    // The company's published IPAs (/api/my/ipa).
    path: 'ipa',
    loadComponent: () =>
      import('./features/orders/ipa/my-ipa-page.component').then(
        (m) => m.MyIpaPageComponent
      )
  },
  {
    path: 'tp/ipa',
    redirectTo: 'ipa',
    pathMatch: 'full'
  },
  {
    path: 'admin/grievance',
    loadComponent: () =>
      import('./features/admin-grievance/admin-grievance-list.component').then(
        (m) => m.AdminGrievanceListComponent
      )
  },
  {
    path: 'admin/batch-approvals',
    loadComponent: () =>
      import('./features/sdc/components/batch-approvals.component').then(
        (m) => m.BatchApprovalsComponent
      )
  },
  {
    path: 'admin/batch-detail/:id',
    loadComponent: () =>
      import('./features/sdc/components/batch-detail.component').then(
        (m) => m.BatchDetailComponent
      )
  },
  {
    path: 'admin/batches/:id',
    redirectTo: 'batches/:id'
  },
  {
    path: 'batch-approvals',
    redirectTo: 'admin/batch-approvals',
    pathMatch: 'full'
  },
  {
    path: 'admin/eoi-view',
    loadComponent: () =>
      import('./features/eoi/pages/department-eoi-view/department-eoi-view.component').then(
        (m) => m.DepartmentEoiViewComponent
      )
  },
  {
    path: 'admin/empanelment-order',
    loadComponent: () =>
      import('./features/eoi/pages/empanelment-orders/empanelment-orders.component').then(
        (m) => m.EmpanelmentOrdersPageComponent
      )
  },
  {
    path: 'admin/empanelment-orders',
    redirectTo: 'admin/empanelment-order'
  },
  {
    // Sanction orders on /api/sanction-orders (list, eligibility, open).
    path: 'admin/sanction-orders',
    loadComponent: () =>
      import('./features/orders/sanction/sanction-orders-page.component').then(
        (m) => m.SanctionOrdersPageComponent
      )
  },
  {
    // One sanction order: rows, agencies, text, generate / e-sign / release (buttons from the order's actions).
    path: 'admin/sanction-orders/:id',
    loadComponent: () =>
      import('./features/orders/sanction/sanction-order-detail.component').then(
        (m) => m.SanctionOrderDetailComponent
      )
  },
  {
    // The sanction order's text, edited on the letter (like the Draft Empanelment Order).
    path: 'admin/sanction-orders/:id/draft',
    loadComponent: () =>
      import('./features/orders/sanction/sanction-draft-editor.component').then(
        (m) => m.SanctionDraftEditorComponent
      )
  },
  {
    // In-Principal Approvals on /api/ipa: EOIs, then ?eoiRefNo= the companies, pool, sign / publish all.
    path: 'admin/ipa',
    loadComponent: () =>
      import('./features/orders/ipa/ipa-page.component').then((m) => m.IpaPageComponent)
  },
  {
    // One IPA: letter text and course rows from the backend's own form.
    path: 'admin/ipa/:id',
    loadComponent: () =>
      import('./features/orders/ipa/ipa-detail.component').then((m) => m.IpaDetailComponent)
  },
  {
    // MoU Management on /api/mou: EOIs, then ?eoiRefNo= the agencies and the MoU text.
    path: 'admin/mou',
    loadComponent: () =>
      import('./features/orders/mou/mou-page.component').then((m) => m.MouPageComponent)
  },
  {
    // The agency's MoUs: download, upload the signed scan.
    path: 'tp/mou',
    loadComponent: () =>
      import('./features/orders/mou/my-mou-page.component').then((m) => m.MyMouPageComponent)
  },
  // Older screens that kept their data in made-up endpoints: their links now open the screens above.
  { path: 'admin/mou-draft/:schemeId', redirectTo: 'admin/mou' },
  { path: 'admin/eoi-sanction-editor/:schemeId', redirectTo: 'admin/sanction-orders' },
  {
    path: 'admin/responses/:schemeId',
    loadComponent: () =>
      import('./features/eoi/pages/applicant-submissions/applicant-submissions.component').then(
        (m) => m.ApplicantSubmissionsComponent
      )
  },
  {
    path: 'admin/responses',
    loadComponent: () =>
      import('./features/eoi/pages/applicant-submissions/applicant-submissions.component').then(
        (m) => m.ApplicantSubmissionsComponent
      )
  },
  { path: 'admin/ipa-editor/:schemeId/:appId', redirectTo: 'admin/ipa' },
  { path: 'admin/sanction-order/:schemeId', redirectTo: 'admin/sanction-orders' },
  { path: 'admin/sanction-order', redirectTo: 'admin/sanction-orders', pathMatch: 'full' },
  {
    // EOI appeals: the Appeal Authority's list, or the committee's appeals of one EOI (?eoiId=).
    path: 'admin/appeals',
    loadComponent: () =>
      import('./features/eoi/pages/appeals/appeals-page.component').then(
        (m) => m.AppealsPageComponent
      )
  },
  {
    path: 'admin/review/:applicationId',
    loadComponent: () =>
      import('./features/eoi/pages/scrutiny-desk/scrutiny-desk.component').then(
        (m) => m.ScrutinyDeskComponent
      )
  },
  {
    // Result Orders register: every EOI's Empanelment / Rejection Orders (EoiResultOrders permission).
    path: 'admin/result-orders',
    pathMatch: 'full',
    loadComponent: () =>
      import('./features/orders/result-orders/result-orders-page.component').then(
        (m) => m.ResultOrdersPageComponent
      )
  },
  {
    path: 'admin/result-orders/:eoiId/:orderId',
    loadComponent: () =>
      import('./features/eoi/pages/result-order-editor/result-order-editor.component').then(
        (m) => m.ResultOrderEditorComponent
      )
  },
  {
    path: 'admin/camera-monitoring/batches/:sdcId',
    redirectTo: 'admin/camera-monitoring'
  },
  {
    path: 'admin/camera-monitoring/:tpId',
    loadComponent: () =>
      import('./features/sdc/components/camera-sdc-list.component').then(
        (m) => m.CameraSdcListComponent
      )
  },
  {
    path: 'admin/camera-monitoring',
    loadComponent: () =>
      import('./features/sdc/components/camera-monitoring.component').then(
        (m) => m.CameraMonitoringComponent
      )
  },
  {
    path: 'admin/eoi-configuration',
    loadComponent: () =>
      import('./features/tenders/tenders-page.component').then(
        (m) => m.TendersPageComponent
      )
  },
  {
    path: 'admin/two-step-verification',
    loadComponent: () =>
      import('./features/two-step-verification/two-step-verification.component').then(
        (m) => m.TwoStepVerificationComponent
      )
  },
  {
    path: 'admin/dynamic-form-builder',
    loadComponent: () =>
      import('./features/dynamic-form-builder/dynamic-form-builder.component').then(
        (m) => m.DynamicFormBuilderComponent
      )
  },
  {
    path: 'dynamic-form-builder',
    redirectTo: 'admin/dynamic-form-builder',
    pathMatch: 'full'
  },
  {
    path: 'admin/master/eoi-category',
    loadComponent: () =>
      import('./features/admin-master/eoi-category-master.component').then(
        (m) => m.EoiCategoryMasterComponent
      )
  },
  {
    path: 'admin/master/scheme',
    loadComponent: () =>
      import('./features/admin-master/scheme-master.component').then(
        (m) => m.SchemeMasterComponent
      )
  },
  {
    path: 'admin/master/scheme-category',
    loadComponent: () =>
      import('./features/admin-master/scheme-category-master.component').then(
        (m) => m.SchemeCategoryMasterComponent
      )
  },
  {
    path: 'admin/master/sector',
    loadComponent: () =>
      import('./features/admin-master/sector-master.component').then(
        (m) => m.SectorMasterComponent
      )
  },
  {
    path: 'admin/master/course',
    loadComponent: () =>
      import('./features/admin-master/course-master.component').then(
        (m) => m.CourseMasterComponent
      )
  },
  {
    path: 'admin/master/permission',
    loadComponent: () =>
      import('./features/admin-master/permission-master.component').then(
        (m) => m.PermissionMasterComponent
      )
  },
  {
    path: 'admin/master/user-role',
    loadComponent: () =>
      import('./features/admin-master/user-role-master.component').then(
        (m) => m.UserRoleMasterComponent
      )
  },
  {
    path: 'admin/master/district-block',
    loadComponent: () =>
      import('./features/admin-master/district-block-master.component').then(
        (m) => m.DistrictBlockMasterComponent
      )
  },
  {
    path: 'admin/master/designation',
    loadComponent: () =>
      import('./features/admin-master/designation-master.component').then(
        (m) => m.DesignationMasterComponent
      )
  },
  {
    path: 'admin/master/doc',
    loadComponent: () =>
      import('./features/admin-master/doc-master.component').then(
        (m) => m.DocMasterComponent
      )
  },
  {
    path: 'admin/master/annexure',
    redirectTo: '/modules/MasterAnnexures',
    pathMatch: 'full'
  },
  {
    path: 'admin/master/remark',
    loadComponent: () =>
      import('./features/admin-master/remark-master.component').then(
        (m) => m.RemarkMasterComponent
      )
  },
  {
    path: 'admin/master/grading',
    loadComponent: () =>
      import('./features/admin-master/grading-master.component').then(
        (m) => m.GradingMasterComponent
      )
  },
  {
    path: 'admin/master/payment-master/new',
    loadComponent: () =>
      import('./features/admin-master/payment-policy-editor.component').then(
        (m) => m.PaymentPolicyEditorComponent
      )
  },
  {
    path: 'admin/master/payment-master/:policyVersionId/edit',
    loadComponent: () =>
      import('./features/admin-master/payment-policy-editor.component').then(
        (m) => m.PaymentPolicyEditorComponent
      )
  },
  {
    path: 'admin/master/payment-master/:policyVersionId',
    loadComponent: () =>
      import('./features/admin-master/payment-policy-editor.component').then(
        (m) => m.PaymentPolicyEditorComponent
      )
  },
  {
    path: 'admin/master/payment-master',
    loadComponent: () =>
      import('./features/admin-master/payment-master.component').then(
        (m) => m.PaymentMasterComponent
      )
  },
  {
    path: 'admin/user-management',
    loadComponent: () =>
      import('./features/user-management/user-management.component').then(
        (m) => m.UserManagementComponent
      )
  },
  {
    // Backend users (/api/users) with their profile details and roles.
    path: 'admin/users',
    loadComponent: () =>
      import('./features/users/users-page.component').then(
        (m) => m.UsersPageComponent
      )
  },
  {
    // Department users (backend /api/department-users): find a portal user by SSO ID, then map them as OIC.
    path: 'admin/department-users',
    loadComponent: () =>
      import('./features/department-users/department-users-page.component').then(
        (m) => m.DepartmentUsersPageComponent
      )
  },
  {
    // Which user holds which role (backend UserRoles); assign and revoke roles.
    path: 'admin/user-roles',
    loadComponent: () =>
      import('./features/users/user-roles-page.component').then(
        (m) => m.UserRolesPageComponent
      )
  },
  {
    // A permitted backend table that has no dedicated screen yet (linked from the permission-driven sidebar).
    path: 'module/:tableName',
    loadComponent: () =>
      import('./features/modules/table-module-page.component').then(
        (m) => m.TableModulePageComponent
      )
  },
  {
    path: 'admin/master/:type',
    loadComponent: () =>
      import('./features/tenders/tenders-page.component').then(
        (m) => m.TendersPageComponent
      )
  },
  {
    path: 'admin/master',
    loadComponent: () =>
      import('./features/admin-master/eoi-category-master.component').then(
        (m) => m.EoiCategoryMasterComponent
      )
  },
  {
    path: 'sdc',
    children: [
      // The department's SDC page (backend /api/sdc): EOIs, each EOI's SDCs, one SDC with its inspections.
      {
        path: '',
        loadComponent: () =>
          import('./features/sdc/pages/sdc-review-page.component').then(
            (m) => m.SdcReviewPageComponent
          )
      },
      {
        path: 'batches',
        loadComponent: () =>
          import('./features/sdc/components/batch-list.component').then(
            (m) => m.BatchListComponent
          )
      },
      {
        path: ':sdcId/batch/create',
        loadComponent: () =>
          import('./features/sdc/components/batch-form.component').then(
            (m) => m.BatchFormComponent
          )
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/sdc/pages/sdc-review-detail.component').then(
            (m) => m.SdcReviewDetailComponent
          )
      }
    ]
  },
  {
    // The company's SDCs (backend /api/my/sdc): slots of its published IPAs, the SDC form, one SDC.
    path: 'sdcs',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/sdc/pages/my-sdc-page.component').then(
            (m) => m.MySdcPageComponent
          )
      },
      {
        path: 'register',
        loadComponent: () =>
          import('./features/sdc/pages/my-sdc-form.component').then(
            (m) => m.MySdcFormComponent
          )
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/sdc/pages/my-sdc-form.component').then(
            (m) => m.MySdcFormComponent
          )
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/sdc/pages/my-sdc-detail.component').then(
            (m) => m.MySdcDetailComponent
          )
      }
    ]
  },
  {
    // Messaging System (backend /api/messaging): templates per workflow step and categories.
    path: 'admin/messaging',
    loadComponent: () =>
      import('./features/messaging/messaging-admin-page.component').then(
        (m) => m.MessagingAdminPageComponent
      )
  },
  {
    // Chatbot (backend /api/chatbot/admin): knowledge base, questions asked, test.
    path: 'admin/chatbot',
    loadComponent: () =>
      import('./features/chatbot/chatbot-admin-page.component').then(
        (m) => m.ChatbotAdminPageComponent
      )
  },
  {
    // Message log (backend /api/messaging/log): every message queued, with filters and resend.
    path: 'admin/message-log',
    loadComponent: () =>
      import('./features/messaging/message-log-page.component').then(
        (m) => m.MessageLogPageComponent
      )
  },
  {
    path: 'admin/messaging/templates/:event/:channel',
    loadComponent: () =>
      import('./features/messaging/message-template-editor.component').then(
        (m) => m.MessageTemplateEditorComponent
      )
  },
  {
    // Every signed-in user: which message categories reach them on which channel.
    path: 'message-settings',
    loadComponent: () =>
      import('./features/messaging/my-message-settings.component').then(
        (m) => m.MyMessageSettingsComponent
      )
  },
  {
    // Dynamic Report (backend /api/reports): list, viewer, designer, run log, Data Source Master.
    path: 'reports',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/reports/pages/reports-list-page.component').then(
            (m) => m.ReportsListPageComponent
          )
      },
      {
        path: 'new',
        loadComponent: () =>
          import('./features/reports/pages/report-designer.component').then(
            (m) => m.ReportDesignerComponent
          )
      },
      {
        path: 'runs',
        loadComponent: () =>
          import('./features/reports/pages/report-runs-page.component').then(
            (m) => m.ReportRunsPageComponent
          )
      },
      {
        path: 'data-sources',
        loadComponent: () =>
          import('./features/reports/pages/report-sources-page.component').then(
            (m) => m.ReportSourcesPageComponent
          )
      },
      {
        path: 'data-sources/:code',
        loadComponent: () =>
          import('./features/reports/pages/report-source-detail.component').then(
            (m) => m.ReportSourceDetailComponent
          )
      },
      {
        path: ':id/edit',
        loadComponent: () =>
          import('./features/reports/pages/report-designer.component').then(
            (m) => m.ReportDesignerComponent
          )
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/reports/pages/report-viewer.component').then(
            (m) => m.ReportViewerComponent
          )
      }
    ]
  },
  {
    // The field officer's SDC inspections (backend /api/sdc/inspections).
    path: 'sdc-inspections',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/sdc/pages/my-inspections-page.component').then(
            (m) => m.MyInspectionsPageComponent
          )
      },
      {
        path: ':rid',
        loadComponent: () =>
          import('./features/sdc/pages/inspection-form.component').then(
            (m) => m.InspectionFormComponent
          )
      }
    ]
  },
  {
    path: 'batches',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/sdc/components/batch-list.component').then(
            (m) => m.BatchListComponent
          )
      },
      {
        path: 'create',
        loadComponent: () =>
          import('./features/sdc/components/batch-form.component').then(
            (m) => m.BatchFormComponent
          )
      },
      {
        path: ':id/edit',
        // The same form as Create Batch, filled with the batch being edited.
        loadComponent: () =>
          import('./features/sdc/components/batch-form.component').then(
            (m) => m.BatchFormComponent
          )
      },
      {
        path: ':batchId/map-aspirant',
        loadComponent: () =>
          import('./features/sdc/components/aspirant-mapping.component').then(
            (m) => m.AspirantMappingComponent
          )
      },
      {
        path: ':batchId/claims/new',
        loadComponent: () =>
          import('./features/scheme-payments/components/tp-claim-workflow.component').then(
            (m) => m.TpClaimWorkflowComponent
          )
      },
      {
        path: ':batchId/claims/:claimId',
        loadComponent: () =>
          import('./features/scheme-payments/components/tp-claim-workflow.component').then(
            (m) => m.TpClaimWorkflowComponent
          )
      },
      {
        path: 'map-aspirant',
        loadComponent: () =>
          import('./features/sdc/components/aspirant-mapping.component').then(
            (m) => m.AspirantMappingComponent
          )
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/sdc/components/batch-detail.component').then(
            (m) => m.BatchDetailComponent
          )
      }
    ]
  },
  {
    path: 'tp/sanction-orders',
    // The agency's released sanction orders with its own rows (/api/my/sanction-orders).
    data: { viewOnly: true },
    loadComponent: () =>
      import('./features/orders/sanction/sanction-orders-page.component').then(
        (m) => m.SanctionOrdersPageComponent
      )
  },
  {
    path: 'sanction-orders',
    redirectTo: 'tp/sanction-orders',
    pathMatch: 'full'
  },
  {
    path: 'mou',
    redirectTo: 'admin/mou',
    pathMatch: 'full'
  },
  {
    path: 'aspirants',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/sdc/components/aspirant-list.component').then(
            (m) => m.AspirantListComponent
          )
      },
      {
        path: ':id',
        loadComponent: () =>
          import('./features/sdc/components/aspirant-detail.component').then(
            (m) => m.AspirantDetailComponent
          )
      }
    ]
  },
  {
    path: 'tp/aspirants',
    redirectTo: 'aspirants',
    pathMatch: 'full'
  },
  {
    // Attendance of the aspirants of approved batches: biometric and offline marking, reports, analytics, notifications.
    path: 'attendance',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/attendance/attendance-list.component').then(
            (m) => m.AttendanceListComponent
          )
      },
      {
        path: ':batchId',
        loadComponent: () =>
          import('./features/attendance/attendance-batch.component').then(
            (m) => m.AttendanceBatchComponent
          )
      }
    ]
  },
  {
    // User Management of the training partner: the Center Heads, faculty and Attender Users it created.
    path: 'tp/users',
    loadComponent: () =>
      import('./features/sdc/components/tp-user-list.component').then(
        (m) => m.TpUserListComponent
      )
  },
  {
    path: 'admin/holidays',
    loadComponent: () =>
      import('./features/admin-master/holiday-master.component').then(
        (m) => m.HolidayMasterComponent
      )
  },
  {
    path: 'admin/blacklists',
    loadComponent: () =>
      import('./features/blacklist/blacklist-page.component').then(
        (m) => m.BlacklistPageComponent
      )
  },
  {
    path: 'admin/finance',
    loadComponent: () =>
      import('./features/finance/finance-page.component').then(
        (m) => m.FinancePageComponent
      )
  },
  {
    path: '**',
    redirectTo: ''
  }
];
