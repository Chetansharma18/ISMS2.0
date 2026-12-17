import { environment } from '../../../environments/environment';

export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type EndpointUrlResolver = string | ((id: string | number) => string);

export interface EndpointDef {
  url: EndpointUrlResolver;
  method: ApiMethod;
}

// A type alias (not an interface) so it fits the `Record<string, EndpointDef>` check on API_ENDPOINTS.
export type CrudEndpoints = {
  LIST: EndpointDef;
  GET: EndpointDef;
  ADD: EndpointDef;
  UPDATE: EndpointDef;
  DELETE: EndpointDef;
};

/** A master collection: the five CRUD endpoints plus the Active / Inactive switch. */
export type MasterEndpoints = CrudEndpoints & {
  /** PATCH `base/{id}/status` with `{ isActive }`. */
  STATUS: EndpointDef;
};

export type CrudAction = keyof MasterEndpoints;

// ---- Builders: one line per resource instead of five --------------------------------------------

const endpoint = (method: ApiMethod, url: EndpointUrlResolver): EndpointDef => ({ url, method });
const byId = (base: string) => (id: string | number) => `${base}/${encodeURIComponent(String(id))}`;

/** `${eoiId}/${orderId}/<rest>` -> /eoi/responses/notices/{eoiId}/orders/{orderId}/<rest> (each segment encoded). */
const orderPath = (id: string | number): string => {
  const [eoiId, orderId, ...rest] = String(id).split('/').map(encodeURIComponent);
  return `/eoi/responses/notices/${eoiId}/orders/${orderId}${rest.length ? `/${rest.join('/')}` : ''}`;
};

/** `${orderId}/${childId}` -> /sanction-orders/{orderId}/{segment}/{childId} (each segment encoded). */
const sanctionChild = (id: string | number, segment: string): string => {
  const [orderId, childId] = String(id).split('/').map(encodeURIComponent);
  return `/sanction-orders/${orderId}/${segment}/${childId}`;
};

/** `${eoiId}/${appealId}` -> /eoi/responses/notices/{eoiId}/appeals/{appealId} (each segment encoded). */
const committeeAppealPath = (id: string | number): string => {
  const [eoiId, appealId] = String(id).split('/').map(encodeURIComponent);
  return `/eoi/responses/notices/${eoiId}/appeals/${appealId}`;
};

/** The five standard REST endpoints of a collection: GET/POST `base`, GET/PUT/DELETE `base/{id}`. */
function crud(base: string): CrudEndpoints {
  return {
    LIST: endpoint('GET', base),
    GET: endpoint('GET', byId(base)),
    ADD: endpoint('POST', base),
    UPDATE: endpoint('PUT', byId(base)),
    DELETE: endpoint('DELETE', byId(base))
  };
}

/** A master collection (`/master/...`): CRUD plus PATCH `base/{id}/status` `{ isActive }` for the Active switch. */
function master(base: string): MasterEndpoints {
  return {
    ...crud(base),
    STATUS: endpoint('PATCH', (id: string | number) => `${byId(base)(id)}/status`)
  };
}

/** A read-only collection: GET `base` and GET `base/{id}`. */
function readOnly(base: string): Pick<CrudEndpoints, 'LIST' | 'GET'> {
  return { LIST: endpoint('GET', base), GET: endpoint('GET', byId(base)) };
}

/**
 * Centralized API Endpoints Registry: every backend URL the frontend calls, and its HTTP method.
 *
 * - Each top-level key is a "dataKey". `DataEngineService.for(dataKey)` and `createPersistedStore({ dataKey })`
 *   look their CRUD endpoints up here.
 * - Non-CRUD actions (e.g. `SCHEMES.ASSIGN_COMMITTEE`) are called with `HttpService.call(API_ENDPOINTS.X.Y, ...)`.
 * - Paths are relative to `environment.apiUrl`. Never hardcode a URL anywhere else.
 */
