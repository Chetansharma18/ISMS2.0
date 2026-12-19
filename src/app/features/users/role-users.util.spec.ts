import { filterRoleUsers, roleUserCounts, roleUserRows } from './role-users.util';
import type { UserRoleListRow } from './user-roles.util';

const NOW = '2026-06-01T00:00:00.000Z';

const user = (userId: number, name: string, role: Record<string, unknown>): UserRoleListRow => ({
  userId, ssoId: `SSO${userId}`, name, email: `u${userId}@example.com`, mobile: '', sNo: 0,
  roles: [{ id: 5, name: 'Scheme OIC', isActive: true, ...role } as UserRoleListRow['roles'][number]]
});

describe('role-users.util', () => {
  const users = [
    user(1, 'Committee Member 1', { assignedAt: '2026-01-10T05:30:00', assignedBy: 'Admin One (RJ.ADMIN)' }),
    user(2, 'Committee Member 2', { assignedAt: '2026-03-01T00:00:00', validFrom: '2026-03-01T00:00:00', validTo: '2026-06-11T00:00:00' }),
    user(3, 'Committee Member 3', { assignedAt: '2026-05-01T00:00:00', validFrom: '2026-07-01T00:00:00' }),
    user(4, 'Company 1', { assignedAt: '2026-02-01T00:00:00', validTo: '2026-05-01T00:00:00' }),
    { ...user(5, 'Other', {}), roles: [{ id: 9, name: 'Other', isActive: true }] }
  ];

  it('lists only the role\'s users, newest assignment first, with who gave it and when', () => {
    const rows = roleUserRows(users, 5, NOW);
    expect(rows.map(r => r.name)).toEqual(['Committee Member 3', 'Committee Member 2', 'Company 1', 'Committee Member 1']);
    const first = rows.find(r => r.userId === 1)!;
    expect(first.givenBy).toBe('Admin One (RJ.ADMIN)');
    // 05:30 UTC is 11:00 AM IST.
    expect(first.givenOn).toContain('11:00 AM IST');
    expect(first.duration).toBe('No time limit');
    expect(first.remaining).toBe('');
    expect(first.status).toBe('Active');
  });

  it('describes the duration and what is left of it', () => {
    const rows = roleUserRows(users, 5, NOW);
    const limited = rows.find(r => r.userId === 2)!;
    expect(limited.duration).toBe('1 Mar 2026 to 11 Jun 2026');
    expect(limited.remaining).toBe('10 days left');
    expect(limited.status).toBe('Active');
    const later = rows.find(r => r.userId === 3)!;
    expect([later.status, later.duration, later.remaining]).toEqual(['Scheduled', 'From 1 Jul 2026', 'Starts in 30 days']);
    const ended = rows.find(r => r.userId === 4)!;
    expect([ended.status, ended.duration, ended.remaining]).toEqual(['Expired', 'Until 1 May 2026', 'Ended']);
  });

  it('searches and filters by status and duration, renumbering the hits', () => {
    const rows = roleUserRows(users, 5, NOW);
    expect(filterRoleUsers(rows, { search: 'rj.admin', status: '', duration: '' }).map(r => [r.sNo, r.userId])).toEqual([[1, 1]]);
    expect(filterRoleUsers(rows, { search: '', status: 'Scheduled', duration: '' }).map(r => r.userId)).toEqual([3]);
    expect(filterRoleUsers(rows, { search: '', status: '', duration: 'none' }).map(r => r.userId)).toEqual([1]);
    expect(filterRoleUsers(rows, { search: '', status: 'Active', duration: 'limited' }).map(r => r.userId)).toEqual([2]);
  });

  it('counts the users for the header', () => {
    expect(roleUserCounts(roleUserRows(users, 5, NOW))).toEqual({ total: 4, active: 2, scheduled: 1, timeBound: 3 });
  });
});
