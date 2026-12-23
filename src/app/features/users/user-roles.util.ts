/** One role a user holds (from GET /api/roles/users). */
export interface AssignedRole {
  id: number;
  name: string;
  isActive: boolean;
  /** The role holds from / until (backend timestamps); null = no limit. */
  validFrom?: string | null;
  validTo?: string | null;
  /** When the user was given the role (backend UTC timestamp), when sent. */
  assignedAt?: string;
  /** SSO ID of who gave the user the role ("System" when seeded), when sent. */
  assignedBy?: string;
}

/** One row of the User Roles screen: a user and every role they hold. */
export interface UserRoleListRow {
  userId: number;
  ssoId: string;
  name: string;
  email: string;
  mobile: string;
  roles: AssignedRole[];
  sNo: number;
}

type Raw = Record<string, unknown>;
const asRecord = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const text = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** One UserRoleRowDto (camel or Pascal case) as a table row; `sNo` is the row number. */
export function toUserRoleListRow(item: unknown, sNo = 0): UserRoleListRow {
  const r = asRecord(item);
  const roles = (Array.isArray(r['roles'] ?? r['Roles']) ? ((r['roles'] ?? r['Roles']) as unknown[]) : [])
    .map(asRecord)
    .map(x => {
      const assignedAt = text(x['assignedAt'] ?? x['AssignedAt']);
      const assignedBy = text(x['assignedBy'] ?? x['AssignedBy']);
      return {
        id: Number(x['id'] ?? x['Id'] ?? 0),
        name: text(x['name'] ?? x['Name']),
        isActive: (x['isActive'] ?? x['IsActive']) !== false,
        validFrom: text(x['validFrom'] ?? x['ValidFrom']) || null,
        validTo: text(x['validTo'] ?? x['ValidTo']) || null,
        // Only when sent, so rows without them keep their shape.
        ...(assignedAt ? { assignedAt } : {}),
        ...(assignedBy ? { assignedBy } : {})
      };
    })
    .filter(x => x.id > 0 && !!x.name);
  return {
    userId: Number(r['userId'] ?? r['UserId'] ?? 0),
    ssoId: text(r['ssoId'] ?? r['SsoId']),
    name: text(r['name'] ?? r['Name']),
    email: text(r['email'] ?? r['Email']),
    mobile: text(r['mobile'] ?? r['Mobile']),
    roles,
    sNo
  };
}

/** The rows of a GET /api/roles/users page, numbered on from the pages before it. */
export function toUserRoleListRows(items: readonly unknown[], start = 0): UserRoleListRow[] {
  return items.map((item, i) => toUserRoleListRow(item, start + i + 1)).filter(row => row.userId > 0);
}

/** A saved row (POST / PUT answer) put in place of the row of the same user, keeping its S. No.; others unchanged. */
export function replaceUserRow(rows: readonly UserRoleListRow[], saved: UserRoleListRow): UserRoleListRow[] {
  return rows.map(row => (row.userId === saved.userId ? { ...saved, sNo: row.sNo } : row));
}

/** The role ids a user keeps when one role is taken away. */
export function rolesWithout(row: UserRoleListRow, roleId: number): number[] {
  return row.roles.filter(r => r.id !== roleId).map(r => r.id);
}

/** "Tp (inactive)" -> true: the backend marks inactive roles in its role options; they cannot be assigned. */
export function isInactiveRoleLabel(label: string): boolean {
  return /\(inactive\)\s*$/i.test(label);
}

/** Formats a role's validFrom/validTo ISO timestamps as a concise local date range, or empty string if unbounded. */
export function formatRoleDuration(role: AssignedRole): string {
  if (!role.validFrom || !role.validTo) return '';
  const from = new Date(role.validFrom);
  const to = new Date(role.validTo);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return '';
  const fmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  return `${fmt.format(from)} – ${fmt.format(to)}`;
}
