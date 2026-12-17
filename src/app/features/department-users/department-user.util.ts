/**
 * Department users (backend `/api/department-users`, tables DepartmentUsers + DepartmentOicDetails): the shapes the
 * page shows, read from the backend answers, and the OIC form's own checks (the same rules the backend applies).
 */

/** A linked record as the backend sends it: `{ id, name }`. */
export interface RefItem {
  id: number;
  name: string;
}

/** What Rajasthan SSO said about a person not in ISMS yet (looked up with the admin's own SSO session). */
export type SsoStatus = 'Found' | 'NotFound' | 'NoSession' | 'SessionExpired' | 'NotConfigured' | 'Unavailable';

/** The view-only Rajasthan SSO details of a person. */
export interface SsoProfile {
  ssoId: string;
  name: string;
  designation: string;
  department: string;
  employeeNumber: string;
  userType: string;
  officialEmail: string;
  personalEmail: string;
  mobile: string;
  gender: string;
  city: string;
  state: string;
}

/** Active | Inactive | Pending (added before the person's first sign-in; becomes active then). */
export type DepartmentUserStatus = 'Active' | 'Inactive' | 'Pending';

/**
 * Section 1: the person with the SSO ID. `exists` = they have signed in to ISMS (a portal user); when not, they can still
 * be added with a role and become active on their first sign-in. `assignableRoles`: the roles the Add can give.
 */
export interface UserLookup {
  exists: boolean;
  userId: number | null;
  ssoId: string;
  name: string;
  email: string;
  mobile: string;
  designation: string;
  department: string;
  roles: string[];
  departmentUserId: number | null;
  departmentUserActive: boolean | null;
  departmentUserStatus: DepartmentUserStatus | null;
  departmentUserRole: RefItem | null;
  assignableRoles: RefItem[];
  /** Not in ISMS yet: what Rajasthan SSO said, its message, and the details it gave. */
  ssoStatus: SsoStatus | null;
  ssoMessage: string;
  ssoProfile: SsoProfile | null;
  /** False when Rajasthan SSO says the SSO ID does not exist. */
  canAdd: boolean;
}

/** A row of the department users list. */
export interface DepartmentUserRow {
  sNo: number;
  id: number;
  userId: number | null;
  ssoId: string;
  name: string;
  email: string;
  mobile: string;
  roles: string[];
  oicCount: number;
  activeOicCount: number;
  schemes: RefItem[];
  districts: RefItem[];
  isActive: boolean;
  status: DepartmentUserStatus;
  /** The role given with the record (on first sign-in for a pending one). */
  role: RefItem | null;
  createdAt: string;
  updatedAt: string;
}

/** Section 2: one OIC mapping. */
export interface OicDetail {
  id: number;
  departmentUserId: number;
  designation: RefItem | null;
  oicName: string;
  /** Office contact for this charge (the personal mobile / email come from SSO). */
  officeMobile: string;
  officeEmail: string;
  office: string;
  scheme: RefItem | null;
  state: RefItem | null;
  district: RefItem | null;
  block: RefItem | null;
  isActive: boolean;
  updatedAt: string;
  lastModifiedBy: RefItem | null;
}

export interface DepartmentUserDetail {
  id: number;
  userId: number | null;
  ssoId: string;
  name: string;
  email: string;
  mobile: string;
  roles: string[];
  isActive: boolean;
  status: DepartmentUserStatus;
  role: RefItem | null;
  activatedAt: string;
  oicDetails: OicDetail[];
}

/** The OIC form's dropdowns (GET oic/form): districts carry their state, blocks their district. */
export interface OicFormOptions {
  designations: RefItem[];
  schemes: RefItem[];
  states: RefItem[];
  districts: (RefItem & { stateId: number | null })[];
  blocks: (RefItem & { districtId: number })[];
}

/** The OIC form's values (dropdown values are ids as text, '' for none). */
export interface OicFormValues {
  designationId: string;
  oicName: string;
  officeMobile: string;
  officeEmail: string;
  office: string;
  schemeId: string;
  stateId: string;
  districtId: string;
  blockId: string;
  isActive: boolean;
}

export type OicFormErrors = Partial<Record<keyof OicFormValues, string>>;

