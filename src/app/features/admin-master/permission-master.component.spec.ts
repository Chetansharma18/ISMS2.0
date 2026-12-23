import '@angular/compiler';
import { describe, it, expect, beforeEach } from 'vitest';
import { createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { of, throwError } from 'rxjs';
import { PermissionMasterComponent } from './permission-master.component';
import { HttpService } from '../../core/http/http.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import type { EndpointDef } from '../../core/config/api.config';

/** One RolePermissionDetailDto row of /api/roles/permissions. */
const row = (id: number, roleId: number, roleName: string, tableName: string, extra: Record<string, unknown> = {}) => ({
  id,
  roleId,
  roleName,
  tableName,
  status: true,
  methodAllowGet: true,
  methodAllowPost: false,
  methodAllowPut: false,
  enableInMenu: false,
  menuCallingName: null,
  ...extra
});

interface Call {
  url: string;
  method: string;
  id?: string | number;
  params?: Record<string, unknown>;
  body?: any;
}

describe('PermissionMasterComponent (/api/roles/permissions)', () => {
  let rows: any[];
  let calls: Call[];
  let refreshes: number;

  beforeEach(() => {
    calls = [];
    refreshes = 0;
    rows = [
      row(10, 1, 'superAdmin', 'Users', { methodAllowPut: true }),
      row(20, 2, 'admin', 'MasterSectors', { enableInMenu: true, menuCallingName: 'Sectors' })
    ];
  });

  function create(): PermissionMasterComponent {
    const http = {
      call: (endpoint: EndpointDef, opts: { id?: string | number; params?: Record<string, unknown>; body?: any } = {}) => {
        const url = typeof endpoint.url === 'function' ? endpoint.url(opts.id ?? '') : endpoint.url;
        calls.push({ url, method: endpoint.method, id: opts.id, params: opts.params, body: opts.body });
        if (endpoint.method === 'GET' && url === '/roles/permissions') {
          // Like the backend: no rows until a filter (search, processId, roleId, tableName, status) is sent.
          const p = opts.params ?? {};
          const anyFilter = ['search', 'processId', 'roleId', 'tableName', 'status'].some(k => p[k] !== undefined);
          const roleId = p['roleId'] !== undefined ? Number(p['roleId']) : null;
          // processId 5 = "Register and fill OTR": tables Users and News.
          const processTables = p['processId'] !== undefined ? ['users', 'news'] : null;
          const items = anyFilter
            ? rows.filter(r => (roleId === null || r.roleId === roleId) && (!processTables || processTables.includes(r.tableName.toLowerCase())))
            : [];
          const granted = (t: string) => roleId === null ? null : rows.some(r => r.roleId === roleId && r.tableName === t);
          const process = p['processId'] !== undefined
            ? {
                process: {
                  id: 5,
                  processName: 'Register and fill OTR',
                  description: 'Users: View. News: View + Add.',
                  tables: ['Users', 'News'].map((t, i) => ({ tableId: i + 1, tableName: t, sortOrder: i, granted: granted(t) })),
                  missingTables: roleId === null ? [] : ['Users', 'News'].filter(t => !granted(t)),
                  nextStep: 'server text'
                }
              }
            : {};
          return of({
            items,
            page: Number(opts.params?.['page'] ?? 1),
            pageSize: Number(opts.params?.['pageSize'] ?? 10),
            totalCount: items.length,
            totalPages: 1,
            ...process,
            ...(opts.params?.['filter']
              ? {
                  availableFilters: [
                    { key: 'processId', type: 'select', label: 'Process', options: [{ label: 'Register and fill OTR', value: 5 }] },
                    { key: 'search', type: 'text', label: 'Search' },
                    { key: 'roleId', type: 'select', label: 'Role', options: [{ label: 'superAdmin', value: 1 }, { label: 'admin', value: 2 }] },
                    { key: 'tableName', type: 'select', label: 'Table', options: ['MasterSectors', 'News', 'Users'] },
                    { key: 'status', type: 'boolean', label: 'Status', options: [{ label: 'Active', value: true }, { label: 'Inactive', value: false }] }
                  ]
                }
              : {})
          });
        }
        if (endpoint.method === 'POST' && url === '/roles/permissions') {
          const created = { id: 100 + rows.length, roleName: opts.body.roleId === 2 ? 'admin' : '', ...opts.body };
          rows.push(created);
          return of({ ...created });
        }
        if (endpoint.method === 'PUT' || endpoint.method === 'PATCH') {
          const target = rows.find(r => r.id === Number(opts.id));
          if (!target) return throwError(() => new Error('not found'));
          Object.assign(target, endpoint.method === 'PATCH' ? { status: opts.body.status } : opts.body);
          return of({ ...target });
        }
        return throwError(() => new Error('unexpected call ' + endpoint.method + ' ' + url));
      }
    };
    const access = { can: () => true, tables: () => [], refresh: () => refreshes++ };
    const injector = createEnvironmentInjector(
      [{ provide: HttpService, useValue: http }, { provide: TableAccessService, useValue: access }, NotificationService],
      null as any
    );
    return runInInjectionContext(injector, () => new PermissionMasterComponent());
  }

  /** The screen with the Status filter set to Active, so the backend sends every role's rows. */
  function createFiltered(): PermissionMasterComponent {
    const comp = create();
    comp.setFilters({ status: 'true' });
    comp.loadPage(1);
    return comp;
  }

  it('first reads only the filters: no rows until a filter is chosen', () => {
    const comp = create();
    expect(calls).toHaveLength(1);
    expect(calls[0].params).toEqual({ page: 1, pageSize: 10, filter: true });
    expect(comp.hasActiveFilter()).toBe(false);
    expect(comp.rows()).toEqual([]);
    expect(comp.serverFilters()).toHaveLength(5);
    expect(comp.processHelp()).toBeNull();
  });

  it('builds the filter bar from availableFilters and shows the filtered rows', () => {
    const comp = createFiltered();
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/roles/permissions', params: expect.objectContaining({ filter: true, page: 1 }) });
    expect(calls.at(-1)?.params).toEqual({ page: 1, pageSize: 10, status: 'true' });
    expect(comp.hasActiveFilter()).toBe(true);
    expect(comp.serverFilters().map(f => [f.key, f.type, !!f.searchable])).toEqual([
      ['processId', 'select', true],
      ['search', 'text', false],
      ['roleId', 'select', true],
      ['tableName', 'select', true],
      ['status', 'select', true]
    ]);
    expect(comp.roleOptions().map(o => [o.value, o.label])).toEqual([['1', 'superAdmin'], ['2', 'admin']]);
    expect(comp.tableOptions().map(o => o.value)).toEqual(['MasterSectors', 'News', 'Users']);
    expect(comp.rows().map(r => [r.sNo, r.roleName, r.tableName])).toEqual([[1, 'superAdmin', 'Users'], [2, 'admin', 'MasterSectors']]);
    expect(comp.totalCount()).toBe(2);
  });

  it('sends the chosen filters back as query parameters and asks for the filters only once', async () => {
    const comp = create();
    comp.setFilters({ roleId: '2', unknownKey: 'x', search: '' });
    await new Promise(r => setTimeout(r, 450));
    const last = calls.at(-1)!;
    expect(last.params).toEqual({ page: 1, pageSize: 10, roleId: '2' });
    expect(comp.rows().map(r => [r.tableName, r.menuCallingName])).toEqual([['MasterSectors', 'Sectors']]);
  });

  it('adds new tables with POST and updates a table the role already has with PUT', () => {
    const comp = createFiltered();
    comp.openAdd();
    comp.form.roleId = '2';
    comp.form.tables = ['News', 'MasterSectors'];
    comp.form.post = true;
    comp.submit();

    const post = calls.find(c => c.method === 'POST');
    expect(post?.body).toEqual(
      expect.objectContaining({ roleId: 2, tableName: 'News', methodAllowGet: true, methodAllowPost: true, status: true })
    );
    const put = calls.find(c => c.method === 'PUT');
    expect(put?.url).toBe('/roles/permissions/20');
    expect(put?.body).toEqual(expect.objectContaining({ methodAllowPost: true }));
    expect(comp.modalOpen()).toBe(false);
    // No new fetch: the created row goes on top, the updated one is replaced where it is.
    const lists = calls.filter(c => c.method === 'GET' && c.params?.['page'] !== undefined && c.params?.['pageSize'] === 10);
    expect(lists).toHaveLength(2); // the first load and the filtered one, none after the save
    expect(comp.rows().map(r => [r.sNo, r.tableName, r.roleName, r.post])).toEqual([
      [1, 'News', 'admin', true],
      [2, 'Users', 'superAdmin', false],
      [3, 'MasterSectors', 'admin', true]
    ]);
    expect(comp.totalCount()).toBe(3);
    expect(refreshes).toBe(1);
  });

  it('shows the saved row from the PUT answer without reading the list again', () => {
    const comp = createFiltered();
    const before = calls.length;
    comp.toggleAccess(users(comp), 'post', { target: { checked: true } } as any);
    expect(calls.slice(before).map(c => c.method)).toEqual(['PUT']);
    expect(users(comp)).toMatchObject({ post: true, sNo: 1, roleName: 'superAdmin' });
  });

  it('puts a row back to its saved values when the save fails', () => {
    const comp = createFiltered();
    rows[0].id = 999; // the backend no longer finds row 10: PUT fails
    const shown = users(comp);
    comp.toggleAccess(shown, 'post', { target: { checked: true } } as any);
    expect(comp.saving()).toBe(false);
    expect(users(comp)).toMatchObject({ post: false });
    expect(users(comp)).not.toBe(shown); // redrawn, so the ticked checkbox is cleared
  });

  const users = (comp: PermissionMasterComponent) => comp.rows().find(r => r.id === 10)!;

  it('saves an access tick and the menu fields with PUT {id}', () => {
    const comp = createFiltered();
    comp.toggleAccess(users(comp), 'post', { target: { checked: true } } as any);
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/roles/permissions/10' });
    expect(users(comp).post).toBe(true);

    comp.toggleMenu(users(comp), true);
    comp.saveMenuName(users(comp), '  Portal Users ');
    const puts = calls.filter(c => c.method === 'PUT');
    expect(puts.at(-1)?.body).toEqual(expect.objectContaining({ enableInMenu: true, menuCallingName: 'Portal Users' }));

    comp.saveMenuName(users(comp), 'Portal Users');
    expect(calls.filter(c => c.method === 'PUT')).toHaveLength(puts.length); // unchanged: not saved again
  });

  it('switches a permission off with PATCH {id}/status (there is no delete)', () => {
    const comp = createFiltered();
    comp.toggleStatus(users(comp));
    expect(calls.find(c => c.method === 'PATCH')).toMatchObject({ url: '/roles/permissions/10/status', body: { status: false } });
    expect(users(comp).status).toBe(false);
    expect(calls.some(c => c.method === 'DELETE')).toBe(false);
  });

  it('saves a permission with every access right unticked', () => {
    const comp = createFiltered();
    comp.toggleAccess(comp.rows().find(r => r.id === 20)!, 'get', { target: { checked: false } } as any); // only View
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: '/roles/permissions/20' });
    expect(calls.at(-1)?.body).toEqual(expect.objectContaining({ methodAllowGet: false }));
  });

  it('shows the process help, offers the missing tables and ticks them off after adding', () => {
    const comp = create();
    comp.setFilters({ processId: '5', roleId: '1' });
    comp.loadPage(1);
    expect(calls.at(-1)?.params).toEqual({ page: 1, pageSize: 10, processId: '5', roleId: '1' });
    expect(comp.rows().map(r => r.tableName)).toEqual(['Users']);
    const help = comp.processHelp()!;
    expect(help.missingTables).toEqual(['News']);

    comp.openAddForProcess(help);
    expect(comp.form.roleId).toBe('1');
    expect(comp.form.tables).toEqual(['News']);
    comp.submit();
    expect(calls.find(c => c.method === 'POST')?.body).toEqual(expect.objectContaining({ roleId: 1, tableName: 'News' }));
    expect(comp.rows().map(r => r.tableName)).toEqual(['News', 'Users']);
    expect(comp.processHelp()?.missingTables).toEqual([]);
    expect(comp.processHelp()?.tables.map(t => t.granted)).toEqual([true, true]);
    expect(comp.processHelp()?.nextStep).toContain('Every feature of this process is granted');
  });

  it('hides the Role column while a role is picked in the filter', () => {
    const comp = createFiltered();
    expect(comp.columns().map(c => c.key)).toContain('roleName');
    comp.setFilters({ status: 'true', roleId: '1' });
    expect(comp.columns().map(c => c.key)).not.toContain('roleName');
    comp.setFilters({ status: 'true' });
    expect(comp.columns().map(c => c.key)).toContain('roleName');
  });

  it('add dialog: a role marks its granted tables, a process fills in the missing ones, presets set the ticks', () => {
    const comp = createFiltered();
    comp.openAdd();
    comp.pickDialogRole('1'); // superAdmin has Users
    expect(comp.tableOptions().find(o => o.value === 'Users')?.label).toContain('(already granted)');

    comp.pickDialogProcess('5'); // Users + News
    expect(comp.form.tables).toEqual(['News']);
    expect(comp.dialogProcess()?.description).toContain('News');

    comp.form.tables = ['News', 'Users'];
    expect((comp as any).alreadyGranted()).toEqual(['Users']);

    (comp as any).applyPreset({ label: 'Full access', get: true, post: true, put: true });
    expect([comp.form.get, comp.form.post, comp.form.put]).toEqual([true, true, true]);

    comp.pickDialogProcess('');
    expect(comp.dialogProcess()).toBeNull();
    expect(comp.form.tables).toEqual(['News', 'Users']); // clearing the process keeps the picked tables
  });

  it('shows no checkbox for a method the backend returns as null', () => {
    rows.push(row(30, 1, 'superAdmin', 'Renamed Audit Logs', { methodAllowPost: null, methodAllowPut: null }));
    const comp = createFiltered();
    const audit = comp.rows().find(r => r.id === 30)!;
    expect([audit.get, audit.post, audit.put]).toEqual([true, null, null]);

    comp.openEdit(audit);
    expect(['get', 'post', 'put'].map(k => (comp as any).methodExists(k))).toEqual([true, false, false]);
    expect((comp as any).presetsApply()).toBe(false);

    comp.openAdd();
    expect((comp as any).methodExists('post')).toBe(true);
    expect((comp as any).presetsApply()).toBe(true);
  });

  it('validates the add dialog', () => {
    const comp = create();
    comp.openAdd();
    comp.submit();
    expect(comp.submitted()).toBe(true);
    expect(calls.some(c => c.method === 'POST')).toBe(false);
  });
});
