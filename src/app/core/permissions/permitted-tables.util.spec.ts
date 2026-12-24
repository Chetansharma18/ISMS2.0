import { describe, it, expect } from 'vitest';
import {
  UNGROUPED_LABEL,
  buildNavGroups,
  combinedLabel,
  tableNameFromModuleUrl,
  governingRoute,
  humanizeTableName,
  moduleCommands,
  moduleRoute,
  tableAllows,
  tableApiPath,
  tablesByRoute,
  toPermittedTablesState
} from './permitted-tables.util';
import type { TableScreen } from './permitted-tables.model';
import { TABLE_SCREENS, isScreenOptionTable } from './table-screens';

describe('module links of renamed tables', () => {
  it('opens the table the link was built for, also when its name has a space', () => {
    // The sidebar link is router commands: the router encodes the name once ("Master%20Document").
    expect(moduleCommands('Master Document')).toEqual(['/module', 'Master Document']);
    // The URL form (navigateByUrl) is encoded once and reads back to the same table.
    expect(moduleRoute('Master Document')).toBe('/module/Master%20Document');
    expect(tableNameFromModuleUrl(moduleRoute('Master Document'))).toBe('Master Document');

    const state = toPermittedTablesState({
      categories: [{ id: 3, category: 'Master' }],
      tables: [{ tableName: 'Master Document', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true, apiEndpoint: '/api/master/doc-masters' }]
    });
    const item = buildNavGroups(state, {})[0].items[0];
    expect(item.commands).toEqual(['/module', 'Master Document']);
    expect(item.route).toBe('/module/Master%20Document');
  });

  it('opens the dedicated screen of a renamed table matched by its apiEndpoint (UserRoles, RolePermissions)', () => {
    const state = toPermittedTablesState({
      categories: [{ id: 7, category: 'Role & Permission' }],
      tables: [
        { tableName: 'User Assigned Roles', tableCategoryId: 7, allowedMethods: ['GET', 'POST'], enableInMenu: true, apiEndpoint: '/api/roles/users' },
        { tableName: 'Role and Table Permissions', tableCategoryId: 7, allowedMethods: ['GET'], enableInMenu: true, apiEndpoint: '/api/roles/permissions' }
      ]
    });
    const items = buildNavGroups(state, TABLE_SCREENS)[0].items;
    expect(items.map(i => i.route)).toEqual(['/admin/user-roles', '/admin/master/permission']);
    expect(items.map(i => i.commands)).toEqual([['/admin/user-roles'], ['/admin/master/permission']]);
    // Rights follow the renamed row too.
    expect(tableAllows(state, 'UserRoles', 'POST')).toBe(true);
  });
});

/** Shape of GET /api/auth/permissions. */
const RESPONSE = {
  success: true,
  userId: 1000,
  ssoid: 'RJ.ADMIN',
  roles: ['superAdmin'],
  categories: [
    { id: 2, category: 'User Management', tablesCount: 2 },
    { id: 3, category: 'Master Data', tablesCount: 3 },
    { id: 1, category: 'System', tablesCount: 1 }
  ],
  tables: [
    { tableName: 'Users', description: 'User accounts and profiles.', tableCategoryId: 2, allowedMethods: ['GET', 'PUT'], enableInMenu: true },
    { tableName: 'Roles', description: 'Security roles.', tableCategoryId: 2, allowedMethods: [], methodAllowGet: true, enableInMenu: true },
    { tableName: 'SectorMasters', description: 'Sector Master.', tableCategoryId: 3, allowedMethods: ['GET', 'POST', 'PUT', 'DELETE'], enableInMenu: true },
    { tableName: 'DistrictMasters', description: 'District Master.', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true },
    { tableName: 'BlockMasters', description: 'Block Master.', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true },
    { tableName: 'AuditLogs', description: 'Audit logs.', tableCategoryId: 1, allowedMethods: ['GET'], enableInMenu: true },
    { tableName: 'EoiCategoryMasters', description: 'EOI Category Master.', tableCategoryId: 99, allowedMethods: ['GET'], enableInMenu: true },
    { tableName: 'GradingMasters', description: 'Grading Master.', tableCategoryId: 3, allowedMethods: ['POST'], enableInMenu: true },
    { tableName: '', allowedMethods: ['GET'] }
  ]
};