export const API_ENDPOINTS = {
  // Authentication & Session
  // RajSSO posts to /auth/verify-sso-token itself (not called by the frontend); the backend then redirects to the
  // frontend with ?verifylogin=true and a login_callback_token cookie, which VERIFY_LOGIN_TOKEN exchanges.
  AUTH: {
    VERIFY_LOGIN_TOKEN: endpoint('POST', '/auth/verify-login-token'),
    SELECT_ROLE: endpoint('POST', '/auth/select-role'),
    /**
     * Switch the signed-in session to another of the user's roles (body `{ roleId, client }`). Answers like select-role:
     * a 2FA challenge when the target role needs it, otherwise a session scoped to the new role.
     * Requires the backend endpoint described in documentation/API_INTEGRATION.md (not in the backend yet).
     */
    SWITCH_ROLE: endpoint('POST', '/auth/switch-role'),
    TWO_STEP_SEND_OTP: endpoint('POST', '/auth/two-step/send-otp'),
    TWO_STEP_VERIFY: endpoint('POST', '/auth/two-step/verify'),
    /**
     * Sets up a second factor: `?type=pin` (or mobile / auth-app). Works with a signed-in session (profile), or during
     * sign-in with the `setupToken` the 2FA challenge returns when no allowed method is set up yet.
     */
    TWO_STEP_SET: endpoint('POST', '/auth/two-step/set'),
    TWO_STEP_PIN_STATUS: endpoint('GET', '/auth/two-step/pin/status'),
    TWO_STEP_PIN_SEND_OTP: endpoint('POST', '/auth/two-step/pin/send-otp'),
    REFRESH_TOKEN: endpoint('POST', '/auth/refresh-token'),
    SESSION: endpoint('GET', '/auth/me'),
    PERMISSIONS: endpoint('GET', '/auth/permissions'),
    KEEP_ALIVE: endpoint('POST', '/auth/sso/keep-alive'),
    LOGOUT: endpoint('POST', '/auth/logout'),
    /**
     * Back to SSO (RajSSO spec 2.6): opened as a full-page navigation, not called over HTTP. The backend answers with
     * a page that posts the user's SSO token to the RajSSO portal. The ISMS session stays signed in.
     */
    BACK_TO_SSO: endpoint('GET', '/auth/backtosso'),
    /** `{ url, fieldName, token }`: where and what the browser posts for "Back to SSO". */
    BACK_TO_SSO_TARGET: endpoint('GET', '/auth/backtosso/target')
  },

  // EOI Configuration (admin, EoiNotices permission): the "Active Schemes" list and the Configure / Edit EOI form.
  EOI_CONFIG: {
    /** Dropdowns: schemes (with fees), EOI categories, Doc Master documents, Annexure Master annexures, limits. */
    OPTIONS: endpoint('GET', '/eoi/configurations/options'),
    /** Paged (max 100 per page). */
    LIST: endpoint('GET', '/eoi/configurations'),
    GET: endpoint('GET', byId('/eoi/configurations')),
    /** Body: EoiSaveRequest (`saveAsDraft: true` for a draft). */
    ADD: endpoint('POST', '/eoi/configurations'),
    /** Header `If-Match: <concurrencyStamp>`. */
    UPDATE: endpoint('PUT', byId('/eoi/configurations')),
    SET_STATUS: endpoint('PUT', (id: string | number) => `/eoi/configurations/${encodeURIComponent(String(id))}/status`),
    DELETE: endpoint('DELETE', byId('/eoi/configurations')),
    /** multipart: title, kind (Document | Corrigendum), file */
    ADD_ATTACHMENT: endpoint('POST', (id: string | number) => `/eoi/configurations/${encodeURIComponent(String(id))}/attachments`),
    /** id = "<eoiId>/<attachmentId>" */
    ATTACHMENT: endpoint('GET', (id: string | number) => `/eoi/configurations/${String(id).split('/').map(encodeURIComponent).join('/attachments/')}`),
    DELETE_ATTACHMENT: endpoint('DELETE', (id: string | number) => `/eoi/configurations/${String(id).split('/').map(encodeURIComponent).join('/attachments/')}`),
    COMMITTEE: endpoint('GET', (id: string | number) => `/eoi/configurations/${encodeURIComponent(String(id))}/committee`),
    /** Body: `{ approverSsoId, memberSsoIds[] }` */
    SAVE_COMMITTEE: endpoint('PUT', (id: string | number) => `/eoi/configurations/${encodeURIComponent(String(id))}/committee`),
    COMMITTEE_CANDIDATES: endpoint('GET', '/eoi/configurations/committee-candidates')
  },

  // EOIs open to applicants (EoiApplications permission): the "Active Schemes" list on /tenders.
  EOI_APPLY: {
    NOTICES: endpoint('GET', '/eoi/notices'),
    /** Open EOI with its required documents, annexures and published files. */
    NOTICE: endpoint('GET', byId('/eoi/notices')),
    /** id = "<eoiId>/<attachmentId>" */
    ATTACHMENT: endpoint('GET', (id: string | number) => `/eoi/notices/${String(id).split('/').map(encodeURIComponent).join('/attachments/')}`),
    /** Start (or resume) my application for the EOI; the profile is copied from my submitted OTR. */
    START: endpoint('POST', (eoiId: string | number) => `/eoi/apply/notices/${encodeURIComponent(String(eoiId))}/applications`),
    APPLICATION: endpoint('GET', byId('/eoi/apply/applications')),
    /** Body `{ answers }`; `?complete=true` when leaving the step (mandatory questions checked). */
    SAVE_ANSWERS: endpoint('PUT', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/dynamic-answers`),
    /** Body = the EOI Form's proposal details; `?complete=true` when leaving the step (required fields checked). */
    PROPOSAL_DETAILS: endpoint('PUT', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/proposal-details`),
    /** id = "<applicationId>/<requiredDocumentId>"; multipart: file, comment */
    UPLOAD_DOCUMENT: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${String(id).split('/').map(encodeURIComponent).join('/documents/')}`),
    /** id = "<applicationId>/<requiredDocumentId>"; body `{ comment }` */
    DOCUMENT_COMMENT: endpoint('PUT', (id: string | number) => `/eoi/apply/applications/${String(id).split('/').map(encodeURIComponent).join('/documents/')}/comment`),
    /** id = "<applicationId>/<requiredDocumentId>" */
    DELETE_DOCUMENT: endpoint('DELETE', (id: string | number) => `/eoi/apply/applications/${String(id).split('/').map(encodeURIComponent).join('/documents/')}`),
    /** id = "<applicationId>/<documentId>" (the uploaded file's id) */
    DOCUMENT: endpoint('GET', (id: string | number) => `/eoi/apply/applications/${String(id).split('/').map(encodeURIComponent).join('/documents/')}`),
    /** id = "<applicationId>/<fee>" (fee: process-fee | emd). Answer: RPP target URL + form fields. */
    INITIATE_PAYMENT: endpoint('POST', (id: string | number) => {
      const [applicationId, fee] = String(id).split('/');
      return `/eoi/apply/applications/${encodeURIComponent(applicationId)}/payments/${encodeURIComponent(fee)}/initiate`;
    }),
    /** Body `{ prn? }`: records the processing fee paid on RPP. */
    CONFIRM_PROCESS_FEE: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/process-fee`),
    /** Body `{ mode: payment | exemption | none, prn? }` */
    SET_EMD: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/emd`),
    /** Body `{ declarationAccepted }` */
    SUBMIT: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/submit`),
    /** My applications (EOI Status): `?status=&page=&pageSize=`. Decisions show only once the results are published. */
    MY_APPLICATIONS: endpoint('GET', '/eoi/apply/applications'),
    /** The published Empanelment / Rejection Order that lists my application (PDF). */
    RESULT_ORDER: endpoint('GET', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/result-order`),
    /** Multipart `title`, `file`: a document the committee asked for. */
    CLARIFICATION_UPLOAD: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/clarification/documents`),
    /** Body `{ comment }`: sends the requested documents back to the committee. */
    CLARIFICATION_SUBMIT: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/clarification/submit`),
    /** Multipart `reason`, `files[]`, `titles[]`: appeal against the published result (within 7 days). */
    APPEAL_SUBMIT: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/appeal`),
    /** Multipart `title`, `file`: a document the committee asked for in the appeal response window. */
    APPEAL_UPLOAD: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/appeal/documents`),
    /** Body `{ text }`: my response to the committee in the appeal response window. */
    APPEAL_RESPONSE: endpoint('POST', (id: string | number) => `/eoi/apply/applications/${encodeURIComponent(String(id))}/appeal/response`),
    /** id = "<applicationId>/<documentId>": one of my appeal documents. */
    APPEAL_DOCUMENT: endpoint('GET', (id: string | number) => {
      const [applicationId, documentId] = String(id).split('/').map(encodeURIComponent);
      return `/eoi/apply/applications/${applicationId}/appeal/documents/${documentId}`;
    })
  },

  // Appeal Authority (EoiAppeals permission): applicants' appeals against published EOI results. Whoever made the
  // original decision cannot decide its appeal. Accepted appeals go to the committee approver (response window, re-decision).
  EOI_APPEALS: {
    /** `?status=&eoiId=&search=&page=&pageSize=`; status: Submitted | Rejected | Accepted | AwaitingResponse | Lapsed | ResponseSubmitted | Redecided | Closed */
    LIST: endpoint('GET', '/eoi/appeals'),
    GET: endpoint('GET', byId('/eoi/appeals')),
    /** Body `{ remark? }` */
    ACCEPT: endpoint('POST', (id: string | number) => `/eoi/appeals/${encodeURIComponent(String(id))}/accept`),
    /** Body `{ remark }` (required) */
    REJECT: endpoint('POST', (id: string | number) => `/eoi/appeals/${encodeURIComponent(String(id))}/reject`),
    /** id = "<appealId>/<documentId>" */
    DOCUMENT: endpoint('GET', (id: string | number) => {
      const [appealId, documentId] = String(id).split('/').map(encodeURIComponent);
      return `/eoi/appeals/${appealId}/documents/${documentId}`;
    })
  },
  // Form Manager: dynamic forms with versioned schemas (Dynamic Form Builder screen). Needs the FormManager
  // permission. A schema change published with UPDATE becomes a new version; submissions are keyed by
  // (referenceType, referenceId).
  FORM_MANAGER: {
    /** `?moduleName=` filters by module (EOI, OTR ...). Listed forms carry no schema. */
    LIST: endpoint('GET', '/form-manager'),
    /** id = form id or form key; `?version=` for an older version. Includes `activeSchema`. */
    GET: endpoint('GET', byId('/form-manager')),
    ADD: endpoint('POST', '/form-manager'),
    /** Body: title / moduleName / description / isActive, and `newSchema` + `changelog` to publish a new version. */
    UPDATE: endpoint('PUT', byId('/form-manager'))
  },

  // Organization Registration Form of the signed-in organisation. FORM returns the steps and their fields (plus any
  // FormManager fields attached to a step); each step is its own record, saved with PUT and checked by the backend
  // (400 with the failing field names). Needs the OtrRegistrations permission.
  OTR: {
    FORM: endpoint('GET', '/otr/form'),
    /** Active sectors `{ id, name }` and districts `{ id, name, state }` for the form's dropdowns (OTR permission only). */
    LOOKUPS: endpoint('GET', '/otr/lookups'),
    /** One step's definition with its current FormManager schema (not cached, unlike FORM); id = step key. */
    STEP_FORM: endpoint('GET', byId('/otr/form/steps')),
    /** Organisation details (step 1); empty until saved. Its `status` is the registration status. */
    ME: endpoint('GET', '/otr/me'),
    SAVE_ORGANISATION: endpoint('POST', '/otr/me/organisation'),
    /** A change to a saved step, with `reason` in the body; it is recorded in the update logs. */
    UPDATE_ORGANISATION: endpoint('PATCH', '/otr/me/organisation'),
    AUTHORIZED_PERSON: endpoint('GET', '/otr/me/authorized-person'),
    SAVE_AUTHORIZED_PERSON: endpoint('POST', '/otr/me/authorized-person'),
    UPDATE_AUTHORIZED_PERSON: endpoint('PATCH', '/otr/me/authorized-person'),
    BANK_DETAILS: endpoint('GET', '/otr/me/bank-details'),
    SAVE_BANK_DETAILS: endpoint('POST', '/otr/me/bank-details'),
    UPDATE_BANK_DETAILS: endpoint('PATCH', '/otr/me/bank-details'),
    /** Change history of the registration; `?section=OrganisationDetails | AuthorizedPerson | BankDetails`. */
    UPDATE_LOGS: endpoint('GET', '/otr/me/update-logs'),
    /** multipart/form-data with the file in a part named "file"; id = document type (pan-card, cancelled-cheque ...). */
    UPLOAD_DOCUMENT: endpoint('POST', byId('/otr/me/documents')),
    REPLACE_DOCUMENT: endpoint('PUT', byId('/otr/me/documents')),
    DELETE_DOCUMENT: endpoint('DELETE', byId('/otr/me/documents')),
    DOCUMENT: endpoint('GET', byId('/otr/me/documents')),
    /** Issues a short-lived single-use viewing URL for the authenticated user's OTR document. */
    DOCUMENT_VIEW_TOKEN: endpoint('POST', (id: string | number) => `/otr/me/documents/${encodeURIComponent(String(id))}/view-token`),
    /** Body: `{ declarationAccepted }`. */
    SUBMIT: endpoint('POST', '/otr/me/submit'),
    /** Check whether the authenticated user has an organisation registered and which OTR steps are completed (`{ isRegistered, organisation, authPerson, bank }`). */
    REG_STATUS: endpoint('GET', '/otr/me/reg-status')
  },

  // Schemes & Tenders
  SCHEMES: {
    ...crud('/schemes'),
    ASSIGN_COMMITTEE: endpoint('POST', (id: string | number) => `/schemes/${id}/committee`)
  },

  // Expression of Interest submissions & scrutiny
  EOI: crud('/eoi/submissions'),
  /** Schemes as the EOI scrutiny / sanction workflow sees them */
  EOI_SCHEMES: readOnly('/eoi/schemes'),
  /** Applicant responses under department scrutiny */
  EOI_RESPONSES: {
    ...crud('/eoi/responses'),
    /** Applicant Submissions of one EOI: `?status=&search=&page=&pageSize=`; committee only, after closing. */
    APPLICATIONS: endpoint('GET', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/applications`),
    /** Evaluation Excel (bulk decisions), pre-filled with the current decisions and the grade dropdowns. */
    DECISIONS_TEMPLATE: endpoint('GET', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/decisions/template`),
    /** Check a filled evaluation Excel (multipart `file`); answers the row report, applies nothing. */
    DECISIONS_UPLOAD: endpoint('POST', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/decisions/upload`),
    /** Apply a checked evaluation Excel: id = `${eoiId}/${uploadId}`. All changes or none. */
    DECISIONS_CONFIRM: endpoint('POST', (id: string | number) => {
      const [eoiId, uploadId] = String(id).split('/').map(encodeURIComponent);
      return `/eoi/responses/notices/${eoiId}/decisions/uploads/${uploadId}/confirm`;
    }),
    /** Result orders of the EOI with the decision counts (EoiOrdersOverviewDto). */
    ORDERS: endpoint('GET', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/orders`),
    /** Approver: generate a draft order `{ type: 'Empanelment' | 'Rejection', round }`. */
    ORDER_GENERATE: endpoint('POST', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/orders`),
    /** id = `${eoiId}/${orderId}/<draft | signed | otp/resend | otp/verify>` */
    ORDER_FILE: endpoint('GET', (id: string | number) => orderPath(id)),
    /** Can the orders be e-signed and released, and what is missing (EoiResultsReadinessDto). */
    RESULTS_READINESS: endpoint('GET', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/results`),
    /**
     * `{ round?, otp }`: releases the e-signed orders to the applicants (every required order must be Signed).
     * The OTP comes from `OTP.SEND` `{ action: 'eoi-results-publish', id: eoiId }`.
     */
    RESULTS_PUBLISH: endpoint('POST', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/results/publish`),
    /** Editable text of an order: GET / PUT `${eoiId}/${orderId}` (EoiOrderEditorDto). */
    ORDER_CONTENT: endpoint('GET', (id: string | number) => `${orderPath(id)}/content`),
    ORDER_SAVE_CONTENT: endpoint('PUT', (id: string | number) => `${orderPath(id)}/content`),
    /** The order's signing authority only: e-sign OTP to my mobile, id = `${eoiId}/${orderId}` (EoiPublishChallengeDto). */
    ORDER_ESIGN_CHALLENGE: endpoint('POST', (id: string | number) => `${orderPath(id)}/esign/challenge`),
    /** `{ challengeId, otp }`: e-signs this one order (it becomes Signed); id = `${eoiId}/${orderId}` (EoiOrderDto). */
    ORDER_ESIGN: endpoint('POST', (id: string | number) => `${orderPath(id)}/esign`),
    /** OTR form definition, to show an applicant's registration profile (no OtrRegistrations permission needed). */
    OTR_FORM: endpoint('GET', '/eoi/responses/otr-form'),
    /** One application on the Scrutiny Desk (EoiReviewApplicationDetailDto). */
    APPLICATION: endpoint('GET', byId('/eoi/responses/applications')),
    /** A document the applicant uploaded: id = `${applicationId}/${documentId}`. */
    DOCUMENT: endpoint('GET', (id: string | number) => `/eoi/responses/applications/${String(id).split('/').map(encodeURIComponent).join('/documents/')}`),
    /** "Download All": every uploaded document of the application in one ZIP. */
    DOCUMENTS_ZIP: endpoint('GET', (id: string | number) => `/eoi/responses/applications/${encodeURIComponent(String(id))}/documents/zip`),
    /** An OTR document of the applicant: id = `${applicationId}/${documentType}` (gst-certificate, pan-card ...). */
    OTR_DOCUMENT: endpoint('GET', (id: string | number) => `/eoi/responses/applications/${String(id).split('/').map(encodeURIComponent).join('/otr-documents/')}`),
    /** Committee member's remark `{ remark, remarkMasterId }`. */
    REMARK: endpoint('POST', (id: string | number) => `/eoi/responses/applications/${encodeURIComponent(String(id))}/remarks`),
    /** Approver: `{ grade, remark, remarkMasterId, version }`. */
    APPROVE: endpoint('POST', (id: string | number) => `/eoi/responses/applications/${encodeURIComponent(String(id))}/approve`),
    /** Approver: `{ remark, remarkMasterId, version }`. */
    REJECT: endpoint('POST', (id: string | number) => `/eoi/responses/applications/${encodeURIComponent(String(id))}/reject`),
    /** Committee: the appeals of an EOI `?status=&search=&page=&pageSize=` (EoiAppealDto page). */
    APPEALS: endpoint('GET', (eoiId: string | number) => `/eoi/responses/notices/${encodeURIComponent(String(eoiId))}/appeals`),
    /** id = `${eoiId}/${appealId}` */
    APPEAL: endpoint('GET', (id: string | number) => committeeAppealPath(id)),
    /** Approver: `{ start, end, documents[], comment }` sets (or extends once) the response window; id = `${eoiId}/${appealId}`. */
    APPEAL_WINDOW: endpoint('POST', (id: string | number) => `${committeeAppealPath(id)}/window`),
    /** Approver: `{ decision: 'Approved' | 'Rejected', grade, remark }`; id = `${eoiId}/${appealId}`. */
    APPEAL_REDECIDE: endpoint('POST', (id: string | number) => `${committeeAppealPath(id)}/redecide`),
    /** id = `${eoiId}/${appealId}/${documentId}` */
    APPEAL_DOCUMENT: endpoint('GET', (id: string | number) => {
      const [eoiId, appealId, documentId] = String(id).split('/').map(encodeURIComponent);
      return `/eoi/responses/notices/${eoiId}/appeals/${appealId}/documents/${documentId}`;
    })
  },
  /**
   * Appeal Authority (EoiAppeals permission, strict): every appeal `?eoiId=&status=&search=&page=&pageSize=`, and
   * accept / reject. Whoever made the original decision cannot decide its appeal (the backend says so in canAuthorityDecide).
   */
  EOI_APPEALS: {
    LIST: endpoint('GET', '/eoi/appeals'),
    GET: endpoint('GET', byId('/eoi/appeals')),
    /** `{ remark? }` */
    ACCEPT: endpoint('POST', (id: string | number) => `${byId('/eoi/appeals')(id)}/accept`),
    /** `{ remark }` (required) */
    REJECT: endpoint('POST', (id: string | number) => `${byId('/eoi/appeals')(id)}/reject`),
    /** id = `${appealId}/${documentId}` */
    DOCUMENT: endpoint('GET', (id: string | number) => {
      const [appealId, documentId] = String(id).split('/').map(encodeURIComponent);
      return `/eoi/appeals/${appealId}/documents/${documentId}`;
    })
  },
  /**
   * OTP that confirms an action (e-sign, publish): `{ action, id }`, e.g. sanction-sign, sanction-publish, ipa-sign (id = IPA),
   * ipa-publish (id = EOI), eoi-results-publish (id = EOI).
   */
  OTP: {
    SEND: endpoint('POST', '/otp/send')
  },

  /**
   * Sanction orders (EoiSanctionOrders prepare, EoiSanctionApprove e-sign / publish / cancel). Writes send the order's
   * concurrencyStamp as If-Match. The detail lists what the caller may do now (`actions`).
   */
  SANCTION_ORDERS: {
    /** `?eoiId=&status=&search=&page=&pageSize=` */
    LIST: endpoint('GET', '/sanction-orders'),
    GET: endpoint('GET', byId('/sanction-orders')),
    /** `?eoiRefNo=`: can the EOI get a sanction order now, and why not. */
    ELIGIBILITY: endpoint('GET', '/sanction-orders/eligibility'),
    /** `{ eoiRefNo }` */
    OPEN: endpoint('POST', '/sanction-orders'),
    /** `?eoiRefNo=&search=&from=&to=&page=`: every released order. */
    PUBLISHED: endpoint('GET', '/sanction-orders/published'),
    /** `?eoiRefNo=` */
    HISTORY: endpoint('GET', '/sanction-orders/history'),
    OPTIONS: endpoint('GET', (id: string | number) => `${byId('/sanction-orders')(id)}/options`),
    SIGNERS: endpoint('GET', (id: string | number) => `${byId('/sanction-orders')(id)}/signers`),
    /** `?applicationId=` */
    LINE_FORM: endpoint('GET', (id: string | number) => `${byId('/sanction-orders')(id)}/lines/form`),
    /** `{ applicationId, districtId, sectorIds, target }` */
    ADD_LINE: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/lines`),
    /** id = `${orderId}/${lineId}` */
    UPDATE_LINE: endpoint('PUT', (id: string | number) => sanctionChild(id, 'lines')),
    DELETE_LINE: endpoint('DELETE', (id: string | number) => sanctionChild(id, 'lines')),
    /** id = `${orderId}/${applicationId}`, body `{ reason }` */
    EXCLUDE: endpoint('PUT', (id: string | number) => sanctionChild(id, 'exclusions')),
    INCLUDE: endpoint('DELETE', (id: string | number) => sanctionChild(id, 'exclusions')),
    /** `{ content, signerSsoId, financialYear }` */
    CONTENT: endpoint('PUT', (id: string | number) => `${byId('/sanction-orders')(id)}/content`),
    RELOAD_TEMPLATE: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/content/reload-template`),
    GENERATE: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/generate`),
    /** The latest draft PDF. */
    DRAFT: endpoint('GET', (id: string | number) => `${byId('/sanction-orders')(id)}/drafts`),
    DISCARD: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/discard`),
    /** `{ otp }` of OTP action `sanction-sign` */
    ESIGN: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/esign`),
    /** `{ otp }` of OTP action `sanction-publish` */
    PUBLISH: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/publish`),
    /** `{ reason }` */
    CANCEL: endpoint('POST', (id: string | number) => `${byId('/sanction-orders')(id)}/cancel`),
    SIGNED: endpoint('GET', (id: string | number) => `${byId('/sanction-orders')(id)}/signed`),
    /** The fields of the order text (SanctionOrderTemplates GET). */
    CONTENT_FORM: endpoint('GET', '/sanction-order-templates/form'),
    /** The agency's released orders (its own lines). */
    MINE: endpoint('GET', '/my/sanction-orders'),
    MY_SIGNED: endpoint('GET', (id: string | number) => `/my/sanction-orders/${encodeURIComponent(String(id))}/signed`)
  },

  /** MoUs (permission Mou, MouTemplates for the text). Accept / reject send the MoU's concurrencyStamp as If-Match. */
  MOU: {
    /** EOIs with a released sanction order, with MoU counts. */
    EOIS: endpoint('GET', '/mou/eois'),
    /** `?eoiRefNo=&status=&search=`: every agency of the EOI with its MoU. */
    LIST: endpoint('GET', '/mou'),
    GET: endpoint('GET', byId('/mou')),
    /** `?eoiRefNo=` */
    TEMPLATE: endpoint('GET', '/mou/template'),
    /** `{ eoiRefNo, content }` */
    TEMPLATE_SAVE: endpoint('PUT', '/mou/template'),
    TEMPLATE_FORM: endpoint('GET', '/mou/template/form'),
    /** `{ eoiRefNo }` */
    TEMPLATE_PUBLISH: endpoint('POST', '/mou/template/publish'),
    /** The agency's MoUs: download, upload the signed scan. */
    MINE: endpoint('GET', '/my/mou'),
    MY_PDF: endpoint('GET', (eoiId: string | number) => `/my/mou/${encodeURIComponent(String(eoiId))}/pdf`),
    MY_UPLOAD: endpoint('POST', (eoiId: string | number) => `/my/mou/${encodeURIComponent(String(eoiId))}/upload`),
    MY_FILE: endpoint('GET', (eoiId: string | number) => `/my/mou/${encodeURIComponent(String(eoiId))}/file`)
  },

  /**
   * Finance Master (FinanceSchemes, FinanceCourses, FinanceApprove). Lists send `availableFilters`, `actions` and per row
   * the actions the caller may take now (edit / delete / approve carry the If-Match stamp); follow those links.
   */
  FINANCE: {
    TYPES: endpoint('GET', '/finance/types'),
    /** GET `?type=scheme|course&search&page&pageSize`: the drafts waiting for approval. */
    APPROVALS: endpoint('GET', '/finance/approvals'),
    /** GET `?search&schemeId&status&page&pageSize`. */
    SCHEMES: endpoint('GET', '/finance/schemes'),
    SCHEME_FORM: endpoint('GET', '/finance/schemes/form'),
    SCHEME_ADD: endpoint('POST', '/finance/schemes'),
    /** GET `?search&sectorId&category&status&page&pageSize`. */
    COURSES: endpoint('GET', '/finance/courses'),
    /** GET `?courseId=`: with the chosen course's Course Master delivery. */
    COURSE_FORM: endpoint('GET', '/finance/courses/form'),
    COURSE_ADD: endpoint('POST', '/finance/courses')
  },

  /** In-Principal Approvals (Ipa; IpaSign / IpaPublish strict). Edits send the IPA's concurrencyStamp as If-Match. */
  IPA: {
    EOIS: endpoint('GET', '/ipa/eois'),
    /** `?eoiRefNo=`: companies with their targets and IPAs, what can be signed / published. */
    SUMMARY: endpoint('GET', '/ipa/summary'),
    /** `?eoiRefNo=&status=&page=&pageSize=` */
    LIST: endpoint('GET', '/ipa'),
    GET: endpoint('GET', byId('/ipa')),
    /** `{ content, lines }` */
    SAVE: endpoint('PUT', byId('/ipa')),
    DISCARD: endpoint('DELETE', byId('/ipa')),
    PDF: endpoint('GET', (id: string | number) => `${byId('/ipa')(id)}/pdf`),
    /** `?id=`: the fields of an IPA and the district / sector / course options. */
    FORM: endpoint('GET', '/ipa/form'),
    OPTIONS: endpoint('GET', '/ipa/options'),
    /** `{ applicationId }`: additional IPA */
    CREATE: endpoint('POST', '/ipa'),
    /** `{ applicationId, reason }` */
    WITHDRAW: endpoint('POST', '/ipa/withdraw'),
    /** `{ otp }` of OTP action `ipa-sign` (id = IPA id): signs that one draft. */
    SIGN: endpoint('POST', (id: string | number) => `${byId('/ipa')(id)}/sign`),
    /** `{ eoiRefNo, otp }` of OTP action `ipa-publish` (id = EOI id) */
    PUBLISH: endpoint('POST', '/ipa/publish'),
    /** `?eoiRefNo=` */
    TEMPLATE: endpoint('GET', '/ipa/template'),
    /** `{ eoiRefNo, content }` */
    TEMPLATE_SAVE: endpoint('PUT', '/ipa/template'),
    /** The company's published IPAs. */
    MINE: endpoint('GET', '/my/ipa'),
    MY_PDF: endpoint('GET', (id: string | number) => `/my/ipa/${encodeURIComponent(String(id))}/pdf`)
  },

  /** Sanction order document of each scheme (id = schemeId), draft or released */
  SANCTION_DOCUMENTS: crud('/eoi/sanction-documents'),
  /** IPA document of each application (id = `${schemeId}__${appId}`), draft, released and issued copies */
  IPA_DOCUMENTS: crud('/eoi/ipa-documents'),
  /** Applicant EOI submissions shown on Tender Status */
  SUBMITTED_TENDERS: crud('/eoi/submitted-tenders'),
  /**
   * Result Orders register (EoiResultOrders permission): every EOI's Empanelment / Rejection Orders, view only.
   * LIST `?search&status&type&includeHistory&page&pageSize(<=100)`; FILE id = orderId, param `signed=true|false`.
   * E-sign (the order's own signing authority, `canESign`): EOI_RESPONSES.ORDER_ESIGN_CHALLENGE / ORDER_ESIGN.
   */
  EOI_RESULT_ORDERS: {
    LIST: endpoint('GET', '/eoi/result-orders'),
    FILE: endpoint('GET', (id: string | number) => `/eoi/result-orders/${encodeURIComponent(String(id))}/file`)
  },
  /** Sanction orders that sanction the signed-in training partner */
  TP_SANCTION_ORDERS: readOnly('/tp/sanction-orders'),
  /** Signed MoU documents */
  MOU_DOCUMENTS: crud('/mou/documents'),

  // In-Principle Approvals
  /** IPAs issued to the signed-in training partner */
  TP_IPAS: readOnly('/tp/ipas'),
  /** IPA allowance tied to the SDCs registered for it */
  IPA_ALLOCATIONS: crud('/ipa/allocations'),

  // Users
  USERS: crud('/users'),
  /** GET /users/sso/{ssoId}: the portal user with this SSO ID (with roles), 404 when there is none. */
  USER_BY_SSO: { GET: endpoint('GET', (ssoId: string | number) => `/users/sso/${encodeURIComponent(String(ssoId))}`) },
  /**
   * Department users (backend DepartmentUsers) and their OIC mappings (DepartmentOicDetails). No delete: switch off.
   * Section 1: LOOKUP `?ssoId` finds the portal user; ADD `{ ssoId }` makes them a department user.
   * Section 2: GET `{id}` has their OIC mappings; OIC_FORM gives every dropdown in one answer.
   */
  DEPARTMENT_USERS: {
    /** GET `?page&pageSize&search&isActive&designationId&schemeId&districtId`; `filter=true` adds `availableFilters`. */
    LIST: endpoint('GET', '/department-users'),
    GET: endpoint('GET', byId('/department-users')),
    LOOKUP: endpoint('GET', '/department-users/lookup'),
    ADD: endpoint('POST', '/department-users'),
    SET_STATUS: endpoint('PATCH', (id: string | number) => `${byId('/department-users')(id)}/status`),
    OIC_FORM: endpoint('GET', '/department-users/oic/form'),
    ADD_OIC: endpoint('POST', (id: string | number) => `${byId('/department-users')(id)}/oic`),
    /** id = `{departmentUserId}/{oicId}`. */
    UPDATE_OIC: endpoint('PUT', (ids: string | number) => {
      const [userId, oicId] = String(ids).split('/');
      return `${byId('/department-users')(userId)}/oic/${encodeURIComponent(oicId)}`;
    }),
    /** id = `{departmentUserId}/{oicId}`. */
    SET_OIC_STATUS: endpoint('PATCH', (ids: string | number) => {
      const [userId, oicId] = String(ids).split('/');
      return `${byId('/department-users')(userId)}/oic/${encodeURIComponent(oicId)}/status`;
    })
  },
  /** SSO directory lookup by SSO ID */
  SSO_DIRECTORY: readOnly('/sso/users'),

  // Skill Development Centres, batches, aspirants
  /** Old SDC store of the batch screens (no backend yet). The SDC screens use SDC_MY / SDC_REVIEW / SDC_INSPECTIONS. */
  SDC: crud('/sdc/centres'),
  /** The company's SDCs (EoiApplications). Writes send the SDC's concurrencyStamp as If-Match; actions come as links. */
  SDC_MY: {
    /** `?eoiRefNo=`: published IPAs by EOI with each district + sector slot, its SDC and actions (register / view / form). */
    SLOTS: endpoint('GET', '/my/sdc/slots'),
    /** `?ipaId=&districtId=&sectorId=` (new) or `?id=` (an SDC): the SDC form with the IPA block and blockers. */
    FORM: endpoint('GET', '/my/sdc/form'),
    /** `?eoiRefNo=&status=` */
    LIST: endpoint('GET', '/my/sdc'),
    GET: endpoint('GET', byId('/my/sdc'))
  },
  /** The department's SDC page (Sdc view / remark, SdcInspectionAssign, SdcDecide). Actions come as links. */
  SDC_REVIEW: {
    /** `?search=`: EOIs with SDC registrations and counts. */
    EOIS: endpoint('GET', '/sdc/eois'),
    /** `?eoiRefNo=&districtId=&sectorId=&status=&officer=&overdue=&search=&page=&pageSize=&filter=` */
    LIST: endpoint('GET', '/sdc'),
    GET: endpoint('GET', byId('/sdc')),
    /** `?sdcId=`: field officers (role with SdcInspect) with their open rounds. */
    OFFICERS: endpoint('GET', '/sdc/inspection-officers')
  },
  /** The field officer's inspection rounds (SdcInspect). Actions come as links. */
  SDC_INSPECTIONS: {
    /** `?status=&overdue=` */
    MINE: endpoint('GET', '/sdc/inspections/mine'),
    GET: endpoint('GET', byId('/sdc/inspections')),
    FORM: endpoint('GET', (id: string | number) => `${byId('/sdc/inspections')(id)}/form`)
  },
  BATCHES: crud('/batches'),
  ASPIRANTS: crud('/aspirants'),
  /** Aspirants who expressed interest on the aspirant portal */
  EXPRESSED_INTEREST: readOnly('/aspirants/expressed-interest'),
  /** Aspirants registered with the Employment Department (filtered by `sector` / `district` query params) */
  EMPLOYMENT_DEPT_RECORDS: readOnly('/aspirants/employment-dept'),
  /** Training calendar shown on the aspirant portal */
  TRAINING_CALENDAR: readOnly('/aspirants/training-calendar'),

  // Attendance
  ATTENDANCE_MARKS: crud('/attendance/marks'),
  ATTENDANCE_DEVICES: crud('/attendance/devices'),
  ATTENDANCE_NOTICES: crud('/attendance/notices'),
  /** DoITC biometric device registry */
  DOITC_DEVICES: readOnly('/attendance/doitc-devices'),

  // Payments
  PAYMENTS: {
    ...crud('/payments/transactions'),
    VERIFY: endpoint('GET', (prn: string | number) => `/payments/verify/${encodeURIComponent(String(prn))}`),
    REPORTS: endpoint('POST', '/payments/reports'),
    MY_LIST: endpoint('GET', '/payments/my'),
    MY_GET: endpoint('GET', (prn: string | number) => `/payments/my/${encodeURIComponent(String(prn))}`),
    REFUND: endpoint('POST', '/payments/refunds')
  },

  /**
   * Dynamic Report (backend Features/Reports). Permissions are decided by the backend: `meta.actions` (design, manage,
   * runLog, dataSources) and each report's `actions` (run, download, saveMyView, copy, edit, share, archive, delete,
   * template, pin). Edits send the report's concurrencyStamp as If-Match.
   */
  REPORTS: {
    /** Types (with their sections), operators per field type, aggregates, relative periods, chart types, formats, limits. */
    META: endpoint('GET', '/reports/meta'),
    /** Reports pinned to the sidebar that the caller may use. */
    MENU: endpoint('GET', '/reports/menu'),
    /** `?tab=mine|shared|templates|all&search=&category=&page=&pageSize=` */
    LIST: endpoint('GET', '/reports'),
    /** `{ name, nameHi, sourceCode, type, category, definition, status }` */
    CREATE: endpoint('POST', '/reports'),
    /** `{ sourceCode, type, definition, level, k0, k1, prompts }`: an unsaved definition on live data. */
    PREVIEW: endpoint('POST', '/reports/preview'),
    GET: endpoint('GET', byId('/reports')),
    UPDATE: endpoint('PUT', byId('/reports')),
    DELETE: endpoint('DELETE', byId('/reports')),
    COPY: endpoint('POST', (id: string | number) => `${byId('/reports')(id)}/copy`),
    /** `{ roleIds }` */
    SHARES: endpoint('PUT', (id: string | number) => `${byId('/reports')(id)}/shares`),
    /** `{ status, isTemplate, templateStage, pinnedInMenu }` */
    STATUS: endpoint('PUT', (id: string | number) => `${byId('/reports')(id)}/status`),
    /** `?level=&k0=&k1=&page=&pageSize=&view=&prompts=&lang=` (k0 / k1 / prompts are JSON). */
    RUN: endpoint('GET', (id: string | number) => `${byId('/reports')(id)}/run`),
    /** `?format=pdf|docx|xlsx|csv&scope=level|full` plus the run parameters. */
    EXPORT: endpoint('GET', (id: string | number) => `${byId('/reports')(id)}/export`),
    /** `{ name, headingEn, headingHi, hiddenColumns, filterValues, isDefault }` */
    VIEWS: endpoint('POST', (id: string | number) => `${byId('/reports')(id)}/views`),
    /** Key: `{reportId}/views/{viewId}`. */
    VIEW_UPDATE: endpoint('PUT', (key: string | number) => `/reports/${key}`),
    VIEW_DELETE: endpoint('DELETE', (key: string | number) => `/reports/${key}`),
    SOURCES: endpoint('GET', '/reports/sources'),
    /** `?lang=`: the fields of a source with their operators and aggregates. */
    SOURCE_FIELDS: endpoint('GET', (code: string | number) => `/reports/sources/${encodeURIComponent(String(code))}`),
    /** The values of a groupable field the caller may see (for filter dropdowns). Key: `{code}/lookups/{field}`. */
    LOOKUP: endpoint('GET', (key: string | number) => `/reports/sources/${key}`),
    /** `?reportId=&user=&kind=&outcome=&from=&to=&page=&pageSize=` */
    RUNS: endpoint('GET', '/reports/runs'),
    MY_RUNS: endpoint('GET', '/reports/runs/me')
  },
  /**
   * Messaging System (backend Features/Messaging). MessageTemplates: categories and templates; MessageLog: the log.
   * My preferences: any signed-in user. Edits send the record's concurrencyStamp as If-Match.
   */
  MESSAGING: {
    /** The workflow steps that send messages, their {fields} and a slot per channel (saved template or default text). */
    STEPS: endpoint('GET', '/messaging/steps'),
    CATEGORIES: endpoint('GET', '/messaging/categories'),
    CREATE_CATEGORY: endpoint('POST', '/messaging/categories'),
    UPDATE_CATEGORY: endpoint('PUT', byId('/messaging/categories')),
    /** `?eventCode=&channel=&categoryId=` */
    TEMPLATES: endpoint('GET', '/messaging/templates'),
    TEMPLATE: endpoint('GET', byId('/messaging/templates')),
    CREATE_TEMPLATE: endpoint('POST', '/messaging/templates'),
    UPDATE_TEMPLATE: endpoint('PUT', byId('/messaging/templates')),
    DELETE_TEMPLATE: endpoint('DELETE', byId('/messaging/templates')),
    /** `{ eventCode, channel, subject, body }`: the text with sample values, SMS parts and what stops a save. */
    PREVIEW: endpoint('POST', '/messaging/templates/preview'),
    /** `?channel=&category=&eventCode=&status=&recipient=&from=&to=&page=&pageSize=` */
    LOG: endpoint('GET', '/messaging/log'),
    RESEND: endpoint('POST', (id: string | number) => `/messaging/log/${encodeURIComponent(String(id))}/resend`),
    MY_PREFERENCES: endpoint('GET', '/messaging/my-preferences'),
    /** `{ items: [{ categoryId, channel, enabled }] }` */
    SAVE_MY_PREFERENCES: endpoint('PUT', '/messaging/my-preferences')
  },
  /**
   * Grievance Redressal (backend Features/Grievances). Any signed-in user raises and follows their own tickets; the desk
   * needs GrievanceManagement. Each ticket's `actions` say which steps the caller may take. Steps send the ticket's
   * concurrencyStamp as If-Match.
   */
  GRIEVANCES: {
    /** Schemes, issue types, statuses, priorities, attachment rules, text limits, `canManage`. */
    OPTIONS: endpoint('GET', '/grievances/options'),
    /** `?status=&issueType=&schemeId=&search=&from=&to=&page=&pageSize=` (schemeId 0: general) */
    MINE: endpoint('GET', '/grievances/mine'),
    /** multipart: `schemeId, issueType, title, description, file` */
    RAISE: endpoint('POST', '/grievances'),
    /** Desk: `?status=&issueType=&schemeId=&priority=&assigned=me|none|{ssoId}&search=&from=&to=&page=&pageSize=` */
    DESK: endpoint('GET', '/grievances'),
    /** Desk: the officers a ticket can be assigned to. */
    OFFICERS: endpoint('GET', '/grievances/officers'),
    GET: endpoint('GET', byId('/grievances')),
    ATTACHMENT: endpoint('GET', (id: string | number) => `${byId('/grievances')(id)}/attachment`),
    /** `{ comment }` */
    ADD_INFO: endpoint('POST', (id: string | number) => `${byId('/grievances')(id)}/add-info`),
    REOPEN: endpoint('POST', (id: string | number) => `${byId('/grievances')(id)}/reopen`),
    CLOSE: endpoint('POST', (id: string | number) => `${byId('/grievances')(id)}/close`),
    /** `{ assigneeSsoId, priority, comment }` */
    ASSIGN: endpoint('POST', (id: string | number) => `${byId('/grievances')(id)}/assign`),
    /** `{ comment, internal }` */
    REPLY: endpoint('POST', (id: string | number) => `${byId('/grievances')(id)}/reply`),
    RESOLVE: endpoint('POST', (id: string | number) => `${byId('/grievances')(id)}/resolve`)
  },
  /**
   * Chatbot (backend Features/Chatbot). The chat is open to everyone (signed-in users also get their own grievance and
   * application status). The admin part needs ChatbotManage; knowledge-base edits send concurrencyStamp as If-Match.
   */
  CHATBOT: {
    /** `?sessionKey=&language=en|hi`: greeting, suggested questions and the session key. */
    START: endpoint('GET', '/chatbot/start'),
    /** `{ sessionKey, text, language }` */
    ASK: endpoint('POST', '/chatbot/ask'),
    /** `{ sessionKey, messageId, helpful }` */
    FEEDBACK: endpoint('POST', '/chatbot/feedback'),
    /** `?search=&category=` */
    FAQS: endpoint('GET', '/chatbot/admin/faqs'),
    CREATE_FAQ: endpoint('POST', '/chatbot/admin/faqs'),
    UPDATE_FAQ: endpoint('PUT', byId('/chatbot/admin/faqs')),
    DELETE_FAQ: endpoint('DELETE', byId('/chatbot/admin/faqs')),
    /** `{ text, language }`: what the bot would answer, with the scores (nothing saved). */
    TEST: endpoint('POST', '/chatbot/admin/test'),
    /** `?kind=&unanswered=&search=&from=&to=&page=&pageSize=` */
    LOG: endpoint('GET', '/chatbot/admin/log')
  },
  /** Data Source Master, layouts and limits of Dynamic Report (ReportSourceManage). */
  REPORTS_ADMIN: {
    SOURCES: endpoint('GET', '/reports/admin/sources'),
    CREATE_SOURCE: endpoint('POST', '/reports/admin/sources'),
    SOURCE: endpoint('GET', (code: string | number) => `/reports/admin/sources/${encodeURIComponent(String(code))}`),
    UPDATE_SOURCE: endpoint('PUT', (code: string | number) => `/reports/admin/sources/${encodeURIComponent(String(code))}`),
    REFRESH_FIELDS: endpoint('POST', (code: string | number) => `/reports/admin/sources/${encodeURIComponent(String(code))}/refresh-fields`),
    ENTITIES: endpoint('GET', '/reports/admin/entities'),
    LAYOUTS: endpoint('GET', '/reports/admin/layouts'),
    UPDATE_LAYOUT: endpoint('PUT', byId('/reports/admin/layouts')),
    SETTINGS: endpoint('GET', '/reports/admin/settings'),
    UPDATE_SETTINGS: endpoint('PUT', '/reports/admin/settings')
  },

  // Public news & announcements
  NEWS: {
    LIST: endpoint('GET', '/news'),
    GET: endpoint('GET', byId('/news'))
  },

  // Public News & Announcements (landing page ticker and Press Releases; no sign-in). Published EOI result orders are
  // posted here automatically. `?page=&pageSize=&attachmenturl=true` adds a short-lived /api/media link to each PDF.
  NEWS: {
    LIST: endpoint('GET', '/news')
  },

  // Portal notifications (bell icon)
  NOTIFICATIONS: {
    LIST: endpoint('GET', '/notifications'),
    MARK_READ: endpoint('PATCH', (id: string | number) => `/notifications/${encodeURIComponent(String(id))}/read`),
    MARK_ALL_READ: endpoint('POST', '/notifications/read-all')
  },

  // Masters
  SECTORS: master('/master/sectors'),
  DESIGNATIONS: master('/master/designations'),
  COURSES: master('/master/courses'),
  /** Blocks (`{ id, districtId, name, code, isActive }`), Block tab of the District & Block screen; create/update by district name or code. */
  DISTRICTS: master('/master/district-blocks'),
  /** Districts (`{ id, name, code, state, isActive }`), District tab of the District & Block screen; names for the block rows, dropdowns. */
  DISTRICT_MASTERS: master('/master/districts'),
  /** State Master (`/api/master/states`: `{ id, code, name, isActive }`): parent of the districts. */
  STATE_MASTERS: master('/master/states'),
  /** Holidays (`/api/holidays`): the dated holidays for working-day counts; 26 Jan, 15 Aug, 2 Oct are built in. */
  HOLIDAYS: {
    /** GET `?page&pageSize&search&year&kind&isActive&fromDate&toDate`; `filter=true` adds `availableFilters`. */
    LIST: endpoint('GET', '/holidays'),
    GET: endpoint('GET', byId('/holidays')),
    ADD: endpoint('POST', '/holidays'),
    UPDATE: endpoint('PUT', byId('/holidays')),
    SET_STATUS: endpoint('PATCH', (id: string | number) => `${byId('/holidays')(id)}/status`)
  },
  /** Document Master (`{ id, documentName, applicableSchemes: [{ id, schemeName }], allowedExtensions, ... }`). */
  DOC_MASTERS: master('/master/doc-masters'),
  /** Annexure Master (`{ id, annexureName, applicableSchemes: [{ id, schemeName }], allowedExtensions, ... }`). */
  ANNEXURE_MASTERS: master('/master/annexures'),
  /** Distinct departments of the designations (string[]). */
  DESIGNATION_DEPARTMENTS: { LIST: endpoint('GET', '/master/designations/departments') },
  EOI_CATEGORIES: master('/master/eoi-categories'),
  PERMISSIONS: {
    ...crud('/permissions'),
    TABLE_METADATA: endpoint('GET', '/permissions/table-metadata')
  },
  SCHEME_MASTERS: master('/master/schemes'),
  SCHEME_CATEGORIES: master('/master/scheme-categories'),
  /** Roles: `{ id, name, description, isActive, userCount, permissions[] }` (see core/models/role.normalizer). */
  USER_ROLES: crud('/roles'),
  /**
   * RolePermissions rows (backend RolePermissionsController, `/api/roles/permissions`; the table's `apiEndpoint` in
   * GET /auth/permissions is used when it differs). No delete: a row is switched off with STATUS.
   */
  ROLE_PERMISSIONS: {
    /** GET `?page&pageSize(<=100)&roleId&tableName&status&search`; `filter=true` adds `availableFilters` (roles, tables). */
    LIST: endpoint('GET', '/roles/permissions'),
    GET: endpoint('GET', byId('/roles/permissions')),
    /** POST `{ roleId, tableName, status, methodAllowGet/Post/Put, enableInMenu, menuCallingName }`; one row per role + table. */
    ADD: endpoint('POST', '/roles/permissions'),
    /** PUT `{ status, methodAllowGet/Post/Put, enableInMenu, menuCallingName }`; role and table cannot change. */
    UPDATE: endpoint('PUT', byId('/roles/permissions')),
    /** PATCH `{ status }` */
    STATUS: endpoint('PATCH', (id: string | number) => `${byId('/roles/permissions')(id)}/status`)
  },
  /** Users holding a role (backend UserRoles, managed through the role; users are identified by email). */
  /**
   * User Roles (backend UserRoleAssignmentsController, `/api/roles/users`): one row per user with all their roles.
   * No delete: a role is taken away by setting the user's roles without it (SET_ROLES).
   */
  USER_ROLE_ASSIGNMENTS: {
    /** GET `?page&pageSize(<=100)&search&roleId&hasRoles`; `filter=true` adds `availableFilters`. */
    LIST: endpoint('GET', '/roles/users'),
    GET: endpoint('GET', byId('/roles/users')),
    /** POST `{ userId | ssoId | email, roleId }`: one more role; answers the user's row. */
    ASSIGN: endpoint('POST', '/roles/users'),
    /** PUT `{ roleIds }` on `/roles/users/{userId}/roles`: the user's full set of roles; answers the user's row. */
    SET_ROLES: endpoint('PUT', (userId: string | number) => `${byId('/roles/users')(userId)}/roles`)
  },
  ROLE_USERS: {
    /** GET /roles/{roleId}/users */
    LIST: endpoint('GET', (roleId: string | number) => `/roles/${encodeURIComponent(String(roleId))}/users`),
    /** POST /roles/{roleId}/users `{ email }` */
    ASSIGN: endpoint('POST', (roleId: string | number) => `/roles/${encodeURIComponent(String(roleId))}/users`),
    /** DELETE /roles/{roleId}/users/{email}; call with the id `${roleId}/${email}`. */
    REVOKE: endpoint('DELETE', (key: string | number) => {
      const value = String(key);
      const slash = value.indexOf('/');
      return `/roles/${encodeURIComponent(value.slice(0, slash))}/users/${encodeURIComponent(value.slice(slash + 1))}`;
    })
  },
  /** Every backend table a permission can be granted on: `{ id, tableName, description, tableCategoryId }`. */
  TABLE_LIST: {
    LIST: endpoint('GET', '/tablelist')
  },
  REMARK_MASTERS: master('/master/remarks'),
  GRADING_MASTERS: master('/master/gradings'),

  // Administration
  TWO_STEP_VERIFICATION: crud('/admin/two-step-verification'),

  // File uploads & downloads
  FILES: {
    DOWNLOAD: endpoint('GET', (id: string | number) => `/files/${encodeURIComponent(String(id))}/download`)
  }
} satisfies Record<string, Record<string, EndpointDef>>;

