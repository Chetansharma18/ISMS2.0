import '@angular/compiler';
import { describe, it, expect, beforeEach } from 'vitest';
import { ChangeDetectorRef, createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { Observable, Subject, of, throwError } from 'rxjs';
import { MasterCrudPageComponent } from './master-crud-page.component';
import { MasterCrudConfig } from './master-crud.types';
import { DataEngineService, ResourceRepository } from '../../../core/services/data-engine.service';
import { TableAccessService } from '../../../core/permissions/table-access.service';
import { HttpService } from '../../../core/http/http.service';
import type { EndpointDef } from '../../../core/config/api.config';

interface Row {
  id: string;
  name: string;
  status?: string;
}

interface Call {
  kind: 'update' | 'setStatus';
  id: string | number;
  arg: unknown;
}

describe('MasterCrudPageComponent: Active / Inactive switch', () => {
  let calls: Call[];
  let reply: () => Observable<Row>;
  let statusEndpoint: boolean;

  const rows = (): Row[] => [
    { id: '1', name: 'Row 1', status: 'Active' },
    { id: '2', name: 'Row 2', status: 'Inactive' }
  ];

  const repo: ResourceRepository<Row> = {
    list: () => of({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    getAll: () => of(rows()),
    getById: () => of(rows()[0]),
    create: () => of(rows()[0]),
    update: (id, patch) => {
      calls.push({ kind: 'update', id, arg: patch });
      return reply();
    },
    delete: () => of(true),
    setStatus: (id, active) => {
      calls.push({ kind: 'setStatus', id, arg: active });
      return reply();
    }
  };

  beforeEach(() => {
    calls = [];
    statusEndpoint = true;
    reply = () => of({ id: '1', name: 'Row 1' });
  });

  function create(config: Partial<MasterCrudConfig<Row>> = {}): MasterCrudPageComponent<Row> {
    const dataEngine = {
      for: () => repo,
      isMock: () => false,
      hasStatusEndpoint: () => statusEndpoint
    };
    const injector = createEnvironmentInjector(
      [
        { provide: DataEngineService, useValue: dataEngine },
        { provide: TableAccessService, useValue: { can: () => true, canDataKey: () => true } },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } }
      ],
      null as any
    );
    const comp = runInInjectionContext(injector, () => new MasterCrudPageComponent<Row>());
    comp.config = {
      dataKey: 'SECTORS',
      entityLabel: 'Row',
      title: 'Rows',
      searchPlaceholder: '',
      searchFields: ['name'],
      itemUnit: 'rows',
      columns: [{ key: 'name', label: 'Name' }],
      hasStatus: true,
      fields: [],
      createDefaults: () => ({}),
      buildPayload: () => ({}),
      ...config
    };
    comp.ngOnInit();
    return comp;
  }

  it('calls the status endpoint and changes the row once it is saved', () => {
    const comp = create();
    comp.toggleStatus(comp.items()[0]);

    expect(calls).toEqual([{ kind: 'setStatus', id: '1', arg: false }]);
    expect(comp.items()[0].status).toBe('Inactive');
    expect(comp.isStatusSaving(comp.items()[0])).toBe(false);

    comp.toggleStatus(comp.items()[1]);
    expect(calls[1]).toEqual({ kind: 'setStatus', id: '2', arg: true });
    expect(comp.items()[1].status).toBe('Active');
  });

  it('keeps the row as it was when the call fails', () => {
    reply = () => throwError(() => new Error('District is inactive'));
    const comp = create();
    comp.toggleStatus(comp.items()[0]);

    expect(comp.items()[0].status).toBe('Active');
    expect(comp.isStatusSaving(comp.items()[0])).toBe(false);
  });

  it('ignores clicks while the switch is being saved', () => {
    const pending = new Subject<Row>();
    reply = () => pending;
    const comp = create();
    comp.toggleStatus(comp.items()[0]);
    expect(comp.isStatusSaving(comp.items()[0])).toBe(true);
    comp.toggleStatus(comp.items()[0]);
    expect(calls).toHaveLength(1);
    expect(comp.items()[0].status).toBe('Active');

    pending.next({ id: '1', name: 'Row 1' });
    pending.complete();
    expect(comp.items()[0].status).toBe('Inactive');
    expect(comp.isStatusSaving(comp.items()[0])).toBe(false);
  });

  it('saves { status } with the normal update when the resource has no status endpoint', () => {
    statusEndpoint = false;
    const comp = create({ toApiPayload: (payload, current) => ({ name: current?.name, isActive: payload.status !== 'Inactive' }) });
    comp.toggleStatus(comp.items()[0]);

    expect(calls).toEqual([{ kind: 'update', id: '1', arg: { name: 'Row 1', isActive: false } }]);
    expect(comp.items()[0].status).toBe('Inactive');
  });

  it('uses the update of a screen-supplied repository (generic module page)', () => {
    const comp = create({ repository: repo });
    comp.toggleStatus(comp.items()[1]);

    expect(calls).toEqual([{ kind: 'update', id: '2', arg: { status: 'Active' } }]);
    expect(comp.items()[1].status).toBe('Active');
  });
});

describe('MasterCrudPageComponent: buttons and calls from the record actions', () => {
  type ActionRow = { id: string; name: string; status?: string; actions?: Record<string, { method: string; url: string }> };
  let httpCalls: { endpoint: EndpointDef; body: unknown }[];
  let repoCalls: string[];

  const repo: ResourceRepository<ActionRow> = {
    list: () => of({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 }),
    getAll: () => of([]),
    getById: () => of({ id: '1', name: 'Row 1' }),
    create: () => of({ id: '1', name: 'Row 1' }),
    update: id => { repoCalls.push(`update ${id}`); return of({ id: String(id), name: 'Row' }); },
    delete: id => { repoCalls.push(`delete ${id}`); return of(true); }
  };

  function create(config: Partial<MasterCrudConfig<ActionRow>> = {}): MasterCrudPageComponent<ActionRow> {
    httpCalls = [];
    repoCalls = [];
    const http = {
      call: (endpoint: EndpointDef, options: { body?: unknown } = {}) => {
        httpCalls.push({ endpoint, body: options.body });
        return of({});
      }
    };
    const injector = createEnvironmentInjector(
      [
        { provide: DataEngineService, useValue: { for: () => repo, isMock: () => false, hasStatusEndpoint: () => false } },
        { provide: TableAccessService, useValue: { can: () => true, canDataKey: () => true } },
        { provide: HttpService, useValue: http },
        { provide: ChangeDetectorRef, useValue: { markForCheck: () => {} } }
      ],
      null as any
    );
    const comp = runInInjectionContext(injector, () => new MasterCrudPageComponent<ActionRow>());
    comp.config = {
      dataKey: 'MODULE_News',
      entityLabel: 'News',
      title: 'News',
      searchPlaceholder: '',
      searchFields: ['name'],
      itemUnit: 'records',
      columns: [{ key: 'name', label: 'Name' }],
      hasStatus: true,
      showDeleteAction: true,
      repository: repo,
      fields: [],
      createDefaults: () => ({}),
      buildPayload: () => ({}),
      ...config
    };
    comp.ngOnInit();
    return comp;
  }

  const withActions = (actions: ActionRow['actions']): ActionRow => ({ id: '12', name: 'Notice 12', status: 'Active', actions });

  it('shows only the buttons the record offers', () => {
    const comp = create() as any;
    const viewOnly = withActions({ view: { method: 'GET', url: '/api/news/12' } });
    expect(comp.canViewItem(viewOnly)).toBe(true);
    expect(comp.canEditItem(viewOnly)).toBe(false);
    expect(comp.canToggleStatusItem(viewOnly)).toBe(false);
    expect(comp.canDeleteItem(viewOnly)).toBe(false);

    const all = withActions({
      view: { method: 'GET', url: '/api/news/12' },
      edit: { method: 'PUT', url: '/api/news/12' },
      status: { method: 'PATCH', url: '/api/news/12/status' },
      delete: { method: 'DELETE', url: '/api/news/12' }
    });
    expect([comp.canEditItem(all), comp.canToggleStatusItem(all), comp.canDeleteItem(all)]).toEqual([true, true, true]);
  });

  it('shows the status switch only when the backend sends status, whatever the screen settings', () => {
    const editOnly = withActions({ edit: { method: 'PUT', url: '/api/news/12' } });
    const withStatus = withActions({ edit: { method: 'PUT', url: '/api/news/12' }, status: { method: 'PATCH', url: '/api/news/12/status' } });
    const comp = create({ hideStatusToggle: true }) as any;
    expect(comp.canToggleStatusItem(editOnly)).toBe(false);
    expect(comp.canToggleStatusItem(withStatus)).toBe(true);
    // Without actions the screen setting still applies.
    expect(comp.canToggleStatusItem({ id: '1', name: 'Row 1', status: 'Active' })).toBe(false);
  });

  it('shows Add with the POST permission, unless the list sent actions without a create', () => {
    expect((create() as any).canAdd()).toBe(true);
    expect((create({ createAction: { method: 'POST', url: '/api/news' } }) as any).canAdd()).toBe(true);
    expect((create({ createAction: null }) as any).canAdd()).toBe(false);
  });

  it('switches status with the record\'s own status action and body', () => {
    const comp = create({ statusBody: active => ({ status: active }) });
    const row = withActions({ status: { method: 'PATCH', url: '/api/news/12/status' } });
    comp.items.set([row]);
    comp.toggleStatus(row);

    expect(httpCalls).toEqual([{ endpoint: { method: 'PATCH', url: '/news/12/status' }, body: { status: false } }]);
    expect(repoCalls).toEqual([]);
    expect(comp.items()[0].status).toBe('Inactive');
  });

  it('falls back to the repository when the record has no actions', () => {
    const comp = create();
    const row: ActionRow = { id: '3', name: 'Row 3', status: 'Active' };
    comp.items.set([row]);
    comp.toggleStatus(row);

    expect(httpCalls).toEqual([]);
    expect(repoCalls).toEqual(['update 3']);
  });
});
