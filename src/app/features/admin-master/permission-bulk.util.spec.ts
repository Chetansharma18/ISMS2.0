import { accessText, bulkMenuTargets, bulkStatusTargets, createBody, hasAllAccess, offersAll, searchRows, tableUsers, utcIso, withAllAccess } from './permission-bulk.util';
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
    const rows = [
      row({ id: 1, key: 'a', status: true }),
      row({ id: 2, key: 'b', status: false }),
      row({ id: 3, key: 'c', status: true }),
      row({ id: 0, key: 'd', status: false, granted: false })
    ];
    expect(bulkStatusTargets(rows, new Set(['a', 'b', 'd']), false).map(r => r.key)).toEqual(['a']);
    // A feature without a row is created by Active, never by Inactive.
    expect(bulkStatusTargets(rows, new Set(['a', 'b', 'c', 'd']), true).map(r => r.key)).toEqual(['b', 'd']);
  });

  it('shows or hides in the menu only saved rows that are not in that state yet', () => {
    const rows = [
      row({ key: 'a', enableInMenu: true }),
      row({ key: 'b', enableInMenu: false }),
      row({ key: 'c', id: 0, granted: false, enableInMenu: false })
    ];
    expect(bulkMenuTargets(rows, new Set(['a', 'b', 'c']), true).map(r => r.key)).toEqual(['b']);
    expect(bulkMenuTargets(rows, new Set(['a', 'b', 'c']), false).map(r => r.key)).toEqual(['a']);
  });

  it('creates a not-granted feature with the wanted access, active', () => {
    expect(createBody(row({ id: 0, roleId: 4, tableName: 'News', granted: false }), { get: true, post: true, put: false })).toEqual({
      roleId: 4, tableName: 'News', status: true, methodAllowGet: true, methodAllowPost: true, methodAllowPut: false,
      enableInMenu: false, menuCallingName: null
    });
  });

  it('lists each user of a table once, with the roles that give it', () => {
    const roles = [{ roleId: 1, roleName: 'Admin' }, { roleId: 2, roleName: 'Finance' }];
    const a = user(10, 'Committee Member 1', [{ id: 1, name: 'Admin' }, { id: 2, name: 'Finance' }]);
    const b = user(11, 'Company 1', [{ id: 2, name: 'Finance', isActive: false }]);
    const rows = tableUsers(roles, new Map([[1, [a]], [2, [a, b]]]));
    expect(rows.map(r => [r.name, r.viaRoles])).toEqual([['Committee Member 1', 'Admin, Finance']]);
  });

  it('dates a user\'s access: later of role given and feature given, earliest over the roles', () => {
    const roles = [
      { roleId: 1, roleName: 'Admin', grantedAt: '2026-03-01T10:00:00' },
      { roleId: 2, roleName: 'Finance', grantedAt: '2026-01-01T10:00:00' }
    ];
    const u = user(10, 'Committee Member 1', [{ id: 1, name: 'Admin' }, { id: 2, name: 'Finance' }]);
    u.roles[0].assignedAt = '2026-02-01T10:00:00'; // Admin since Feb, feature on Admin since Mar -> Mar
    u.roles[1].assignedAt = '2026-02-15T10:00:00'; // Finance since 15 Feb, feature on Finance since Jan -> 15 Feb
    const [row] = tableUsers(roles, new Map([[1, [u]], [2, [u]]]));
    expect(row.accessSince).toBe('2026-02-15T10:00:00.000Z');
  });

  it('leaves out a user whose role has not started yet or has ended', () => {
    const roles = [{ roleId: 1, roleName: 'Admin' }];
    const now = '2026-06-01T00:00:00.000Z';
    const current = user(10, 'Committee Member 1', [{ id: 1, name: 'Admin' }]);
    current.roles[0].validFrom = '2026-01-01T00:00:00';
    current.roles[0].validTo = '2026-12-31T00:00:00';
    const future = user(11, 'Committee Member 2', [{ id: 1, name: 'Admin' }]);
    future.roles[0].validFrom = '2026-07-01T00:00:00';
    const ended = user(12, 'Committee Member 3', [{ id: 1, name: 'Admin' }]);
    ended.roles[0].validTo = '2026-05-01T00:00:00';
    const rows = tableUsers(roles, new Map([[1, [current, future, ended]]]), now);
    expect(rows.map(r => r.name)).toEqual(['Committee Member 1']);
  });

  it('names who made the later step of the earliest path', () => {
    const roles = [{ roleId: 1, roleName: 'Admin', grantedAt: '2026-03-01T10:00:00', grantedBy: 'RJ.GRANTER' }];
    const viaRole = user(10, 'Committee Member 1', [{ id: 1, name: 'Admin' }]);
    viaRole.roles[0].assignedAt = '2026-04-01T10:00:00'; // role given after the feature: the role assigner
    viaRole.roles[0].assignedBy = 'RJ.ASSIGNER';
    const viaFeature = user(11, 'Committee Member 2', [{ id: 1, name: 'Admin' }]);
    viaFeature.roles[0].assignedAt = '2026-02-01T10:00:00'; // feature given after the role: the feature granter
    viaFeature.roles[0].assignedBy = 'RJ.ASSIGNER';
    const rows = tableUsers(roles, new Map([[1, [viaRole, viaFeature]]]));
    expect(rows.map(r => [r.name, r.accessGivenBy])).toEqual([
      ['Committee Member 1', 'RJ.ASSIGNER'],
      ['Committee Member 2', 'RJ.GRANTER']
    ]);
  });

  it('searches the given columns and renumbers the hits', () => {
    const rows = [{ sNo: 1, name: 'Admin', by: 'RJ.A' }, { sNo: 2, name: 'Finance', by: 'RJ.B' }];
    expect(searchRows(rows, ['name', 'by'], 'rj.b')).toEqual([{ sNo: 1, name: 'Finance', by: 'RJ.B' }]);
    expect(searchRows(rows, ['name'], '  ').length).toBe(2);
  });

  it('reads the API\'s zone-less timestamps as UTC', () => {
    expect(utcIso('2026-12-17T08:21:00')).toBe('2026-12-17T08:21:00.000Z');
    expect(utcIso('2026-12-17T08:21:00+05:30')).toBe('2026-12-17T02:51:00.000Z');
    expect(utcIso('')).toBeNull();
    expect(utcIso('not a date')).toBeNull();
  });
});
