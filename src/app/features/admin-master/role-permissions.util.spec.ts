import { describe, it, expect } from 'vitest';
import { toUserRoleItem } from '../../core/models/role.normalizer';
import { toRoleTablePermission } from '../../core/models/role.normalizer';
import { toModuleFilters } from '../modules/table-module.util';
import { humanizeTableName } from '../../core/permissions/permitted-tables.util';
import { cleanMenuName, filterPermissionRows, pageInfo, processHelpOf, toGrantableTables, toPageRows, toPermissionRows } from './role-permissions.util';

const perm = (id: number, roleId: number, tableName: string, extra: Record<string, unknown> = {}) => ({
  id,
  roleId,
  tableName,
  status: true,
  methodAllowGet: true,
  methodAllowPost: false,
  methodAllowPut: false,
  methodAllowDelete: false,
  enableInMenu: false,
  menuCallingName: null,
  ...extra
});

const ROLES = [
  toUserRoleItem({ id: 1, name: 'superAdmin', isActive: true, permissions: [perm(2, 1, 'Users'), perm(1, 1, 'News', { menuCallingName: 'Notices' })] }),
  toUserRoleItem({ id: 2, name: 'admin', isActive: true, permissions: [perm(3, 2, 'SectorMasters')] })
];

describe('role permissions', () => {
  it('flattens each role into one row per table, numbered in order', () => {
    const rows = toPermissionRows(ROLES);
    expect(rows.map(r => [r.sNo, r.roleName, r.tableName])).toEqual([
      [1, 'superAdmin', 'News'],
      [2, 'superAdmin', 'Users'],
      [3, 'admin', 'SectorMasters']
    ]);
    expect(rows[2]).toMatchObject({ key: '2/SectorMasters', tableLabel: 'Sector Masters', roleId: 2 });
  });

  it('filters by role and by role, table or menu name', () => {
    const rows = toPermissionRows(ROLES);
    expect(filterPermissionRows(rows, '2', '').map(r => r.tableName)).toEqual(['SectorMasters']);
    expect(filterPermissionRows(rows, 'all', 'notices').map(r => r.tableName)).toEqual(['News']);
    expect(filterPermissionRows(rows, 'all', 'sector master').map(r => r.tableName)).toEqual(['SectorMasters']);
  });

  it('reads the table list, dropping duplicates and empty names', () => {
    const tables = toGrantableTables([
      { id: 1, table_name: 'Users', tableName: 'Users', description: 'Accounts' },
      { id: 2, tableName: 'AuditLogs' },
      { id: 3, tableName: 'users' },
      { id: 4, tableName: '' }
    ]);
    expect(tables).toEqual([
      { tableName: 'AuditLogs', label: 'Audit Logs', description: '' },
      { tableName: 'Users', label: 'Users', description: 'Accounts' }
    ]);
    expect(toGrantableTables({ data: [{ tableName: 'News' }] }).map(t => t.tableName)).toEqual(['News']);
    expect(toGrantableTables(null)).toEqual([]);
  });

  // A GET /api/roles/permissions?filter=true page as the backend sends it.
  const PAGE = {
    items: [
      { ...perm(559, 1008, 'Role and Table Permissions', { methodAllowPost: true }), roleName: 'admin' },
      { ...perm(12, 1000, 'News'), roleName: 'superAdmin' }
    ],
    page: 2,
    pageSize: 10,
    totalCount: 122,
    availableFilters: [
      { key: 'search', type: 'text', label: 'Search' },
      { key: 'roleId', type: 'select', label: 'Role', options: [{ label: 'admin', value: 1008 }] },
      { key: 'tableName', type: 'select', label: 'Table', options: ['News', 'Roles'] },
      { key: 'status', type: 'boolean', label: 'Status', options: [{ label: 'Active', value: true }, { label: 'Inactive', value: false }] }
    ]
  };

  it('keeps the backend order of a page and numbers it on from the earlier pages', () => {
    const rows = toPageRows(PAGE.items, item => toRoleTablePermission(item), 10);
    expect(rows.map(r => [r.sNo, r.id, r.roleName, r.tableName])).toEqual([
      [11, 559, 'admin', 'Role and Table Permissions'],
      [12, 12, 'superAdmin', 'News']
    ]);
    expect(rows[0]).toMatchObject({ roleId: 1008, post: true, key: '1008/Role and Table Permissions' });
    expect(pageInfo(PAGE)).toEqual({ page: 2, pageSize: 10, totalCount: 122 });
    expect(pageInfo({ data: { items: [1, 2] } })).toEqual({ page: 1, pageSize: 10, totalCount: 2 });
  });

  it('reads the process help of a ?processId= answer', () => {
    const help = processHelpOf({
      ...PAGE,
      process: {
        id: 3,
        processName: 'Fill OTR form',
        description: ' OtrForm: View + Add ',
        tables: [
          { tableId: 7, tableName: 'OtrForm', description: 'OTR form', sortOrder: 0, granted: true, permissionId: 12 },
          { tableId: 9, tableName: 'OtrMeSubmit', description: null, sortOrder: 1, granted: false, permissionId: null }
        ],
        missingTables: ['OtrMeSubmit'],
        nextStep: 'Add a permission for: OtrMeSubmit.'
      }
    });
    expect(help).toMatchObject({ id: 3, processName: 'Fill OTR form', description: 'OtrForm: View + Add', missingTables: ['OtrMeSubmit'] });
    expect(help?.tables.map(t => [t.tableName, t.granted])).toEqual([['OtrForm', true], ['OtrMeSubmit', false]]);
    expect(help?.tables[0].label).toBe(humanizeTableName('OtrForm'));
    expect(processHelpOf(PAGE)).toBeNull();
  });

  it('accepts real menu names and refuses pasted JSON', () => {
    expect(cleanMenuName('  Configure   EOI ')).toEqual({ name: 'Configure EOI' });
    expect(cleanMenuName("News & Updates (Officer's)")).toEqual({ name: "News & Updates (Officer's)" });
    expect(cleanMenuName('योजना सूची')).toEqual({ name: 'योजना सूची' });
    expect(cleanMenuName('   ')).toEqual({ name: null });
    expect(cleanMenuName('{ "id": 467, "roleId": 1000 }')).toHaveProperty('error');
    expect(cleanMenuName('a'.repeat(151))).toHaveProperty('error');
  });

  it('turns every backend filter into a filter-bar filter, whatever its type', () => {
    expect(toModuleFilters(PAGE)).toEqual([
      { key: 'search', label: 'Search', type: 'text', placeholder: 'Search search...' },
      { key: 'roleId', label: 'Role', type: 'select', choices: [{ value: '1008', label: 'admin' }] },
      { key: 'tableName', label: 'Table', type: 'select', choices: [{ value: 'News', label: 'News' }, { value: 'Roles', label: 'Roles' }] },
      { key: 'status', label: 'Status', type: 'select', choices: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] }
    ]);
  });
});
