import type { RoleTablePermission, UserRoleMasterItem } from '../../core/models/admin-masters.model';
import { humanizeTableName } from '../../core/permissions/permitted-tables.util';

export interface FilterChoice {
  value: string;
  label: string;
}

/** One row of the Role Permissions table: a role's grant on one backend table. */
export interface PermissionRow extends RoleTablePermission {
  /** Unique row key: `${roleId}/${tableName}`. */
  key: string;
  sNo: number;
  roleName: string;
  tableLabel: string;
}

/** A backend table a permission can be granted on (GET /api/tablelist). */
export interface GrantableTable {
  tableName: string;
  label: string;
  description: string;
}

/** Every role's table permissions as table rows, ordered by role then table, numbered from 1. */
export function toPermissionRows(roles: readonly UserRoleMasterItem[]): PermissionRow[] {
  const rows: PermissionRow[] = [];
  for (const role of roles) {
    const roleId = Number(role.id);
    const perms = [...(role.tablePermissions ?? [])].sort((a, b) => a.tableName.localeCompare(b.tableName));
    for (const perm of perms) {
      rows.push({
        ...perm,
        roleId: perm.roleId || roleId,
        key: `${perm.roleId || roleId}/${perm.tableName}`,
        sNo: 0,
        roleName: role.roleTypeName,
        tableLabel: humanizeTableName(perm.tableName)
      });
    }
  }
  return rows.map((row, i) => ({ ...row, sNo: i + 1 }));
}

/** The GET /api/tablelist response as grantable tables (array, or wrapped in `{ data }`), sorted by label. */
export function toGrantableTables(response: unknown): GrantableTable[] {
  const root = response && typeof response === 'object' ? (response as Record<string, unknown>) : {};
  const list = Array.isArray(response) ? response : Array.isArray(root['data']) ? (root['data'] as unknown[]) : [];
  const seen = new Set<string>();
  const tables: GrantableTable[] = [];
  for (const item of list) {
    const raw = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const name = String(raw['tableName'] ?? raw['table_name'] ?? '').trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    tables.push({ tableName: name, label: humanizeTableName(name), description: String(raw['description'] ?? '').trim() });
  }
  return tables.sort((a, b) => a.label.localeCompare(b.label));
}

