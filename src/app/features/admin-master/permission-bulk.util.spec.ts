import { accessText, bulkStatusTargets, hasAllAccess, offersAll, tableUsers, withAllAccess } from './permission-bulk.util';
import type { PermissionRow } from './role-permissions.util';
import type { UserRoleListRow } from '../users/user-roles.util';

// The backend sends null for a method the table does not have, so overrides may hold null.
const row = (over: Record<string, unknown> = {}): PermissionRow => ({
  id: 1, roleId: 1, tableName: 'EoiApplications', get: true, post: false, put: false, delete: null,
  status: true, enableInMenu: false, menuCallingName: null, key: '1/EoiApplications', sNo: 1, roleName: 'Admin',
  tableLabel: 'EOI Applications', ...over
}) as unknown as PermissionRow;

const user = (userId: number, name: string, roles: { id: number; name: string; isActive?: boolean }[]): UserRoleListRow => ({
  userId, ssoId: `SSO${userId}`, name, email: '', mobile: '', sNo: 0,
  roles: roles.map(r => ({ id: r.id, name: r.name, isActive: r.isActive !== false }))
});

describe('permission-bulk.util', () => {
  it('ticks and unticks All over the methods the table has', () => {
    expect(hasAllAccess(row())).toBe(false);
    const all = withAllAccess(row(), true);
    expect([all.get, all.post, all.put]).toEqual([true, true, true]);
    expect(hasAllAccess(all)).toBe(true);
    // Unticking keeps View: a permission needs one access right.
    const none = withAllAccess(all, false);
    expect([none.get, none.post, none.put]).toEqual([true, false, false]);
  });

  it('leaves a method the table does not have (null) alone', () => {
    const audit = row({ post: null, put: null });
    expect(offersAll(audit)).toBe(false);
    const partial = row({ put: null });
    expect(offersAll(partial)).toBe(true);
    const all = withAllAccess(partial, true);
    expect([all.get, all.post, all.put]).toEqual([true, true, null]);
    expect(hasAllAccess(all)).toBe(true);
  });

  it('describes the ticked access', () => {
    expect(accessText(row({ post: true }))).toBe('View, Add');
    expect(accessText(row({ get: false }))).toBe('-');
  });

  it('changes only the selected rows that are not in the target state', () => {
    const rows = [row({ id: 1, status: true }), row({ id: 2, status: false }), row({ id: 3, status: true })];
    expect(bulkStatusTargets(rows, new Set([1, 2]), false).map(r => r.id)).toEqual([1]);
    expect(bulkStatusTargets(rows, new Set([1, 2, 3]), true).map(r => r.id)).toEqual([2]);
  });

  it('lists each user of a table once, with the roles that give it', () => {
    const roles = [{ roleId: 1, roleName: 'Admin' }, { roleId: 2, roleName: 'Finance' }];
    const a = user(10, 'Committee Member 1', [{ id: 1, name: 'Admin' }, { id: 2, name: 'Finance' }]);
    const b = user(11, 'Company 1', [{ id: 2, name: 'Finance', isActive: false }]);
    const rows = tableUsers(roles, new Map([[1, [a]], [2, [a, b]]]));
    expect(rows.map(r => [r.name, r.viaRoles])).toEqual([['Committee Member 1', 'Admin, Finance']]);
  });
});