const SCREENS: Record<string, TableScreen> = {
  Users: { route: '/admin/user-management', icon: 'users' },
  Roles: { route: '/admin/master/user-role', icon: 'shield-check' },
  SectorMasters: { route: '/admin/master/sector' },
  DistrictMasters: { route: '/admin/master/district-block' },
  BlockMasters: { route: '/admin/master/district-block' },
  EoiCategoryMasters: { route: '/admin/master/eoi-category' },
  GradingMasters: { route: '/admin/master/grading' }
};

describe('permitted tables', () => {
  const state = toPermittedTablesState(RESPONSE, new Date('2026-11-21T00:00:00Z'));

  it('reads tables, methods (list or flags) and categories from the API response', () => {
    expect(state.tables.map(t => t.tableName)).toEqual([
      'Users', 'Roles', 'SectorMasters', 'DistrictMasters', 'BlockMasters', 'AuditLogs', 'EoiCategoryMasters', 'GradingMasters'
    ]);
    expect(state.tables[1].methods).toEqual(['GET']);
    expect(state.categories).toEqual([
      { id: 2, name: 'User Management' },
      { id: 3, name: 'Master Data' },
      { id: 1, name: 'System' }
    ]);
    expect(state.roles).toEqual(['superAdmin']);
    expect(toPermittedTablesState({ data: RESPONSE }).tables).toHaveLength(8);
  });

  it('checks a method on a table, ignoring case', () => {
    expect(tableAllows(state, 'users', 'PUT')).toBe(true);
    expect(tableAllows(state, 'Users', 'DELETE')).toBe(false);
    expect(tableAllows(null, 'Users', 'GET')).toBe(false);
  });

  it('lists every permitted table, grouped by category in API order', () => {
    const groups = buildNavGroups(state, SCREENS);
    expect(groups.map(g => g.label)).toEqual(['User Management', 'Master Data', 'System', UNGROUPED_LABEL]);

    expect(groups[0].items.map(i => i.label)).toEqual(['Users', 'Roles']);
    expect(groups[0].items[0]).toMatchObject({ route: '/admin/user-management', icon: 'users', title: 'User accounts and profiles.' });

    // District and Block share one screen -> one link named after both; GradingMasters has no GET -> no link.
    expect(groups[1].items.map(i => i.route)).toEqual(['/admin/master/sector', '/admin/master/district-block']);
    expect(groups[1].items[1]).toMatchObject({ label: 'District & Block Masters', tableNames: ['DistrictMasters', 'BlockMasters'] });

    // A table without a dedicated screen opens the generic module page.
    expect(groups[2].items).toEqual([expect.objectContaining({ label: 'Audit Logs', route: '/module/AuditLogs' })]);

    // Unknown category id -> "Other".
    expect(groups[3].items.map(i => i.label)).toEqual(['EOI Category Masters']);
  });

  it('shows only tables with enableInMenu, named by menuCallingName', () => {
    const menu = toPermittedTablesState({
      categories: [{ id: 2, category: 'User Management' }, { id: 3, category: 'Master Data' }],
      tables: [
        { tableName: 'Users', tableCategoryId: 2, allowedMethods: ['GET'], enableInMenu: true, menuCallingName: ' Portal Users ' },
        { tableName: 'Roles', tableCategoryId: 2, allowedMethods: ['GET'], enableInMenu: false, menuCallingName: 'Roles' },
        { tableName: 'AuditLogs', tableCategoryId: 2, allowedMethods: ['GET'] },
        { tableName: 'SectorMasters', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true, menuCallingName: null },
        { tableName: 'DistrictMasters', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true, menuCallingName: 'Districts' },
        { tableName: 'BlockMasters', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true, menuCallingName: 'Blocks' }
      ]
    });
    expect(menu.tables.find(t => t.tableName === 'Users')).toMatchObject({ inMenu: true, menuName: 'Portal Users' });
    expect(menu.tables.find(t => t.tableName === 'AuditLogs')).toMatchObject({ inMenu: false, menuName: null });

    const groups = buildNavGroups(menu, SCREENS);
    // Roles (enableInMenu false) and AuditLogs (no flag) get no link.
    expect(groups[0].items.map(i => i.label)).toEqual(['Portal Users']);
    // No menu name -> the table name made readable; a shared screen joins the menu names.
    expect(groups[1].items.map(i => i.label)).toEqual(['Sector Masters', 'Districts & Blocks']);
    // Hidden from the menu does not remove access.
    expect(tableAllows(menu, 'Roles', 'GET')).toBe(true);
  });

  it('drops a group whose tables are all hidden from the menu', () => {
    const hidden = toPermittedTablesState({
      categories: [{ id: 2, category: 'User Management' }],
      tables: [{ tableName: 'Users', tableCategoryId: 2, allowedMethods: ['GET'], enableInMenu: false }]
    });
    expect(buildNavGroups(hidden, SCREENS)).toEqual([]);
  });

  it('reads the table name from a generic module URL', () => {
    expect(tableNameFromModuleUrl('/module/AuditLogs?x=1')).toBe('AuditLogs');
    expect(tableNameFromModuleUrl('/admin/master/sector')).toBeNull();
    expect(combinedLabel(['News', 'AuditLogs'])).toBe('News & Audit Logs');
  });

  it('marks the "Own" category as top-level links with no parent group', () => {
    const own = toPermittedTablesState({
      categories: [{ id: 1, category: 'Own', tablesCount: 1 }, { id: 3, category: 'Master Data', tablesCount: 1 }],
      tables: [
        { tableName: 'Users', tableCategoryId: 1, allowedMethods: ['GET'], enableInMenu: true },
        { tableName: 'SectorMasters', tableCategoryId: 3, allowedMethods: ['GET'], enableInMenu: true }
      ]
    });
    const groups = buildNavGroups(own, SCREENS);
    expect(groups.map(g => [g.label, g.standalone])).toEqual([['Own', true], ['Master Data', false]]);
    expect(groups[0].items.map(i => i.route)).toEqual(['/admin/user-management']);
  });

  it('keeps the apiEndpoint of a table and accepts only our own API paths', () => {
    const state = toPermittedTablesState({
      tables: [
        { tableName: 'News', allowedMethods: ['GET'], apiEndpoint: ' /api/news ' },
        { tableName: 'AuditLogs', allowedMethods: ['GET'] }
      ]
    });
    expect(state.tables[0].apiEndpoint).toBe('/api/news');
    expect('apiEndpoint' in state.tables[1]).toBe(false);

    expect(tableApiPath('/api/news')).toBe('/news');
    expect(tableApiPath('/api/payments/refunds/')).toBe('/payments/refunds');
    expect(tableApiPath('/API/audit-logs')).toBe('/audit-logs');
    expect(tableApiPath('/api')).toBeNull();
    expect(tableApiPath('https://example.com/api/news')).toBeNull();
    expect(tableApiPath('//example.com/api/news')).toBeNull();
    expect(tableApiPath('/api/../secret')).toBeNull();
    expect(tableApiPath('/other/news')).toBeNull();
    expect(tableApiPath(null)).toBeNull();
  });

  it('names tables readably', () => {
    expect(humanizeTableName('RolePermissions')).toBe('Role Permissions');
    expect(humanizeTableName('EoiCategoryMasters')).toBe('EOI Category Masters');
  });

  it('lets one permission open the extra pages its screen leads to', () => {
    const map = tablesByRoute({ EoiApplications: { route: '/tenders', alsoGoverns: ['/scheme-form'] } });
    expect(map.get('/tenders')).toEqual(['EoiApplications']);
    expect(map.get('/scheme-form')).toEqual(['EoiApplications']);
  });

  it('finds the screen route that governs a URL', () => {
    const routes = ['/admin/master/scheme', '/admin/master/scheme-category', '/payment-history'];
    expect(governingRoute('/admin/master/scheme-category?x=1', routes)).toBe('/admin/master/scheme-category');
    expect(governingRoute('/admin/master/scheme/12', routes)).toBe('/admin/master/scheme');
    expect(governingRoute('/tenders', routes)).toBeNull();
  });
});

