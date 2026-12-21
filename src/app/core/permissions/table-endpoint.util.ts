import type { PermittedTable } from './permitted-tables.model';
import { findPermittedTable, tableApiPath } from './permitted-tables.util';
import { TABLE_BASE_PATHS } from './table-base-paths';

export { TABLE_BASE_PATHS } from './table-base-paths';

/**
 * Tables served under one record of another table: the backend lists them as `<parent>/<child>` (UserRoles:
 * `/api/roles/users`), and the routes are `<parent>/{id}/<child>` (`/api/roles/{roleId}/users`). The configured
 * paths here are the fallback; the table's `apiEndpoint` gives the parent and child that are called.
 */
export const NESTED_TABLE_PATHS: Readonly<Record<string, { parent: string; child: string }>> = {
  UserRoles: { parent: '/roles', child: 'users' }
};

/** `/roles/permissions` -> `{ parent: '/roles', child: 'permissions' }`; null without a parent. */
function splitNested(apiPath: string): { parent: string; child: string } | null {
  const slash = apiPath.lastIndexOf('/');
  if (slash <= 0) return null;
  const child = apiPath.slice(slash + 1);
  return child ? { parent: apiPath.slice(0, slash), child } : null;
}

/** `/roles/5/permissions/9` for RolePermissions -> the path built on the table's `apiEndpoint`, or null. */
function rebaseNested(path: string, tables: readonly PermittedTable[]): string | null {
  for (const [tableName, { parent, child }] of Object.entries(NESTED_TABLE_PATHS)) {
    const underParent = restAfter(path, parent);
    if (!underParent) continue;
    // `/{id}/<child>` followed by '', `/...` or `?...`
    const match = /^\/([^/?]+)\/([^/?]+)(.*)$/.exec(underParent);
    if (!match || match[2].toLowerCase() !== child.toLowerCase()) continue;
    const [, id, , rest] = match;
    if (rest && !rest.startsWith('/') && !rest.startsWith('?')) continue;
    const permitted = tableApiPath(findPermittedTable(tables, tableName)?.apiEndpoint);
    const nested = permitted ? splitNested(permitted) : null;
    return nested ? `${nested.parent}/${id}/${nested.child}${rest}` : path;
  }
  return null;
}

/** Longest base first, so `/eoi/responses/notices/publish` wins over `/eoi/responses`. */
const BY_LENGTH = Object.entries(TABLE_BASE_PATHS).sort(([, a], [, b]) => b.length - a.length);

/** The rest of `path` after `base` ('' or starting with `/` or `?`), or null when `path` is not under `base`. */
function restAfter(path: string, base: string): string | null {
  const lower = path.toLowerCase();
  const b = base.toLowerCase();
  if (lower === b) return '';
  if (lower.startsWith(`${b}/`) || lower.startsWith(`${b}?`)) return path.slice(base.length);
  return null;
}

/**
 * The path to call: when `path` is under a table's configured base and the permissions response gives that table an
 * `apiEndpoint`, the base is replaced by it (`/master/sectors/5/status` -> `<apiEndpoint>/5/status`). Otherwise
 * `path` unchanged. Only API paths of our own backend are used (`tableApiPath`).
 */
export function rebaseOnPermittedEndpoint(path: string, tables: readonly PermittedTable[]): string {
  if (!path.startsWith('/') || path.toLowerCase().startsWith('/auth/') || tables.length === 0) return path;
  // A role's users (`/roles/{id}/users`) belong to UserRoles, not to Roles.
  const nested = rebaseNested(path, tables);
  if (nested !== null) return nested;
  for (const [tableName, base] of BY_LENGTH) {
    const rest = restAfter(path, base);
    if (rest === null) continue;
    const permitted = tableApiPath(findPermittedTable(tables, tableName)?.apiEndpoint);
    return permitted ? `${permitted}${rest}` : path;
  }
  return path;
}
