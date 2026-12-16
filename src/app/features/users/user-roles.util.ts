export interface AssignedRole {
  id: number;
  name: string;
  isActive: boolean;
}

export interface UserRoleListRow {
  sNo: number;
  userId: number;
  name: string;
  ssoId: string;
  email: string;
  roles: AssignedRole[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function asNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizeAssignedRole(raw: unknown): AssignedRole | null {
  const obj = asRecord(raw);
  const id = asNumber(obj['id'] ?? obj['roleId']);
  const name = asText(obj['name'] ?? obj['roleName'] ?? obj['roleTypeName']);
  if (!id && !name) return null;
  const isActive = obj['isActive'] === undefined ? true : Boolean(obj['isActive']);
  return { id, name, isActive };
}

/** Normalizes a single user-role assignment record (or `{ data }` wrapper) into `UserRoleListRow`. */
export function toUserRoleListRow(response: unknown, sNo = 1): UserRoleListRow {
  const root = asRecord(response);
  const raw = root['data'] && typeof root['data'] === 'object' && !Array.isArray(root['data'])
    ? asRecord(root['data'])
    : root;

  const userId = asNumber(raw['userId'] ?? raw['id']);
  const name = asText(raw['name'] ?? raw['fullName'] ?? raw['displayName']);
  const ssoId = asText(raw['ssoId'] ?? raw['ssoid'] ?? raw['username']);
  const email = asText(raw['email']);
  const rawRoles = Array.isArray(raw['roles']) ? raw['roles'] : [];
  const roles = rawRoles
    .map(normalizeAssignedRole)
    .filter((r): r is AssignedRole => r !== null);

  return { sNo, userId, name, ssoId, email, roles };
}

/** Normalizes a page of user-role assignment records with 1-based serial numbers. */
export function toUserRoleListRows(items: readonly unknown[], startOffset = 0): UserRoleListRow[] {
  return items.map((item, idx) => toUserRoleListRow(item, startOffset + idx + 1));
}

/** True when a role dropdown label marks an inactive role (e.g. `"Role Name (Inactive)"`). */
export function isInactiveRoleLabel(label: string): boolean {
  return /\(\s*inactive\s*\)/i.test(label) || /\binactive\b/i.test(label);
}

/** Replaces the matching `userId` row in place while preserving its serial number. */
export function replaceUserRow(
  list: readonly UserRoleListRow[],
  saved: UserRoleListRow
): UserRoleListRow[] {
  const exists = list.some(row => row.userId === saved.userId);
  if (!exists) return [...list];
  return list.map(row => (row.userId === saved.userId ? { ...saved, sNo: row.sNo } : row));
}

/** Returns the role IDs the user keeps after removing `roleId`. */
export function rolesWithout(row: UserRoleListRow, roleId: number): number[] {
  return row.roles.filter(r => r.id !== roleId).map(r => r.id);
}
