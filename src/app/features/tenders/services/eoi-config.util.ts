import { AnnexureMasterItem, DocMasterItem, DynamicFormField, SchemeMasterItem } from '../../../core/models/admin-masters.model';
import { ApiError, ApiFieldError } from '../../../core/http/api-error';
import { formatInr } from '../../../shared/utils/formatters.util';
import { CommitteeAdmin, EoiAttachment, EoiDocumentItem, EoiFormData, SchemeTenderItem } from '../tenders.models';
import { parseFeeNumber, toInputDate } from '../tenders-page/tenders-page.util';
import { publishedInfoText } from '../tenders-page/publish-fields.util';
import {
  EoiAttachmentDto,
  EoiDetail,
  EoiDocumentOption,
  EoiOpenNoticeDetail,
  EoiRequiredDocument,
  EoiFormOptions,
  EoiListItem,
  EoiOpenNotice,
  EoiRequiredDocumentInput,
  EoiSaveRequest,
  EoiUser
} from './eoi-config.model';

/*
 * Pure mappers between the backend's EOI Configuration API and the screen models the Active Schemes page and the
 * Configure EOI form already use (SchemeTenderItem, EoiFormData). The backend checks every save.
 */

/** Category the backend gives annexures linked from Annexure Master. */

/**
 * A category as text. The backend sends a name ("General"); an object ({ name / title / code }) or a list is turned
 * into its name(s) instead of showing "[object Object]" in a table.
 */
export function labelText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(labelText).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    for (const key of ['name', 'title', 'categoryName', 'label', 'code']) {
      if (typeof o[key] === 'string' && (o[key] as string).trim()) return (o[key] as string).trim();
    }
  }
  return '';
}

export const ANNEXURE_CATEGORY = 'Annexure';

/** yyyy-MM-dd (or ISO date-time) -> dd/MM/yyyy, the list's date format. */
export function toDisplayDay(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Any date the form holds (yyyy-MM-dd or dd/MM/yyyy) -> yyyy-MM-dd, or null when empty / unreadable. */
export function toIsoDay(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const converted = toInputDate(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(converted) ? converted : null;
}

const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) || undefined : undefined);

function toStatus(status: string): SchemeTenderItem['status'] {
  return (['Open', 'Closed', 'Draft', 'Scheduled'] as const).find(s => s.toLowerCase() === status?.toLowerCase()) ?? 'Open';
}

/** One row of the Active Schemes list. `id` is the backend EOI id. */
/** Attachment kind of the office order constituting an EOI's committee (internal, not on the edit form). */
export const COMMITTEE_ORDER = 'CommitteeOrder';

export function listItemToScheme(item: EoiListItem): SchemeTenderItem {
  return {
    id: String(item.id),
    sNo: item.sNo,
    refNo: item.refNo,
    schemeName: item.schemeName,
    schemeCategory: labelText(item.schemeCategory),
    eoiCategory: labelText(item.eoiCategory),
    eoiDescription: '',
    datePublished: toDisplayDay(item.publishedDate),
    closingDate: toDisplayDay(item.closingDate),
    status: toStatus(item.status),
    isActive: item.isActive,
    isFrozen: item.isFrozen,
    isEditable: item.isEditable,
    editDisabledReason: item.editDisabledReason,
    committeeCount: item.committeeCount,
    canCreateCommittee: !!item.canCreateCommittee,
    committeeDisabledReason: item.committeeDisabledReason ?? null,
    requiresCorrigendum: !!item.requiresCorrigendum,
    createdAt: time(item.createdAt),
    isNew: !!item.isNew,
    ...(item.actions ? { actions: item.actions } : {})
  };
}

/** Status filter choices of the Active EOI list: "All Status" first, then the backend's (with counts). */
export function statusChoicesFrom(filters: { key: string; choices?: { value: string; label: string }[] }[] | null): { value: string; label: string }[] {
  const status = filters?.find(f => f.key === 'status');
  return [{ value: 'ALL', label: 'All Status' }, ...(status?.choices ?? [])];
}

/** The list query of the Active EOI screen: page, search, status and the backend filters (empty / "ALL" left out). */
export function eoiListParams(
  page: number,
  pageSize: number,
  search: string,
  status: string,
  filters: Record<string, string>,
  askFilters: boolean
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = { page, pageSize };
  if (search.trim()) params['search'] = search.trim();
  if (status && status.toUpperCase() !== 'ALL') params['status'] = status;
  for (const [key, value] of Object.entries(filters)) {
    if (key !== 'status' && value && value.toUpperCase() !== 'ALL') params[key] = value;
  }
  if (askFilters) params['filter'] = true;
  return params;
}

