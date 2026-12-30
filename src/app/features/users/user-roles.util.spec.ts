import { describe, it, expect } from 'vitest';
import { formatRoleDuration, isInactiveRoleLabel, replaceUserRow, rolesWithout, toUserRoleListRow, toUserRoleListRows } from './user-roles.util';

const ITEM = {
  userId: 1001,
  ssoId: 'USER.ONE',
  name: 'User One',
  email: 'one@example.com',
  mobile: null,
  roles: [
    { id: 1001, name: 'Department Head', isActive: true, assignedAt: '2026-12-01T10:00:00' },
    { id: 1003, name: 'New User', isActive: false, assignedAt: '2026-12-02T10:00:00' }
  ],
  roleCount: 2
};

describe('user roles rows', () => {
  it('reads a GET /api/roles/users row and numbers a page on from the pages before', () => {
    expect(toUserRoleListRow(ITEM)).toEqual({
      userId: 1001,
      ssoId: 'USER.ONE',
      name: 'User One',
      email: 'one@example.com',
      mobile: '',
      // assignedAt is kept: the feature details page dates a user's access with it.
      roles: [
        { id: 1001, name: 'Department Head', isActive: true, validFrom: null, validTo: null, assignedAt: '2026-12-01T10:00:00' },
        { id: 1003, name: 'New User', isActive: false, validFrom: null, validTo: null, assignedAt: '2026-12-02T10:00:00' }
      ],
      sNo: 0
    });
    expect(toUserRoleListRows([ITEM, { userId: 0 }, { ...ITEM, userId: 1002 }], 10).map(r => [r.sNo, r.userId])).toEqual([[11, 1001], [13, 1002]]);
    expect(toUserRoleListRow({ UserId: 5, SsoId: 'X', Roles: [{ Id: 2, Name: 'Tp', ValidFrom: '2026-12-17T00:00:00Z', ValidTo: '2026-12-20T23:59:59Z' }] })).toMatchObject({
      userId: 5,
      ssoId: 'X',
      roles: [{ id: 2, name: 'Tp', isActive: true, validFrom: '2026-12-17T00:00:00Z', validTo: '2026-12-20T23:59:59Z' }]
    });
  });

  it('formats role duration when validFrom and validTo are present', () => {
    expect(formatRoleDuration({ id: 1, name: 'Admin', isActive: true })).toBe('');
    expect(formatRoleDuration({
      id: 1,
      name: 'Admin',
      isActive: true,
      validFrom: '2026-12-17T00:00:00Z',
      validTo: '2026-12-20T23:59:59Z'
    })).toContain('2026');
  });

  it('puts a saved row in place and works out the roles left after a revoke', () => {
    const rows = toUserRoleListRows([ITEM, { ...ITEM, userId: 1002, ssoId: 'USER.TWO' }]);
    const saved = toUserRoleListRow({ ...ITEM, roles: [ITEM.roles[0]] });
    const next = replaceUserRow(rows, saved);
    expect(next.map(r => [r.sNo, r.userId, r.roles.length])).toEqual([[1, 1001, 1], [2, 1002, 2]]);
    expect(rolesWithout(rows[0], 1003)).toEqual([1001]);
    expect(isInactiveRoleLabel('Tp (inactive)')).toBe(true);
    expect(isInactiveRoleLabel('Tp')).toBe(false);
  });
});
