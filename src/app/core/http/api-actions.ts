import type { ApiMethod, EndpointDef } from '../config/api.config';

/**
 * Row actions sent by the backend with each record:
 *
 *   "actions": {
 *     "view":   { "method": "GET",    "url": "/api/news/12" },
 *     "edit":   { "method": "PUT",    "url": "/api/news/12" },
 *     "status": { "method": "PATCH",  "url": "/api/news/12/status" },
 *     "delete": { "method": "DELETE", "url": "/api/news/12" }
 *   }
 *
 * The backend lists only what the signed-in role may do on that record, so a screen shows a button only when its
 * action is present and calls exactly the method and URL given (through HttpService, never fetch).
 */
export interface ApiAction {
  method: ApiMethod;
  url: string;
}

export type ApiActionName = 'view' | 'edit' | 'status' | 'delete' | (string & {});
export type ApiActions = Partial<Record<ApiActionName, ApiAction>>;

const METHODS: readonly ApiMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** A relative API path on our own backend ("/api/..." or "/..."); absolute and protocol-relative URLs are refused. */
function isOwnPath(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//') && !/[\s\\]/.test(url);
}

function toAction(value: unknown): ApiAction | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const method = typeof raw['method'] === 'string' ? raw['method'].trim().toUpperCase() : '';
  const url = typeof raw['url'] === 'string' ? raw['url'].trim() : '';
  if (!METHODS.includes(method as ApiMethod) || !isOwnPath(url)) return null;
  return { method: method as ApiMethod, url };
}

/** One `{ method, url }` object from the backend as an action, or null when it is not a valid one of our own API. */
export const parseApiAction: (value: unknown) => ApiAction | null = toAction;

/** The valid actions of a record, or null when the record carries no `actions` object (older APIs). */
export function actionsOf(record: unknown): ApiActions | null {
  if (!record || typeof record !== 'object') return null;
  const raw = (record as Record<string, unknown>)['actions'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const actions: ApiActions = {};
  for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
    const action = toAction(value);
    if (action) actions[name] = action;
  }
  return actions;
}

/** One action of a record, or null when the backend did not offer it. */
export function actionOf(record: unknown, name: ApiActionName): ApiAction | null {
  return actionsOf(record)?.[name] ?? null;
}

/**
 * The list-level actions of a response (`{ items, actions }` or `{ data: { items, actions } }`), or null when the
 * response carries none.
 */
export function listActionsOf(response: unknown): ApiActions | null {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return null;
  const own = actionsOf(response);
  if (own) return own;
  const data = (response as Record<string, unknown>)['data'];
  return data && typeof data === 'object' && !Array.isArray(data) ? actionsOf(data) : null;
}

const PLACEHOLDER = /\{([^{}\/?#]+)\}/g;

/** True for an action of one record given as a template, e.g. `/api/news/{id}`. */
export function isRecordTemplate(action: ApiAction): boolean {
  return /\{[^{}]+\}/.test(action.url);
}

/**
 * A templated action filled in for one record: each `{name}` becomes the record's `name` (case-insensitive), URL
 * encoded. Null when the record has no value for a placeholder.
 */
export function resolveAction(action: ApiAction, record: unknown): ApiAction | null {
  if (!record || typeof record !== 'object') return null;
  const row = record as Record<string, unknown>;
  const keys = Object.keys(row);
  let missing = false;
  const url = action.url.replace(PLACEHOLDER, (_, name: string) => {
    const key = keys.find(k => k.toLowerCase() === name.trim().toLowerCase());
    const value = key === undefined ? undefined : row[key];
    if (value === null || value === undefined || value === '' || typeof value === 'object') {
      missing = true;
      return '';
    }
    return encodeURIComponent(String(value));
  });
  return missing ? null : { method: action.method, url };
}

/**
 * The actions of one record: its own `actions` when it carries them, else the list's templated actions filled in for
 * it (`{ items, actions: { view: { url: "/api/news/{id}" } } }`). Null when neither exists (older APIs).
 */
export function recordActionsOf(record: unknown, listActions: ApiActions | null | undefined): ApiActions | null {
  // The record's own actions win; they too may be templates (GET /api/news/9 sends "edit": "/api/news/{id}").
  const own = actionsOf(record);
  const source = own ?? listActions;
  if (!source) return null;
  const actions: ApiActions = {};
  for (const [name, action] of Object.entries(source)) {
    if (!action) continue;
    if (!isRecordTemplate(action)) {
      // A fixed URL is the record's own; on the list it is a list action (e.g. create), not a row button.
      if (own) actions[name] = action;
      continue;
    }
    const resolved = resolveAction(action, record);
    if (resolved) actions[name] = resolved;
  }
  return actions;
}

/** The "add a record" action of a list: `create`, else `add`, else any POST action (never a per-record template). */
export function createActionOf(actions: ApiActions | null): ApiAction | null {
  if (!actions) return null;
  const listLevel = (a: ApiAction | undefined): a is ApiAction => !!a && !isRecordTemplate(a);
  for (const key of ['create', 'add']) {
    const action = actions[key];
    if (listLevel(action)) return action;
  }
  return Object.values(actions).find((a): a is ApiAction => listLevel(a) && a.method === 'POST') ?? null;
}

/**
 * The action as an endpoint for `HttpService.call`. The backend sends full paths ("/api/news/12"); the API base URL
 * already ends in "/api", so that prefix is dropped.
 */
export function actionEndpoint(action: ApiAction): EndpointDef {
  const path = action.url.replace(/^\/api(?=\/|$)/i, '') || '/';
  return { method: action.method, url: path };
}