export type ApiDataKey = keyof typeof API_ENDPOINTS;

/** Base URL of the API without a trailing slash. */
export function apiBaseUrl(): string {
  return environment.apiUrl.replace(/\/+$/, '');
}

/** Resolves full API URL with environment base URL. */
export function buildApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${apiBaseUrl()}${cleanPath}`;
}

/** Resolves a URL (relative or absolute) against the page origin, or null when it is not a valid URL. */
function resolveUrl(url: string): URL | null {
  const origin =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'http://localhost';
  try {
    return new URL(url, `${origin}/`);
  } catch {
    return null;
  }
}

/**
 * True when the URL points at our backend API, in any form: `/api/x`, `api/x`, `http://<this host>/api/x`, or the
 * absolute `environment.apiUrl`; the path is compared case-insensitively. API-only headers are added to these.
 */
export function isApiUrl(url: string): boolean {
  const target = resolveUrl(url);
  const base = resolveUrl(apiBaseUrl());
  if (!target || !base) return false;
  if (target.origin.toLowerCase() !== base.origin.toLowerCase()) return false;
  const basePath = base.pathname.replace(/\/+$/, '').toLowerCase();
  const path = target.pathname.toLowerCase();
  return basePath === '' || path === basePath || path.startsWith(`${basePath}/`);
}

