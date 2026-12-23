import type { UserRoleListRow } from './user-roles.util';

/** Whether the user holds the role now: inside its duration, before it starts, or after it ended. */
export type RoleUserStatus = 'Active' | 'Scheduled' | 'Expired';

/** One user holding a role, as the role's "Users with this Role" table shows it. */
export interface RoleUserRow {
  sNo: number;
  userId: number;
  name: string;
  ssoId: string;
  email: string;
  mobile: string;
  /** When the role was given (IST text) and who gave it ("Name (SSO ID)" from the API, "System" when seeded). */
  givenOn: string;
  givenBy: string;
  /** "17 Dec 2026 to 31 Mar 2027", "From 1 Jan 2027", "Until 31 Mar 2027" or "No time limit". */
  duration: string;
  /** "45 days left", "Starts in 3 days", "Ended" or '' (no end date). */
  remaining: string;
  status: RoleUserStatus;
  /** True when the role is given for a limited time (a start or an end date). */
  timeBound: boolean;
  /** Sort key: when the role was given (ISO, UTC), '' when unknown. */
  givenAt: string;
}

/** A backend timestamp as UTC ISO; the API sends UTC without a zone. Null when empty / invalid. */
function utcIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  const time = Date.parse(/([zZ]|[+-]\d{2}:?\d{2})$/.test(v) ? v : `${v}Z`);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

const IST = 'Asia/Kolkata';
const dayText = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', { timeZone: IST, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
const dateTimeText = (iso: string): string =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: IST, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true
  }).format(new Date(iso)).replace(/\bam\b/i, 'AM').replace(/\bpm\b/i, 'PM');

const DAY_MS = 24 * 60 * 60 * 1000;
const days = (fromIso: string, toIso: string): number => Math.max(0, Math.ceil((Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS));
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The users of one role (GET /api/roles/users?roleId=) as table rows: when and by whom the role was given, its
 * duration and whether it holds now. Newest assignment first. Users without that role are left out.
 */
export function roleUserRows(users: readonly UserRoleListRow[], roleId: number, now: string = new Date().toISOString()): RoleUserRow[] {
  const rows: RoleUserRow[] = [];
  for (const user of users) {
    const held = user.roles.find(r => r.id === roleId);
    if (!held) continue;
    const from = utcIso(held.validFrom);
    const to = utcIso(held.validTo);
    const given = utcIso(held.assignedAt);
    const status: RoleUserStatus = from && from > now ? 'Scheduled' : to && to <= now ? 'Expired' : 'Active';
    const duration = from && to
      ? `${dayText(from)} to ${dayText(to)}`
      : from ? `From ${dayText(from)}` : to ? `Until ${dayText(to)}` : 'No time limit';
    const remaining = status === 'Scheduled' && from
      ? `Starts in ${plural(days(now, from), 'day')}`
      : status === 'Expired' ? 'Ended'
      : to ? `${plural(days(now, to), 'day')} left` : '';
    rows.push({
      sNo: 0,
      userId: user.userId,
      name: user.name || '-',
      ssoId: user.ssoId || '-',
      email: user.email || '-',
      mobile: user.mobile || '-',
      givenOn: given ? `${dateTimeText(given)} IST` : '-',
      givenBy: held.assignedBy?.trim() || '-',
      duration,
      remaining,
      status,
      timeBound: !!(from || to),
      givenAt: given ?? ''
    });
  }
  return rows
    .sort((a, b) => b.givenAt.localeCompare(a.givenAt) || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, sNo: i + 1 }));
}

/** The role's users filter: status ('' = all) and duration ('' = all, 'limited' = time-bound, 'none' = no limit). */
export interface RoleUserFilter {
  search: string;
  status: '' | RoleUserStatus;
  duration: '' | 'limited' | 'none';
}

/** The rows matching the search text (name, SSO ID, email, mobile, given by) and the filters, renumbered from 1. */
export function filterRoleUsers(rows: readonly RoleUserRow[], filter: RoleUserFilter): RoleUserRow[] {
  const q = filter.search.trim().toLowerCase();
  return rows
    .filter(r => !filter.status || r.status === filter.status)
    .filter(r => !filter.duration || (filter.duration === 'limited') === r.timeBound)
    .filter(r => !q || [r.name, r.ssoId, r.email, r.mobile, r.givenBy, r.duration].some(v => v.toLowerCase().includes(q)))
    .map((r, i) => ({ ...r, sNo: i + 1 }));
}

/** Counts for the section header: everyone, holding it now, starting later, and time-bound. */
export function roleUserCounts(rows: readonly RoleUserRow[]): { total: number; active: number; scheduled: number; timeBound: number } {
  return {
    total: rows.length,
    active: rows.filter(r => r.status === 'Active').length,
    scheduled: rows.filter(r => r.status === 'Scheduled').length,
    timeBound: rows.filter(r => r.timeBound).length
  };
}