/** A choice of a backend filter or form field: `{ label, value }` (roleId) or a plain string (tableName). */
export interface FilterChoice {
  value: string;
  label: string;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** The rows of a GET /api/roles/permissions page (`{ items, totalPages }`, camel or Pascal case, or a bare array). */
export function pagedItems(response: unknown): { items: unknown[]; totalPages: number } {
  if (Array.isArray(response)) return { items: response, totalPages: 1 };
  const root = asRecord(response);
  const body = root['items'] ?? root['Items'] ? root : asRecord(root['data']);
  const items = (body['items'] ?? body['Items']) as unknown;
  const pages = Number(body['totalPages'] ?? body['TotalPages'] ?? 1);
  return { items: Array.isArray(items) ? items : [], totalPages: Number.isFinite(pages) && pages > 0 ? pages : 1 };
}

/** The options of one of the list's `availableFilters` (GET /api/roles/permissions?filter=true), by key. */
export function filterChoices(response: unknown, key: string): FilterChoice[] {
  const root = asRecord(response);
  const filters = (root['availableFilters'] ?? root['AvailableFilters'] ?? asRecord(root['data'])['availableFilters']) as unknown;
  if (!Array.isArray(filters)) return [];
  const filter = filters.map(asRecord).find(f => String(f['key'] ?? '').toLowerCase() === key.toLowerCase());
  const options = filter?.['options'];
  if (!Array.isArray(options)) return [];
  return options
    .map(o => {
      if (typeof o === 'string') return { value: o, label: o };
      const r = asRecord(o);
      const value = r['value'] ?? r['id'];
      return { value: value == null ? '' : String(value), label: String(r['label'] ?? r['name'] ?? value ?? '') };
    })
    .filter(o => o.value !== '');
}

/** RolePermissionDetailDto rows as table rows of the Role Permissions screen. */
export function toGrantRows(items: readonly unknown[], toPermission: (item: unknown) => RoleTablePermission): PermissionRow[] {
  return items
    .map(item => {
      const perm = toPermission(item);
      return {
        ...perm,
        key: `${perm.roleId}/${perm.tableName}`,
        sNo: 0,
        roleName: String(asRecord(item)['roleName'] ?? ''),
        tableLabel: humanizeTableName(perm.tableName)
      };
    })
    .filter(row => !!row.tableName)
    .sort((a, b) => a.tableLabel.localeCompare(b.tableLabel))
    .map((row, i) => ({ ...row, sNo: i + 1 }));
}

/**
 * One page of GET /api/roles/permissions as table rows, in the backend's order (newest change first),
 * numbered on from the rows of the pages before it (`start`).
 */
export function toPageRows(items: readonly unknown[], toPermission: (item: unknown) => RoleTablePermission, start = 0): PermissionRow[] {
  return items
    .map(item => {
      const perm = toPermission(item);
      return {
        ...perm,
        key: `${perm.roleId}/${perm.tableName}`,
        sNo: 0,
        roleName: String(asRecord(item)['roleName'] ?? ''),
        tableLabel: humanizeTableName(perm.tableName)
      };
    })
    .filter(row => !!row.tableName)
    .map((row, i) => ({ ...row, sNo: start + i + 1 }));
}

/** One table of the chosen process; `granted` is null when no role is chosen. */
export interface ProcessHelpTable {
  tableId: number;
  tableName: string;
  label: string;
  description: string;
  granted: boolean | null;
}

/** The `process` block of GET /api/roles/permissions?processId= (a Process Description Master as help). */
export interface ProcessHelp {
  id: number;
  processName: string;
  description: string;
  tables: ProcessHelpTable[];
  /** Tables the chosen role still needs a permission on (table names, as the backend stores them). */
  missingTables: string[];
  nextStep: string;
}

/** The process help in a GET /api/roles/permissions answer, or null when there is none (no processId sent). */
export function processHelpOf(response: unknown): ProcessHelp | null {
  const root = asRecord(response);
  const raw = asRecord(root['process'] ?? root['Process'] ?? asRecord(root['data'])['process']);
  const id = Number(raw['id']);
  if (!Number.isFinite(id) || id <= 0) return null;
  const tables = (Array.isArray(raw['tables']) ? raw['tables'] : []).map(asRecord).map(t => {
    const tableName = String(t['tableName'] ?? '');
    return {
      tableId: Number(t['tableId'] ?? 0),
      tableName,
      label: humanizeTableName(tableName),
      description: String(t['description'] ?? ''),
      granted: typeof t['granted'] === 'boolean' ? t['granted'] : null
    };
  });
  return {
    id,
    processName: String(raw['processName'] ?? ''),
    description: String(raw['description'] ?? '').trim(),
    tables,
    missingTables: Array.isArray(raw['missingTables']) ? raw['missingTables'].map(String) : [],
    nextStep: String(raw['nextStep'] ?? '')
  };
}

/** The paging numbers of a GET /api/roles/permissions page (`page`, `pageSize`, `totalCount`). */
export function pageInfo(response: unknown, fallbackPage = 1, fallbackSize = 10): { page: number; pageSize: number; totalCount: number } {
  const root = asRecord(response);
  const body = root['items'] ?? root['Items'] ? root : asRecord(root['data']);
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const items = (body['items'] ?? body['Items']) as unknown;
  return {
    page: n(body['page'] ?? body['Page'], fallbackPage),
    pageSize: n(body['pageSize'] ?? body['PageSize'], fallbackSize),
    totalCount: n(body['totalCount'] ?? body['TotalCount'], Array.isArray(items) ? items.length : 0)
  };
}

/** Characters a menu name may use; the backend (PermissionMethodRules.NormalizeMenuName) applies the same rule. */
const MENU_NAME_ALLOWED = /^[\p{L}\p{M}\p{N} &()\-/.,':’]+$/u;

/** A menu name as typed: spaces tidied, null when blank, or `{ error }` when it has characters a name cannot have. */
export function cleanMenuName(value: string, maxLength = 150): { name: string | null } | { error: string } {
  const name = value.replace(/\s+/g, ' ').trim();
  if (!name) return { name: null };
  if (name.length > maxLength) return { error: `A menu name can be at most ${maxLength} characters.` };
  if (!MENU_NAME_ALLOWED.test(name)) return { error: "A menu name can use only letters, digits, spaces and & ( ) - / . , ' :" };
  return { name };
}

/** Body of POST / PUT /api/roles/permissions (POST also sends roleId and tableName). */
export function toRolePermissionBody(p: Pick<RoleTablePermission, 'status' | 'get' | 'post' | 'put' | 'enableInMenu' | 'menuCallingName'>): Record<string, unknown> {
  const menuName = p.menuCallingName?.trim();
  return {
    status: p.status,
    methodAllowGet: !!p.get,
    methodAllowPost: !!p.post,
    methodAllowPut: !!p.put,
    enableInMenu: p.enableInMenu,
    menuCallingName: menuName || null
  };
}

/** Rows matching the role filter ('all' or a role id) and the search text (role, table or menu name). */
export function filterPermissionRows(rows: readonly PermissionRow[], roleFilter: string, query: string): PermissionRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(row => {
    if (roleFilter !== 'all' && String(row.roleId) !== roleFilter) return false;
    if (!q) return true;
    return [row.roleName, row.tableName, row.tableLabel, row.menuCallingName ?? ''].some(v => v.toLowerCase().includes(q));
  });
}