const userName = (u: EoiUser) => u.name || u.ssoid;

/** A full EOI as the detail view and the edit form read it. */
/** The EOI's required documents, annexures and published files, as the detail view lists them. */
export function documentFields(
  requiredDocuments: EoiRequiredDocument[] | null | undefined,
  attachments: EoiAttachmentDto[] | null | undefined
): Pick<SchemeTenderItem, 'requiredDocs' | 'annexures' | 'attachedDocs'> {
  const docs = [...(requiredDocuments ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const isAnnexure = (d: EoiRequiredDocument) =>
    !!d.annexureMasterId || (d.category ?? '').toLowerCase() === ANNEXURE_CATEGORY.toLowerCase();
  return {
    requiredDocs: docs.filter(d => !isAnnexure(d)).map(d => d.name),
    annexures: docs.filter(isAnnexure).map(d => d.name),
    attachedDocs: (attachments ?? []).map((a, i): EoiDocumentItem => ({ sNo: i + 1, name: a.title, size: formatBytes(a.sizeBytes) }))
  };
}

/** An open EOI as an applicant (TP / User) sees it: GET /eoi/apply/notices/{id}. */
export function noticeDetailToScheme(detail: EoiOpenNoticeDetail): SchemeTenderItem {
  return {
    ...noticeToScheme(detail.notice, 0),
    ...documentFields(detail.requiredDocuments, detail.attachments),
    publishedInfo: (detail.publishedInfo ?? []).map(i => ({ label: i.label, value: publishedInfoText(i) })).filter(i => !!i.value),
    requiredFields: (detail.customFields ?? []).map(f => ({ label: f.label, mandatory: !!f.mandatory }))
  };
}

/** The Uploading Details fields applicants fill in (file / photo fields are not collected yet). */
export function requiredFieldsOf(fields: readonly DynamicFormField[] | null | undefined): { label: string; mandatory: boolean }[] {
  return (fields ?? [])
    .filter(f => !['file', 'photo', 'heading', 'divider'].includes(String(f.type ?? '').toLowerCase()) && !!f.label?.trim())
    .map(f => ({ label: f.label.trim(), mandatory: !!f.mandatory }));
}

/** The Publish Details fields that have a value, as the EOI shows them (the admin's own view of the EOI). */
export function publishedInfoOf(fields: readonly DynamicFormField[] | null | undefined): { label: string; value: string }[] {
  return (fields ?? []).flatMap(f => {
    const type = String(f.type ?? 'text').toLowerCase();
    if (type === 'file' || type === 'photo') return [];
    const raw = f.value;
    const text = typeof raw === 'boolean' ? (raw ? 'Yes' : 'No') : String(raw ?? '').trim();
    const value = text ? publishedInfoText({ type, value: text }) : '';
    return value && f.label?.trim() ? [{ label: f.label.trim(), value }] : [];
  });
}

export function detailToScheme(detail: EoiDetail): SchemeTenderItem {
  return {
    id: String(detail.id),
    sNo: 0,
    refNo: detail.refNo,
    schemeName: detail.schemeName,
    schemeCategory: labelText(detail.schemeCategory),
    eoiCategory: labelText(detail.eoiCategory),
    eoiDescription: detail.description ?? '',
    datePublished: toDisplayDay(detail.publishedDate),
    closingDate: toDisplayDay(detail.closingDate),
    eoiDuration: detail.durationYears ? `${detail.durationYears} Years` : '',
    emdFee: formatInr(detail.emdFee),
    processFee: formatInr(detail.processFee),
    emdAmount: detail.emdFee,
    processFeeAmount: detail.processFee,
    isFeeExempted: detail.isFeeExempted,
    status: toStatus(detail.status),
    isActive: detail.isActive,
    isFrozen: detail.isFrozen,
    isEditable: detail.isEditable,
    editDisabledReason: detail.editDisabledReason,
    committeeCount: (detail.approver ? 1 : 0) + (detail.members?.length ?? 0),
    canCreateCommittee: !!detail.canCreateCommittee,
    committeeDisabledReason: detail.committeeDisabledReason ?? null,
    requiresCorrigendum: !!detail.requiresCorrigendum,
    ...documentFields(detail.requiredDocuments, (detail.attachments ?? []).filter(a => a.kind !== COMMITTEE_ORDER)),
    publishFields: (detail.publishFields ?? []) as DynamicFormField[],
    uploadFields: (detail.uploadFields ?? []) as DynamicFormField[],
    publishedInfo: publishedInfoOf(detail.publishFields as DynamicFormField[] | null | undefined),
    requiredFields: requiredFieldsOf(detail.uploadFields as DynamicFormField[] | null | undefined),
    // The committee dialog lists and selects people by name; saving turns the names back into SSO IDs.
    committeeApprover: detail.approver ? userName(detail.approver) : '',
    committeeMembers: (detail.members ?? []).map(userName),
    createdAt: time(detail.createdAt),
    updatedAt: time(detail.updatedAt),
    publishedAt: time(detail.publishedAt),
    createdBy: detail.createdBy
  };
}

/** An EOI open to applicants, for the /tenders list. */
export function noticeToScheme(n: EoiOpenNotice, index: number): SchemeTenderItem {
  return {
    id: String(n.id),
    sNo: n.sNo ?? index + 1,
    refNo: n.refNo,
    schemeName: n.schemeName,
    schemeCategory: labelText(n.schemeCategory),
    eoiCategory: labelText(n.eoiCategory),
    eoiDescription: n.description ?? '',
    datePublished: toDisplayDay(n.publishedDate),
    closingDate: toDisplayDay(n.closingDate),
    eoiDuration: n.durationYears ? `${n.durationYears} Years` : '',
    emdFee: formatInr(n.emdFee),
    processFee: formatInr(n.processFee),
    emdAmount: n.emdFee,
    processFeeAmount: n.processFee,
    isFeeExempted: n.isFeeExempted,
    status: toStatus(n.status ?? 'Open'),
    isActive: true,
    publishedAt: time(n.publishedDate),
    myApplicationStatus: n.myApplication?.status ?? null,
    isNew: !!n.isNew,
    ...(n.actions ? { actions: n.actions } : {})
  };
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** The edit form for a saved EOI. Saved attachments carry no file: their id is "srv-<attachmentId>". */
export function detailToForm(detail: EoiDetail): EoiFormData {
  const scheme = detailToScheme(detail);
  return {
    refNo: detail.refNo,
    scheme: detail.schemeName,
    schemeCategory: labelText(detail.schemeCategory),
    publishedDate: detail.publishedDate ?? '',
    submissionDate: detail.closingDate ?? '',
    eoiDurationValue: detail.durationYears ? String(detail.durationYears) : '',
    eoiDurationUnit: 'Years',
    eoiCategory: labelText(detail.eoiCategory),
    description: detail.description ?? '',
    financialYear: detail.financialYear ?? '',
    emdFee: formatInr(detail.emdFee),
    processFee: formatInr(detail.processFee),
    isFeeExempted: detail.isFeeExempted,
    attachments: (detail.attachments ?? [])
      .filter(a => a.kind !== 'Corrigendum' && a.kind !== COMMITTEE_ORDER)
      .map((a): EoiAttachment => ({
        id: `srv-${a.id}`,
        title: a.title,
        fileName: a.fileName,
        size: formatBytes(a.sizeBytes),
        file: new File([], a.fileName)
      })),
    documents: [...(scheme.requiredDocs ?? [])],
    annexures: [...(scheme.annexures ?? [])],
    optionalDocuments: (detail.requiredDocuments ?? []).filter(d => !d.isMandatory).map(d => d.name.trim().toLowerCase()),
    publishFields: JSON.parse(JSON.stringify(detail.publishFields ?? [])),
    uploadFields: JSON.parse(JSON.stringify(detail.uploadFields ?? [])),
    documentFiles: {},
    status: scheme.status
  };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The backend scheme for the scheme name the form holds. */
export function findScheme(options: EoiFormOptions | null, schemeName: string) {
  return options?.schemes.find(s => sameName(s.schemeName, schemeName)) ?? null;
}

function documentInputs(
  names: string[],
  masters: EoiDocumentOption[],
  link: 'docMasterId' | 'annexureMasterId',
  existing: EoiDetail | null,
  form: Pick<EoiFormData, 'optionalDocuments'>
): EoiRequiredDocumentInput[] {
  return names
    .map(n => n.trim())
    .filter(Boolean)
    .map(name => {
      const master = masters.find(m => sameName(m.name, name));
      const previous = existing?.requiredDocuments.find(d => sameName(d.name, name));
      const isMandatory = isDocumentMandatory(form, name);
      return master
        ? { id: previous?.id ?? null, [link]: master.id, isMandatory }
        : { id: previous?.id ?? null, name, category: link === 'annexureMasterId' ? ANNEXURE_CATEGORY : null, isMandatory };
    });
}

/** Whether applicants must upload this document / annexure: yes unless the admin unticked it on the EOI. */
export function isDocumentMandatory(form: Pick<EoiFormData, 'optionalDocuments'>, name: string): boolean {
  const key = (name ?? '').trim().toLowerCase();
  return !(form.optionalDocuments ?? []).includes(key);
}

/** Ticks or unticks "Mandatory" for one document / annexure (by name). */
export function setDocumentMandatory(form: Pick<EoiFormData, 'optionalDocuments'>, name: string, mandatory: boolean): void {
  const key = (name ?? '').trim().toLowerCase();
  const rest = (form.optionalDocuments ?? []).filter(n => n !== key);
  form.optionalDocuments = mandatory || !key ? rest : [...rest, key];
}

/**
 * The Scheme Categories of a scheme (its Scheme Master categories, "Rajvik, samarth"), limited to the active ones
 * the form offers when that list is known.
 */
export function schemeCategoriesOf(
  schemes: readonly Pick<SchemeMasterItem, 'schemeName' | 'schemeCategory'>[],
  schemeName: string,
  active: readonly string[] = []
): string[] {
  const scheme = schemes.find(s => sameName(s.schemeName ?? '', schemeName ?? ''));
  const own = (scheme?.schemeCategory ?? '').split(',').map(c => c.trim()).filter(Boolean);
  const unique = own.filter((c, i) => own.findIndex(o => sameName(o, c)) === i);
  if (active.length === 0) return unique;
  return unique.filter(c => active.some(a => sameName(a, c)));
}

/**
 * The Scheme Finance (Finance Master) of the form's scheme and financial year: its EMD and processing fee fill the EOI
 * form. Null when either is not chosen yet or Finance Master has none for them (the form then asks to add one).
 */
export function schemeFinanceFor(options: EoiFormOptions | null, schemeName: string, financialYear: string | null | undefined) {
  const scheme = findScheme(options, schemeName);
  const year = (financialYear ?? '').trim();
  if (!scheme || !year) return null;
  return (options?.schemeFinances ?? []).find(f => f.schemeId === scheme.id && f.financialYear === year) ?? null;
}

/**
 * The body of POST / PUT /eoi/configurations from the form: scheme and EOI category by id, ISO dates, the financial
 * year (the backend takes the EMD and processing fee from its Scheme Finance), documents and annexures linked to their
 * Doc / Annexure Master entries, and the custom fields.
 */
export function formToRequest(
  form: EoiFormData,
  options: EoiFormOptions | null,
  saveAsDraft: boolean,
  existing: EoiDetail | null = null
): EoiSaveRequest {
  const scheme = findScheme(options, form.scheme);
  const category = options?.eoiCategories.find(c => sameName(c.name, form.eoiCategory ?? ''));
  const duration = Number.parseInt(form.eoiDurationValue, 10);
  return {
    refNo: (form.refNo ?? '').trim(),
    schemeId: scheme?.id ?? null,
    schemeCategories: (form.schemeCategory ?? '').split(',').map(s => s.trim()).filter(Boolean),
    eoiCategoryId: category?.id ?? null,
    description: (form.description ?? '').trim() || null,
    publishedDate: toIsoDay(form.publishedDate),
    closingDate: toIsoDay(form.submissionDate),
    durationYears: Number.isFinite(duration) ? duration : null,
    financialYear: (form.financialYear ?? '').trim() || null,
    isFeeExempted: !!form.isFeeExempted,
    saveAsDraft,
    requiredDocuments: [
      ...documentInputs(form.documents ?? [], options?.documents ?? [], 'docMasterId', existing, form),
      ...documentInputs(form.annexures ?? [], options?.annexures ?? [], 'annexureMasterId', existing, form)
    ],
    publishFields: form.publishFields ?? [],
    uploadFields: form.uploadFields ?? []
  };
}

/** Saved attachments removed from the form (to DELETE) and new files added to it (to upload). */
export function attachmentChanges(form: EoiFormData, existing: EoiDetail | null): { removed: number[]; added: EoiAttachment[] } {
  const kept = new Set(form.attachments.filter(a => a.id.startsWith('srv-')).map(a => Number(a.id.slice(4))));
  // Corrigenda and the committee's office order are not on the edit form, so an edit never removes them.
  const removed = (existing?.attachments ?? [])
    .filter(a => a.kind !== 'Corrigendum' && a.kind !== COMMITTEE_ORDER && !kept.has(a.id))
    .map(a => a.id);
  const added = form.attachments.filter(a => !a.id.startsWith('srv-') && a.file && a.file.size > 0);
  return { removed, added };
}

/** Backend field names (refNo, schemeId, requiredDocuments[2].docMasterId ...) -> the form's field names. */
const FIELD_MAP: Record<string, string> = {
  refno: 'refNo',
  schemeid: 'scheme',
  eoicategoryid: 'eoiCategory',
  description: 'description',
  publisheddate: 'publishedDate',
  closingdate: 'submissionDate',
  durationyears: 'eoiDurationValue',
  emdfee: 'emdFee',
  processfee: 'processFee',
  requireddocuments: 'documents',
  schemecategories: 'schemeCategory',
  publishfields: 'publishFields',
  uploadfields: 'uploadFields'
};

export function mapSaveErrors(errors: ApiFieldError[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of errors) {
    const root = e.field.replace(/^\$\./, '').split(/[.[]/)[0].toLowerCase();
    const key = FIELD_MAP[root] ?? e.field;
    out[key] ??= e.message;
  }
  return out;
}

/** Scheme Master rows for the form's scheme dropdown and fee auto-fill, from the backend's options. */
export function schemeItemsFrom(options: EoiFormOptions): SchemeMasterItem[] {
  return options.schemes.map((s, i) => ({
    sNo: i + 1,
    id: String(s.id),
    schemeName: s.schemeName,
    schemeCategory: s.schemeCategory,
    categoryName: s.eoiCategory ?? '',
    status: 'Active'
  }));
}

function schemeNames(ids: number[], options: EoiFormOptions): string[] {
  if (ids.length === 0) return ['All Schemes'];
  return ids.map(id => options.schemes.find(s => s.id === id)?.schemeName).filter((n): n is string => !!n);
}

/** Doc Master rows (only those the backend offers for EOIs), with their scheme names. */
export function docItemsFrom(options: EoiFormOptions): DocMasterItem[] {
  return options.documents.map((d, i) => ({
    id: String(d.id),
    sNo: i + 1,
    docName: d.name,
    documents: d.name,
    category: d.category ?? undefined,
    schemes: schemeNames(d.schemeIds, options),
    schemeIds: d.schemeIds,
    isMandatory: d.isMandatory,
    status: 'Active'
  }));
}

export function annexureItemsFrom(options: EoiFormOptions): AnnexureMasterItem[] {
  return (options.annexures ?? []).map((a, i) => ({
    id: String(a.id),
    sNo: i + 1,
    annexureName: a.name,
    annexures: a.name,
    schemes: schemeNames(a.schemeIds, options),
    schemeIds: a.schemeIds,
    isMandatory: a.isMandatory,
    status: 'Active'
  }));
}

/** A committee candidate as the committee dialog lists it; its value is the SSO ID. */
export function toCommitteeAdmin(u: EoiUser): CommitteeAdmin {
  return { id: u.ssoid, ssoId: u.ssoid, name: userName(u), role: u.designation || u.roles.join(', ') };
}

/**
 * The dialog's people: the eligible candidates plus anyone already on the committee who is not in that list
 * (for example a user whose role was removed later), so the current selection always shows a name.
 */
export function mergeCommitteePeople(candidates: CommitteeAdmin[], current: CommitteeAdmin[]): CommitteeAdmin[] {
  const seen = new Set(candidates.map(c => c.ssoId.toLowerCase()));
  return [...candidates, ...current.filter(p => !seen.has(p.ssoId.toLowerCase()))];
}

/** The backend's reason a committee save was rejected: field messages first, then the general message. */
export function committeeErrorText(error: unknown): string {
  if (!(error instanceof ApiError)) return 'The committee could not be saved. Please try again.';
  const fields = error.fieldErrors.map(f => f.message);
  return fields.length > 0 ? Array.from(new Set(fields)).join(' ') : error.message;
}
