import { PortalUser, toPortalUser } from '../../core/models/portal-user.normalizer';
import { DateRange, dateRangeQuery } from '../../shared/utils/list-view.util';
import { AssignedRole, toUserRoleListRow } from './user-roles.util';

/** One row of the Users & Roles list (GET /api/users): the user, each current role with its validity, the actions. */
export interface UserListRow extends PortalUser {
  sNo: number;
  assignedRoles: AssignedRole[];
  /** What the caller may do with the user: view, assignRole, setRoles (a missing one is not allowed). */
  actions: Record<string, unknown>;
}

type Raw = Record<string, unknown>;
const asRecord = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});

/** A user of the list page; `sNo` is the row number on the backend's list. */
export function toUserListRow(item: unknown, sNo: number): UserListRow {
  const raw = asRecord(item);
  const user = toPortalUser(raw);
  const assigned = Array.isArray(raw['assignedRoles'])
    ? toUserRoleListRow({ userId: user.id, roles: raw['assignedRoles'] }).roles
    : user.roles.map(r => ({ id: r.id, name: r.name, isActive: true }));
  return { ...user, sNo, assignedRoles: assigned, actions: asRecord(raw['actions']) };
}

/** The rows of a GET /api/users page, numbered on from the pages before it. */
export function toUserListRows(items: readonly unknown[], page: number, pageSize: number): UserListRow[] {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.map((item, i) => toUserListRow(item, start + i + 1)).filter(row => row.id > 0);
}

/** The list query: page, search, the chosen backend filters (empty left out), the date range, filter=true when asked. */
export function usersListParams(
  page: number,
  pageSize: number,
  search: string,
  filters: Record<string, string>,
  dates: DateRange | null,
  askFilters: boolean
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = { page, pageSize, sortBy: 'name' };
  if (search.trim()) params['search'] = search.trim();
  for (const [key, value] of Object.entries(filters)) {
    if (value && value.toUpperCase() !== 'ALL') params[key] = value;
  }
  Object.assign(params, dateRangeQuery(dates));
  if (askFilters) params['filter'] = true;
  return params;
}
