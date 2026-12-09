import { actionEndpoint, actionOf, actionsOf, createActionOf, listActionsOf, recordActionsOf, resolveAction } from './api-actions';

describe('api-actions', () => {
  const record = {
    id: 12,
    title: 'Notice 1',
    actions: {
      view: { method: 'GET', url: '/api/news/12' },
      edit: { method: 'put', url: '/api/news/12' },
      status: { method: 'PATCH', url: '/api/news/12/status' },
      delete: { method: 'DELETE', url: '/api/news/12' }
    }
  };

  it('reads every action the record offers, method in upper case', () => {
    expect(actionsOf(record)).toEqual({
      view: { method: 'GET', url: '/api/news/12' },
      edit: { method: 'PUT', url: '/api/news/12' },
      status: { method: 'PATCH', url: '/api/news/12/status' },
      delete: { method: 'DELETE', url: '/api/news/12' }
    });
    expect(actionOf(record, 'status')).toEqual({ method: 'PATCH', url: '/api/news/12/status' });
  });

  it('returns null without an actions object, and nothing for an action that is not offered', () => {
    expect(actionsOf({ id: 1 })).toBeNull();
    expect(actionsOf(null)).toBeNull();
    expect(actionOf({ id: 1, actions: { view: { method: 'GET', url: '/api/news/1' } } }, 'delete')).toBeNull();
  });

  it('drops actions with an unknown method or a URL outside our API', () => {
    const actions = actionsOf({
      actions: {
        view: { method: 'TRACE', url: '/api/news/1' },
        edit: { method: 'PUT', url: 'https://example.com/api/news/1' },
        delete: { method: 'DELETE', url: '//example.com/news/1' },
        status: { method: 'PATCH', url: '/api/news/1/status' }
      }
    });
    expect(actions).toEqual({ status: { method: 'PATCH', url: '/api/news/1/status' } });
  });

  it('finds the list-level create action, in the response or under data', () => {
    const create = { method: 'POST', url: '/api/news' };
    expect(createActionOf(listActionsOf({ items: [], actions: { create } }))).toEqual(create);
    expect(createActionOf(listActionsOf({ data: { items: [], actions: { add: create } } }))).toEqual(create);
    expect(createActionOf(listActionsOf({ items: [], actions: { upload: create } }))).toEqual(create);
    expect(listActionsOf({ items: [] })).toBeNull();
    expect(createActionOf(listActionsOf({ items: [], actions: {} }))).toBeNull();
  });

  describe('list-level actions with {placeholders} (the News list format)', () => {
    const list = {
      items: [{ id: 12, title: 'Notice 12', status: true }],
      actions: {
        add: { method: 'POST', url: '/api/news' },
        view: { method: 'GET', url: '/api/news/{id}' },
        edit: { method: 'PUT', url: '/api/news/{id}' },
        status: { method: 'PATCH', url: '/api/news/{id}/status' },
        delete: { method: 'DELETE', url: '/api/news/{id}' }
      }
    };
    const listActions = listActionsOf(list);

    it('fills the templates in for each record', () => {
      expect(recordActionsOf(list.items[0], listActions)).toEqual({
        view: { method: 'GET', url: '/api/news/12' },
        edit: { method: 'PUT', url: '/api/news/12' },
        status: { method: 'PATCH', url: '/api/news/12/status' },
        delete: { method: 'DELETE', url: '/api/news/12' }
      });
    });

    it('takes add as the create action, never a record template', () => {
      expect(createActionOf(listActions)).toEqual({ method: 'POST', url: '/api/news' });
      expect(createActionOf({ edit: { method: 'POST', url: '/api/news/{id}/copy' } })).toBeNull();
    });

    it('uses any field named in the template, encoded, and leaves out an action it cannot fill', () => {
      const templates = { view: { method: 'GET' as const, url: '/api/eoi/{eoiId}/orders/{OrderId}' } };
      expect(recordActionsOf({ eoiId: 3, orderId: 'a/b' }, templates)).toEqual({ view: { method: 'GET', url: '/api/eoi/3/orders/a%2Fb' } });
      expect(recordActionsOf({ eoiId: 3 }, templates)).toEqual({});
      expect(resolveAction(templates.view, { eoiId: 3, orderId: null })).toBeNull();
    });

    it('prefers the record\'s own actions, and gives null when there are none at all', () => {
      const own = { id: 1, actions: { view: { method: 'GET', url: '/api/news/1' } } };
      expect(recordActionsOf(own, listActions)).toEqual({ view: { method: 'GET', url: '/api/news/1' } });
      expect(recordActionsOf({ id: 1 }, null)).toBeNull();
    });

    it('fills in the record\'s own templated actions (a "view" response)', () => {
      const detail = {
        id: 9,
        actions: { edit: { method: 'PUT', url: '/api/news/{id}' }, status: { method: 'PATCH', url: '/api/news/{id}/status' } }
      };
      expect(recordActionsOf(detail, null)).toEqual({
        edit: { method: 'PUT', url: '/api/news/9' },
        status: { method: 'PATCH', url: '/api/news/9/status' }
      });
    });
  });

  it('turns an action into an endpoint relative to the API base URL', () => {
    expect(actionEndpoint({ method: 'PATCH', url: '/api/news/12/status' })).toEqual({ method: 'PATCH', url: '/news/12/status' });
    expect(actionEndpoint({ method: 'GET', url: '/news/12' })).toEqual({ method: 'GET', url: '/news/12' });
  });
});
