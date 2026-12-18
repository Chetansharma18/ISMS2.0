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

/**
 * The selected rows (by row key) whose Active state differs from `active`: the ones a bulk Active / Inactive must
 * change. A feature the role has no row for (granted false) counts as inactive: Active creates it with View access.
 */
export function bulkStatusTargets(rows: readonly PermissionRow[], selected: ReadonlySet<string>, active: boolean): PermissionRow[] {
  return rows.filter(r => selected.has(r.key) && (r.granted === false ? active : r.status !== active));
}

/**
 * The selected rows whose "Show in menu" differs from `inMenu`: the ones a bulk Show / Hide in menu must change.
 * A feature the role has no row for is left out (it needs access before it can be in the menu).
 */
export function bulkMenuTargets(rows: readonly PermissionRow[], selected: ReadonlySet<string>, inMenu: boolean): PermissionRow[] {
  return rows.filter(r => selected.has(r.key) && r.granted !== false && r.enableInMenu !== inMenu);
}

/** The body that creates a not-granted feature's row (POST) from the values the screen wants it to have. */
export function createBody(row: PermissionRow, values: Pick<PermissionRow, 'get' | 'post' | 'put'> & { enableInMenu?: boolean }): Record<string, unknown> {
  return {
    roleId: row.roleId,
    tableName: row.tableName,
    status: true,
    methodAllowGet: !!values.get,
    methodAllowPost: !!values.post,
    methodAllowPut: !!values.put,
    enableInMenu: !!values.enableInMenu,
    menuCallingName: null
  };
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
  /**
   * When the user got the feature (ISO, UTC): through each role, the later of "got the role" and "the role got the
   * feature"; the earliest of those over the roles. Null when no date is known.
   */
  accessSince: string | null;
  /**
   * Who gave it (SSO ID): of the dated path above, whoever made the later step, giving the user the role or giving
   * the role the feature. '' when unknown.
   */
  accessGivenBy: string;
}

/** Rows whose values under `keys` contain the search text (case-insensitive), renumbered from 1. Empty text: all. */
export function searchRows<T extends { sNo: number }>(rows: readonly T[], keys: readonly (keyof T)[], query: string): T[] {
  const q = query.trim().toLowerCase();
  const hits = q ? rows.filter(r => keys.some(k => String(r[k] ?? '').toLowerCase().includes(q))) : [...rows];
  return hits.map((r, i) => ({ ...r, sNo: i + 1 }));
}

/** A backend timestamp as UTC ISO: the API sends UTC without a zone ("2026-12-17T08:21:00"). Null when empty / invalid. */
export function utcIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  const withZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(v) ? v : `${v}Z`;
  const time = Date.parse(withZone);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

const later = (a: string | null, b: string | null): string | null => (!a ? b : !b ? a : a > b ? a : b);

/**
 * The users of a table: every user holding at least one role with an active permission on it, once, with the roles
 * that give it. `roles`: the granting roles (id, name); `usersByRole`: the users of each role (GET /roles/users?roleId=).
 * A role the user holds but that is inactive does not count.
 */
export function tableUsers(
  roles: readonly { roleId: number; roleName: string; grantedAt?: string | null; grantedBy?: string | null }[],
  usersByRole: ReadonlyMap<number, readonly UserRoleListRow[]>,
  now: string = new Date().toISOString()
): TableUserRow[] {
  const byUser = new Map<number, { user: UserRoleListRow; via: string[]; since: string | null; by: string }>();
  for (const role of roles) {
    for (const user of usersByRole.get(role.roleId) ?? []) {
      const held = user.roles.find(r => r.id === role.roleId);
      if (held && !held.isActive) continue;
      // A role with a duration counts only inside it, like the backend's permission check.
      const from = utcIso(held?.validFrom);
      const to = utcIso(held?.validTo);
      if ((from && from > now) || (to && to <= now)) continue;
      const entry = byUser.get(user.userId) ?? { user, via: [], since: null, by: '' };
      if (!entry.via.includes(role.roleName)) entry.via.push(role.roleName);
      // Through this role the user has the feature since the later of the two dates, given by whoever made that step.
      const assigned = utcIso(held?.assignedAt);
      const granted = utcIso(role.grantedAt);
      const through = later(assigned, granted);
      const by = (through && through === assigned ? held?.assignedBy : role.grantedBy) ?? '';
      if (through && (!entry.since || through < entry.since)) {
        entry.since = through;
        entry.by = by;
      } else if (!entry.since && !entry.by) {
        entry.by = by;
      }
      byUser.set(user.userId, entry);
    }
  }
  return [...byUser.values()]
    .sort((a, b) => (a.user.name || a.user.ssoId).localeCompare(b.user.name || b.user.ssoId))
    .map(({ user, via, since, by }, i) => ({
      sNo: i + 1,
      userId: user.userId,
      name: user.name || '-',
      ssoId: user.ssoId || '-',
      email: user.email || '-',
      mobile: user.mobile || '-',
      viaRoles: via.join(', '),
      accessSince: since,
      accessGivenBy: by
    }));
}
