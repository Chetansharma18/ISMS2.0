import { describe, expect, it } from 'vitest';
import { toRoleTablePermission } from '../../core/models/role.normalizer';
import { filterChoices, pagedItems, toGrantRows, toRolePermissionBody } from './role-permissions.util';

describe('Role Permissions API helpers', () => {
  it('reads a page of GET /api/roles/permissions', () => {
    expect(pagedItems({ items: [{ id: 1 }], totalPages: 3 })).toEqual({ items: [{ id: 1 }], totalPages: 3 });
    expect(pagedItems({ Items: [{ id: 2 }], TotalPages: 1 })).toEqual({ items: [{ id: 2 }], totalPages: 1 });
    expect(pagedItems({ data: { items: [], totalPages: 0 } })).toEqual({ items: [], totalPages: 1 });
    expect(pagedItems([{ id: 3 }])).toEqual({ items: [{ id: 3 }], totalPages: 1 });
  });

  it('reads the role and table choices of availableFilters', () => {
    const res = {
      items: [],
      availableFilters: [
        { key: 'roleId', options: [{ label: 'Tp', value: 4 }] },
        { key: 'tableName', options: ['News', 'Users'] }
      ]
    };
    expect(filterChoices(res, 'roleId')).toEqual([{ value: '4', label: 'Tp' }]);
    expect(filterChoices(res, 'tableName')).toEqual([
      { value: 'News', label: 'News' },
      { value: 'Users', label: 'Users' }
    ]);
    expect(filterChoices({}, 'roleId')).toEqual([]);
  });

  it('turns RolePermissionDetailDto rows into numbered table rows', () => {
    const rows = toGrantRows(
      [
        { id: 9, roleId: 4, roleName: 'Tp', tableName: 'Users', status: true, methodAllowGet: true, methodAllowPost: false, methodAllowPut: false },
        { id: 8, roleId: 4, roleName: 'Tp', tableName: 'News', status: false, methodAllowGet: true, methodAllowPost: true, methodAllowPut: true }
      ],
      item => toRoleTablePermission(item)
    );
    expect(rows.map(r => [r.sNo, r.id, r.tableName, r.roleName])).toEqual([
      [1, 8, 'News', 'Tp'],
      [2, 9, 'Users', 'Tp']
    ]);
  });

  it('builds the POST / PUT body', () => {
    expect(
      toRolePermissionBody({ status: true, get: true, post: false, put: true, enableInMenu: true, menuCallingName: '  ' })
    ).toEqual({ status: true, methodAllowGet: true, methodAllowPost: false, methodAllowPut: true, enableInMenu: true, menuCallingName: null });
  });
});
