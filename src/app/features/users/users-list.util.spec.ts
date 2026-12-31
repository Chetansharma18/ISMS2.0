import { describe, expect, it } from 'vitest';
import { toUserListRow, toUserListRows, usersListParams } from './users-list.util';

describe('users-list.util (Users & Roles, backend paged)', () => {
  it('sends page, search, the chosen filters and the date range, leaving out empty values', () => {
    expect(usersListParams(2, 10, ' anil ', { roleId: '3', hasRoles: '' }, null, false))
      .toEqual({ page: 2, pageSize: 10, sortBy: 'name', search: 'anil', roleId: '3' });
    expect(usersListParams(1, 10, '', {}, { field: 'createdAt', from: '', to: '' }, true))
      .toEqual({ page: 1, pageSize: 10, sortBy: 'name', filter: true });
    const dated = usersListParams(1, 10, '', {}, { field: 'createdAt', from: '2026-12-01', to: '' }, false);
    expect(Object.keys(dated)).toContain('createdFrom');
  });

  it('reads a row with its current roles, their validity and the backend actions', () => {
    const row = toUserListRow({
      id: 1001, SSOID: 'USER.ONE', name: 'User 1', email: 'user1@example.com',
      roles: [{ id: 3, name: 'scheme_oic' }],
      assignedRoles: [{ id: 3, name: 'scheme_oic', isActive: true, validFrom: '2026-12-01T00:00:00+05:30', validTo: '2027-01-01T00:00:00+05:30' }],
      actions: { view: { method: 'GET', url: '/api/users/1001' }, assignRole: { method: 'POST', url: '/api/roles/users' } }
    }, 11);
    expect(row.sNo).toBe(11);
    expect(row.assignedRoles).toEqual([
      { id: 3, name: 'scheme_oic', isActive: true, validFrom: '2026-12-01T00:00:00+05:30', validTo: '2027-01-01T00:00:00+05:30' }
    ]);
    expect(Object.keys(row.actions)).toEqual(['view', 'assignRole']);
  });

  it('numbers the rows on from the pages before', () => {
    const rows = toUserListRows([{ id: 1, SSOID: 'A' }, { id: 2, SSOID: 'B' }, { SSOID: 'no id' }], 3, 10);
    expect(rows.map(r => r.sNo)).toEqual([21, 22]);
    expect(rows[0].actions).toEqual({});
  });
});