/** Every menu table of the seeded superAdmin role (GET /auth/permissions), by category id. */
const SUPER_ADMIN_TABLES: Record<number, string[]> = {
  2: ['BlacklistRevoke', 'Blacklists', 'RolePermissions', 'RoleTwoStepVerifications', 'Roles', 'UserRoles', 'UserTwoStepSecurityPins', 'Users', 'departmentUserManagement'],
  3: ['Holidays', 'MasterAnnexures', 'MasterBlocks', 'MasterCourses', 'MasterData', 'MasterDistricts', 'MasterSectors', 'MasterStates'],
  4: ['EoiAppeals', 'EoiApplications', 'EoiNotices', 'EoiResponses', 'EoiResultOrders', 'EoiResultsPublish'],
  5: ['OtrAuthorizedPersons', 'OtrBankDetails', 'OtrForm', 'OtrMeAuthorizedPerson', 'OtrMeBankDetails', 'OtrMeOrganisation', 'OtrMeRecordLimitation',
    'OtrMeRegistrationStatus', 'OtrMeSubmit', 'OtrMeUpdateLogs', 'OtrOrganisationDetails', 'OtrUpdateLogs'],
  6: ['FormManager', 'dynamicFormSubmissions', 'dynamicFormVersions', 'dynamicForms'],
  7: ['ReportAuditLogsSource', 'ReportDesigner', 'ReportEoiApplicationsSource', 'ReportManage', 'ReportPaymentsSource', 'ReportRuns',
    'ReportSensitiveData', 'ReportSourceManage', 'Reports'],
  8: ['EoiSanctionApprove', 'EoiSanctionOrders', 'SanctionOrderTemplates', 'SanctionTargetEdit'],
  9: ['Ipa', 'IpaPartialBatch', 'IpaPublish', 'IpaSign', 'IpaTemplates', 'Mou', 'MouTemplates'],
  10: ['Sdc', 'SdcDecide', 'SdcInspect', 'SdcInspectionAssign'],
  11: ['FinanceApprove', 'FinanceCourses', 'FinanceSchemes'],
  12: ['PaymentRefunds', 'PaymentTransactions']
};

