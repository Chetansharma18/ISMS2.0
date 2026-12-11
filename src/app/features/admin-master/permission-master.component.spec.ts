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
          if (opts.params?.['filter']) {
            return of({
              items: [],
              totalPages: 1,
              availableFilters: [
                { key: 'roleId', options: [{ label: 'superAdmin', value: 1 }, { label: 'admin', value: 2 }] },
                { key: 'tableName', options: ['MasterSectors', 'News', 'Users'] }
              ]
            });
          }
          const roleId = Number(opts.params?.['roleId']);
          return of({ items: rows.filter(r => r.roleId === roleId), totalPages: 1 });
        }
        if (endpoint.method === 'POST' && url === '/roles/permissions') {
          const created = { id: 100 + rows.length, roleName: '', ...opts.body };
          rows.push(created);
          return of(created);
        }
        if (endpoint.method === 'PUT') {
          const target = rows.find(r => r.id === Number(opts.id));
          Object.assign(target, opts.body);
          return of(target);
        }
        if (endpoint.method === 'PATCH') {
          const target = rows.find(r => r.id === Number(opts.id));
          target.status = opts.body.status;
          return of(target);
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

  it('takes the roles and tables from availableFilters and shows no rows until a role is chosen', () => {
    const comp = create();
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/roles/permissions', params: expect.objectContaining({ filter: true }) });
    expect(comp.roleOptions().map(o => [o.value, o.label])).toEqual([['1', 'superAdmin'], ['2', 'admin']]);
    expect(comp.tableOptions().map(o => o.value)).toEqual(['MasterSectors', 'News', 'Users']);
    expect(comp.visibleRows()).toEqual([]);
  });

  it('reads the chosen role\'s rows with ?roleId=', () => {
    const comp = create();
    comp.setFilterValues({ role: 'admin' });
    expect(comp.roleFilter()).toBe('2');
    expect(calls.at(-1)).toMatchObject({ method: 'GET', params: expect.objectContaining({ roleId: '2' }) });
    expect(comp.visibleRows().map(r => [r.tableName, r.sNo, r.menuCallingName])).toEqual([['MasterSectors', 1, 'Sectors']]);
    comp.setFilterValues({});
    expect(comp.visibleRows()).toEqual([]);
  });

  it('adds new tables with POST and updates a table the role already has with PUT', () => {
    const comp = create();
    comp.setFilterValues({ role: 'admin' });
    comp.openAdd();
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
    expect(comp.visibleRows().map(r => r.tableName)).toEqual(['MasterSectors', 'News']);
    expect(refreshes).toBe(1);
  });

  it('saves an access tick and the menu fields with PUT {id}', () => {
    const comp = create();
    comp.setFilterValues({ role: 'superAdmin' });
    comp.toggleAccess(comp.visibleRows()[0], 'post', { target: { checked: true } } as any);
    expect(calls.at(-2)).toMatchObject({ method: 'PUT', url: '/roles/permissions/10' });
    expect(comp.visibleRows()[0].post).toBe(true);

    comp.toggleMenu(comp.visibleRows()[0], true);
    comp.saveMenuName(comp.visibleRows()[0], '  Portal Users ');
    const puts = calls.filter(c => c.method === 'PUT');
    expect(puts.at(-1)?.body).toEqual(expect.objectContaining({ enableInMenu: true, menuCallingName: 'Portal Users' }));

    comp.saveMenuName(comp.visibleRows()[0], 'Portal Users');
    expect(calls.filter(c => c.method === 'PUT')).toHaveLength(puts.length); // unchanged: not saved again
  });

  it('switches a permission off with PATCH {id}/status (there is no delete)', () => {
    const comp = create();
    comp.setFilterValues({ role: 'superAdmin' });
    comp.toggleStatus(comp.visibleRows()[0]);
    expect(calls.find(c => c.method === 'PATCH')).toMatchObject({ url: '/roles/permissions/10/status', body: { status: false } });
    expect(comp.visibleRows()[0].status).toBe(false);
    expect(calls.some(c => c.method === 'DELETE')).toBe(false);
  });

  it('refuses to leave a permission without any access right', () => {
    const comp = create();
    comp.setFilterValues({ role: 'admin' });
    const target = { checked: false };
    comp.toggleAccess(comp.visibleRows()[0], 'get', { target } as any); // only View
    expect(calls.some(c => c.method === 'PUT')).toBe(false);
    expect(target.checked).toBe(true);
  });

  it('validates the add dialog', () => {
    const comp = create();
    comp.openAdd();
    comp.submit();
    expect(comp.submitted()).toBe(true);
    expect(calls.some(c => c.method === 'POST')).toBe(false);
  });
});