/** SSO IDs: letters, digits, dot, underscore, hyphen (as Rajasthan SSO issues them). */
export const SSO_ID_PATTERN = /^[A-Za-z0-9._-]{3,100}$/;
const MOBILE_PATTERN = /^[6-9][0-9]{9}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

type Raw = Record<string, unknown>;
const rec = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const body = (res: unknown): Raw => {
  const root = rec(res);
  return root['data'] && typeof root['data'] === 'object' && !Array.isArray(root['data']) ? rec(root['data']) : root;
};

export function toRef(v: unknown): RefItem | null {
  const r = rec(v);
  const id = num(r['id']);
  return Number.isFinite(id) && id > 0 ? { id, name: text(r['name']) || `#${id}` } : null;
}
const refs = (v: unknown): RefItem[] => list(v).map(toRef).filter((x): x is RefItem => !!x);
const optId = (v: unknown): number | null => {
  const n = num(v);
  return v != null && Number.isFinite(n) && n > 0 ? n : null;
};

/** The backend status, or what the fields say (no portal user yet = Pending). */
export function toStatus(v: unknown, userId: number | null, isActive: boolean): DepartmentUserStatus {
  const s = text(v).toLowerCase();
  if (s === 'pending' || s === 'active' || s === 'inactive') return (s.charAt(0).toUpperCase() + s.slice(1)) as DepartmentUserStatus;
  return userId == null ? 'Pending' : isActive ? 'Active' : 'Inactive';
}

/** Badge colour of a status. */
export function statusVariant(status: DepartmentUserStatus): 'success' | 'warning' | 'neutral' {
  return status === 'Active' ? 'success' : status === 'Pending' ? 'warning' : 'neutral';
}

/** What section 1 offers for a looked-up SSO ID. */
export type LookupAction = 'open' | 'add-existing' | 'add-pending';
export type LookupActionOrNone = LookupAction | 'none';
export function lookupAction(u: UserLookup): LookupActionOrNone {
  if (u.departmentUserId) return 'open';
  if (!u.canAdd) return 'none';
  return u.exists ? 'add-existing' : 'add-pending';
}

/** The POST body: a role is required for a person not in ISMS yet, optional otherwise. */
export function toCreateRequest(u: UserLookup, roleId: string): { ssoId: string; roleId: number | null; isActive: boolean } | { error: string } {
  const role = optId(roleId);
  if (!u.exists && !role) return { error: 'Choose the role: they get it and become active on their first sign-in.' };
  return { ssoId: u.ssoId, roleId: role, isActive: true };
}

export function toUserLookup(res: unknown): UserLookup {
  const r = body(res);
  const deptId = num(r['departmentUserId']);
  const userId = optId(r['userId']);
  const active = typeof r['departmentUserActive'] === 'boolean' ? (r['departmentUserActive'] as boolean) : null;
  const hasDept = Number.isFinite(deptId) && deptId > 0;
  return {
    exists: r['exists'] === undefined ? userId != null : r['exists'] === true,
    userId,
    ssoId: text(r['ssoid'] ?? r['ssoId'] ?? r['SSOID']),
    name: text(r['name']),
    email: text(r['email']),
    mobile: text(r['mobile']),
    designation: text(r['designation']),
    department: text(r['department']),
    roles: list(r['roles']).map(text).filter(Boolean),
    departmentUserId: hasDept ? deptId : null,
    departmentUserActive: active,
    departmentUserStatus: hasDept ? toStatus(r['departmentUserStatus'], userId, active ?? false) : null,
    departmentUserRole: toRef(r['departmentUserRole']),
    assignableRoles: refs(r['assignableRoles']),
    ssoStatus: toSsoStatus(r['ssoStatus']),
    ssoMessage: text(r['ssoMessage']),
    ssoProfile: toSsoProfile(r['ssoProfile']),
    canAdd: r['canAdd'] !== false
  };
}

const SSO_STATUSES: SsoStatus[] = ['Found', 'NotFound', 'NoSession', 'SessionExpired', 'NotConfigured', 'Unavailable'];
function toSsoStatus(v: unknown): SsoStatus | null {
  const s = text(v).toLowerCase();
  return SSO_STATUSES.find(x => x.toLowerCase() === s) ?? null;
}