describe('sidebar of a role holding every table (superAdmin)', () => {
  const state = toPermittedTablesState({
    categories: Object.keys(SUPER_ADMIN_TABLES).map(id => ({ id: +id, category: `Category ${id}` })),
    tables: Object.entries(SUPER_ADMIN_TABLES).flatMap(([id, names]) =>
      names.map(tableName => ({ tableName, tableCategoryId: +id, allowedMethods: ['GET', 'POST', 'PUT', 'DELETE'], enableInMenu: true })))
  });
  const items = buildNavGroups(state, TABLE_SCREENS, isScreenOptionTable).flatMap(g => g.items);

  it('shows each screen once and no two links with the same label', () => {
    const links = items.map(i => `${i.route}?${JSON.stringify(i.query ?? {})}`);
    expect(links.length).toBe(new Set(links).size);
    expect(items.length).toBe(new Set(items.map(i => i.label)).size);
  });

  it('gives no link to a table that is an option on another screen', () => {
    const linked = items.flatMap(i => i.tableNames);
    for (const option of ['BlacklistRevoke', 'EoiResultsPublish', 'OtrMeSubmit', 'dynamicForms', 'SanctionTargetEdit', 'IpaPartialBatch',
      'FinanceApprove', 'PaymentRefunds', 'ReportSensitiveData', 'ReportPaymentsSource']) {
      expect(linked).not.toContain(option);
    }
    expect(linked).toContain('ReportSourceManage');
    expect(isScreenOptionTable('ReportSourceManage')).toBe(false);
  });

  it('names a shared screen once instead of after every table', () => {
    const label = (route: string) => items.find(i => i.route === route)?.label;
    expect(label('/admin/ipa')).toBe('IPA Management');
    expect(label('/admin/sanction-orders')).toBe('Sanction Order Management');
    expect(label('/reports')).toBe('Reports');
    expect(label('/registration')).toBe('Organization Registration Form');
    expect(items.find(i => i.route === '/admin/ipa')?.tableNames).toEqual(['Ipa', 'IpaPublish', 'IpaSign', 'IpaTemplates']);
  });

  it('keeps the backend menu name over the screen label', () => {
    const renamed = toPermittedTablesState({
      categories: [{ id: 9, category: 'MoU & IPA' }],
      tables: [
        { tableName: 'Ipa', tableCategoryId: 9, allowedMethods: ['GET'], enableInMenu: true, menuCallingName: 'IPA Desk' },
        { tableName: 'IpaSign', tableCategoryId: 9, allowedMethods: ['GET'], enableInMenu: true }
      ]
    });
    expect(buildNavGroups(renamed, TABLE_SCREENS, isScreenOptionTable)[0].items.map(i => i.label)).toEqual(['IPA Desk & Ipa Sign']);
  });

  it('merges tables of one screen also when their categories differ', () => {
    const split = toPermittedTablesState({
      categories: [{ id: 8, category: 'Sanction Orders' }, { id: 4, category: 'EOI Management' }],
      tables: [
        { tableName: 'EoiSanctionOrders', tableCategoryId: 8, allowedMethods: ['GET'], enableInMenu: true },
        { tableName: 'EoiSanctionApprove', tableCategoryId: 4, allowedMethods: ['GET'], enableInMenu: true }
      ]
    });
    const groups = buildNavGroups(split, TABLE_SCREENS, isScreenOptionTable);
    expect(groups.map(g => g.items.map(i => i.route))).toEqual([['/admin/sanction-orders']]);
  });
});