/**
 * The headers the backend requires on every API request (`x-client`, `x-api-key`). The HTTP interceptor adds them to
 * every HttpClient call; code that cannot use HttpClient (a `fetch` for a file) must pass these itself.
 */
export function apiClientHeaders(): Record<string, string> {
  const { clientId, apiKey } = environment.api;
  const headers: Record<string, string> = {};
  if (clientId) headers['x-client'] = clientId;
  if (apiKey) headers['x-api-key'] = apiKey;
  return headers;
}

/** Resolves dynamic endpoint URL from string or callback function. */
export function resolveEndpointUrl(urlOrFn: EndpointUrlResolver, id?: string | number): string {
  if (typeof urlOrFn === 'function') {
    if (id === undefined) {
      throw new Error('ID is required to resolve parameterized endpoint URL');
    }
    return urlOrFn(id);
  }
  return urlOrFn;
}

/** The EndpointDef for a dataKey and CRUD action, or null when the resource has no such endpoint. */
export function getEndpointForDataKey(
  dataKey: string,
  action: CrudAction = 'LIST',
  _id?: string | number
): EndpointDef | null {
  const resource = (API_ENDPOINTS as Record<string, Record<string, EndpointDef> | undefined>)[dataKey];
  if (!resource) return null;
  return resource[action] || null;
}