export function toSsoProfile(v: unknown): SsoProfile | null {
  if (!v || typeof v !== 'object') return null;
  const r = rec(v);
  return {
    ssoId: text(r['ssoid'] ?? r['ssoId'] ?? r['SSOID']),
    name: text(r['name']),
    designation: text(r['designation']),
    department: text(r['department']),
    employeeNumber: text(r['employeeNumber']),
    userType: text(r['userType']),
    officialEmail: text(r['officialEmail']),
    personalEmail: text(r['personalEmail']),
    mobile: text(r['mobile']),
    gender: text(r['gender']),
    city: text(r['city']),
    state: text(r['state'])
  };
}

/** How the screen shows the SSO answer: details, a stop (no such SSO ID) or a warning (could not check). */
export function ssoView(u: UserLookup): 'details' | 'not-found' | 'warning' | null {
  if (u.exists || !u.ssoStatus) return null;
  if (u.ssoStatus === 'Found') return 'details';
  return u.ssoStatus === 'NotFound' ? 'not-found' : 'warning';
}

export function toDepartmentUserRow(raw: unknown, index: number): DepartmentUserRow {
  const r = rec(raw);
  const userId = optId(r['userId']);
  const isActive = r['isActive'] !== false;
  return {
    sNo: index + 1,
    id: num(r['id']),
    userId,
    ssoId: text(r['ssoid'] ?? r['ssoId'] ?? r['SSOID']),
    name: text(r['name']),
    email: text(r['email']),
    mobile: text(r['mobile']),
    roles: list(r['roles']).map(text).filter(Boolean),
    oicCount: num(r['oicCount']) || 0,
    activeOicCount: num(r['activeOicCount']) || 0,
    schemes: refs(r['schemes']),
    districts: refs(r['districts']),
    isActive,
    status: toStatus(r['status'], userId, isActive),
    role: toRef(r['role']),
    createdAt: text(r['createdAt']),
    updatedAt: text(r['updatedAt'])
  };
}

export function toOicDetail(raw: unknown): OicDetail {
  const r = body(raw);
  return {
    id: num(r['id']),
    departmentUserId: num(r['departmentUserId']),
    designation: toRef(r['designation']),
    oicName: text(r['oicName']),
    officeMobile: text(r['officeMobile']),
    officeEmail: text(r['officeEmail']),
    office: text(r['office']),
    scheme: toRef(r['scheme']),
    state: toRef(r['state']),
    district: toRef(r['district']),
    block: toRef(r['block']),
    isActive: r['isActive'] !== false,
    updatedAt: text(r['updatedAt'] ?? r['createdAt']),
    lastModifiedBy: toRef(r['lastModifiedBy'] ?? r['createdBy'])
  };
}

export function toDepartmentUserDetail(res: unknown): DepartmentUserDetail {
  const r = body(res);
  const userId = optId(r['userId']);
  const isActive = r['isActive'] !== false;
  return {
    id: num(r['id']),
    userId,
    ssoId: text(r['ssoid'] ?? r['ssoId'] ?? r['SSOID']),
    name: text(r['name']),
    email: text(r['email']),
    mobile: text(r['mobile']),
    roles: list(r['roles']).map(text).filter(Boolean),
    isActive,
    status: toStatus(r['status'], userId, isActive),
    role: toRef(r['role']),
    activatedAt: text(r['activatedAt']),
    oicDetails: list(r['oicDetails']).map(toOicDetail)
  };
}

