import { describe, expect, it } from 'vitest';
import type { PermittedTable, PermittedTablesState, TableScreen } from './permitted-tables.model';
import { buildNavGroups, findPermittedTable, screenKeyOf, tableAllows } from './permitted-tables.util';
import { rebaseOnPermittedEndpoint } from './table-endpoint.util';

const table = (tableName: string, apiEndpoint: string, extra: Partial<PermittedTable> = {}): PermittedTable =>
  ({ tableName, apiEndpoint, methods: ['GET', 'PUT'], inMenu: true, categoryId: null, ...extra } as unknown as PermittedTable);

const renamed = table('Role and Table Permissions', '/api/roles/permissions');
const screens: Record<string, TableScreen> = { RolePermissions: { route: '/admin/master/permission', icon: 'shield-check' } };

describe('a table the backend has renamed', () => {
  it('is found by its apiEndpoint', () => {
    expect(findPermittedTable([renamed], 'RolePermissions')).toBe(renamed);
    expect(findPermittedTable([renamed], 'Roles')).toBeUndefined();
    expect(screenKeyOf(renamed, screens)).toBe('RolePermissions');
  });

  it('keeps its permissions', () => {
    const state = { tables: [renamed], categories: [] } as unknown as PermittedTablesState;
    expect(tableAllows(state, 'RolePermissions', 'PUT')).toBe(true);
    expect(tableAllows(state, 'RolePermissions', 'POST')).toBe(false);
  });

  it('links to its dedicated screen, not the generic module page', () => {
    const state = { tables: [renamed], categories: [] } as unknown as PermittedTablesState;
    const [group] = buildNavGroups(state, screens);
    expect(group.items[0]).toMatchObject({ route: '/admin/master/permission', commands: ['/admin/master/permission'] });
    expect(group.items[0].label).toBe('Role and Table Permissions');
  });

  it('still gets its calls sent to its own endpoint', () => {
    const moved = table('Role and Table Permissions', '/api/roles/permissions');
    expect(rebaseOnPermittedEndpoint('/roles/permissions/9/status', [moved])).toBe('/roles/permissions/9/status');
  });

  it('opens the generic page when no screen has that endpoint', () => {
    const other = table('Holiday List', '/api/holiday-calendar');
    const state = { tables: [other], categories: [] } as unknown as PermittedTablesState;
    expect(buildNavGroups(state, screens)[0].items[0].commands).toEqual(['/module', 'Holiday List']);
  });
});
