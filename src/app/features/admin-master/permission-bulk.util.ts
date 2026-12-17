import type { UserRoleListRow } from '../users/user-roles.util';
import type { PermissionRow } from './role-permissions.util';

/** The access ticks of a permission row. `null`: the table has no such method (no checkbox). */
export type AccessKey = 'get' | 'post' | 'put';
export const ACCESS_KEYS: readonly AccessKey[] = ['get', 'post', 'put'];

type AccessRow = Pick<PermissionRow, AccessKey>;

/** The methods the row's table has (View / Add / Edit that are not null). */
export function existingAccess(row: AccessRow): AccessKey[] {
  return ACCESS_KEYS.filter(k => row[k] !== null && row[k] !== undefined);
}

/** "All" is offered when the table has more than one method. */
export function offersAll(row: AccessRow): boolean {
  return existingAccess(row).length > 1;
}

/** "All" is ticked when every method the table has is ticked. */
export function hasAllAccess(row: AccessRow): boolean {
  const keys = existingAccess(row);
  return keys.length > 0 && keys.every(k => row[k] === true);
}

/**
 * The row after ticking (true) or unticking (false) "All": every method the table has follows. A permission needs
 * one access right, so unticking keeps View (or the first method the table has).
 */
export function withAllAccess<T extends AccessRow>(row: T, on: boolean): T {
  const keys = existingAccess(row);
  const next = { ...row };
  for (const k of keys) next[k] = on as T[AccessKey];
  if (!on && keys.length > 0) next[keys.includes('get') ? 'get' : keys[0]] = true as T[AccessKey];
  return next;
}

/** "View, Add, Edit" / "View" / "-": the ticked access of a row as text. */
export function accessText(row: AccessRow): string {
  const labels: Record<AccessKey, string> = { get: 'View', post: 'Add', put: 'Edit' };
  const on = ACCESS_KEYS.filter(k => row[k] === true).map(k => labels[k]);
  return on.length > 0 ? on.join(', ') : '-';
}

/** The selected rows whose Active state differs from `active`: the ones a bulk Active / Inactive must change. */
export function bulkStatusTargets(rows: readonly PermissionRow[], selected: ReadonlySet<number>, active: boolean): PermissionRow[] {
  return rows.filter(r => selected.has(r.id) && r.status !== active);
}

/** One user who gets a table through one or more of their roles. */
export interface TableUserRow {
  sNo: number;
  userId: number;
  name: string;
  ssoId: string;
  email: string;
  mobile: string;
  /** The roles that give the user the table, e.g. "Admin, Finance". */
  viaRoles: string;
}

/**
 * The users of a table: every user holding at least one role with an active permission on it, once, with the roles
 * that give it. `roles`: the granting roles (id, name); `usersByRole`: the users of each role (GET /roles/users?roleId=).
 * A role the user holds but that is inactive does not count.
 */
export function tableUsers(
  roles: readonly { roleId: number; roleName: string }[],
  usersByRole: ReadonlyMap<number, readonly UserRoleListRow[]>
): TableUserRow[] {
  const byUser = new Map<number, { user: UserRoleListRow; via: string[] }>();
  for (const role of roles) {
    for (const user of usersByRole.get(role.roleId) ?? []) {
      const held = user.roles.find(r => r.id === role.roleId);
      if (held && !held.isActive) continue;
      const entry = byUser.get(user.userId) ?? { user, via: [] };
      if (!entry.via.includes(role.roleName)) entry.via.push(role.roleName);
      byUser.set(user.userId, entry);
    }
  }
  return [...byUser.values()]
    .sort((a, b) => (a.user.name || a.user.ssoId).localeCompare(b.user.name || b.user.ssoId))
    .map(({ user, via }, i) => ({
      sNo: i + 1,
      userId: user.userId,
      name: user.name || '-',
      ssoId: user.ssoId || '-',
      email: user.email || '-',
      mobile: user.mobile || '-',
      viaRoles: via.join(', ')
    }));
}