/** The detail as a list row (the list shows the saved user without reading the list again). */
export function detailToRow(d: DepartmentUserDetail, sNo: number): DepartmentUserRow {
  const active = d.oicDetails.filter(o => o.isActive);
  const unique = (items: (RefItem | null)[]) =>
    [...new Map(items.filter((x): x is RefItem => !!x).map(x => [x.id, x])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    sNo,
    id: d.id,
    userId: d.userId,
    ssoId: d.ssoId,
    name: d.name,
    email: d.email,
    mobile: d.mobile,
    roles: d.roles,
    oicCount: d.oicDetails.length,
    activeOicCount: active.length,
    schemes: unique(active.map(o => o.scheme)),
    districts: unique(active.map(o => o.district)),
    isActive: d.isActive,
    status: d.status,
    role: d.role,
    createdAt: '',
    updatedAt: ''
  };
}

export function toOicFormOptions(res: unknown): OicFormOptions {
  const r = body(res);
  return {
    designations: refs(r['designations']),
    schemes: refs(r['schemes']),
    states: refs(r['states']),
    districts: list(r['districts'])
      .map(d => ({ ref: toRef(d), stateId: rec(d)['stateId'] }))
      .filter(d => !!d.ref)
      .map(d => ({ ...d.ref!, stateId: d.stateId == null ? null : num(d.stateId) })),
    blocks: list(r['blocks'])
      .map(b => ({ ref: toRef(b), districtId: num(rec(b)['districtId']) }))
      .filter(b => !!b.ref && Number.isFinite(b.districtId))
      .map(b => ({ ...b.ref!, districtId: b.districtId }))
  };
}

/** The districts of a state (every district when no state is chosen). */
export function districtsOf(options: OicFormOptions, stateId: string): RefItem[] {
  const id = Number(stateId);
  return id ? options.districts.filter(d => d.stateId === id) : options.districts;
}

/** The blocks of a district (none until a district is chosen). */
export function blocksOf(options: OicFormOptions, districtId: string): RefItem[] {
  const id = Number(districtId);
  return id ? options.blocks.filter(b => b.districtId === id) : [];
}

export function emptyOicForm(name = ''): OicFormValues {
  return { designationId: '', oicName: name, officeMobile: '', officeEmail: '', office: '', schemeId: '', stateId: '', districtId: '', blockId: '', isActive: true };
}

export function oicFormFrom(o: OicDetail): OicFormValues {
  const id = (r: RefItem | null) => (r ? String(r.id) : '');
  return {
    designationId: id(o.designation),
    oicName: o.oicName,
    officeMobile: o.officeMobile,
    officeEmail: o.officeEmail,
    office: o.office,
    schemeId: id(o.scheme),
    stateId: id(o.state),
    districtId: id(o.district),
    blockId: id(o.block),
    isActive: o.isActive
  };
}

/** The same checks as the backend, shown before sending. */
export function oicFormErrors(v: OicFormValues): OicFormErrors {
  const errors: OicFormErrors = {};
  const name = v.oicName.trim();
  if (!name) errors.oicName = 'OIC name is required.';
  else if (name.length > 150) errors.oicName = 'OIC name cannot exceed 150 characters.';
  if (v.officeMobile.trim() && !MOBILE_PATTERN.test(v.officeMobile.trim()))
    errors.officeMobile = 'Enter a 10-digit office mobile number starting with 6, 7, 8 or 9.';
  if (v.officeEmail.trim() && !EMAIL_PATTERN.test(v.officeEmail.trim())) errors.officeEmail = 'Enter a valid office email address.';
  if (v.office.trim().length > 300) errors.office = 'Office cannot exceed 300 characters.';
  if (!v.schemeId && !v.stateId && !v.districtId && !v.blockId)
    errors.schemeId = 'Select what the officer is in charge of: a scheme, a state, a district or a block.';
  return errors;
}

export function toOicRequest(v: OicFormValues): Record<string, unknown> {
  const id = (s: string) => (s ? Number(s) : null);
  const opt = (s: string) => s.trim() || null;
  return {
    designationId: id(v.designationId),
    oicName: v.oicName.trim(),
    officeMobile: opt(v.officeMobile),
    officeEmail: opt(v.officeEmail),
    office: opt(v.office),
    schemeId: id(v.schemeId),
    stateId: id(v.stateId),
    districtId: id(v.districtId),
    blockId: id(v.blockId),
    isActive: v.isActive
  };
}

/** "Jaipur / Sanganer", "Rajasthan", or "-": what the officer's charge covers. */
export function locationText(o: Pick<OicDetail, 'state' | 'district' | 'block'>): string {
  if (o.block) return `${o.district?.name ?? ''} / ${o.block.name}`.replace(/^ \/ /, '');
  if (o.district) return o.district.name;
  return o.state?.name ?? '-';
}

/** Replaces a mapping in the list (or adds a new one first). */
export function upsertOic(list: OicDetail[], saved: OicDetail): OicDetail[] {
  return list.some(o => o.id === saved.id) ? list.map(o => (o.id === saved.id ? saved : o)) : [saved, ...list];
}
