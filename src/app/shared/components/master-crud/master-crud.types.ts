import { TableColumn } from '../table/table.types';

/**
 * 'boolean': an on / off switch. 'url': an http(s) address. 'file': one file (the form value is the `File`), checked
 * against `allowedExtensions` and `maxFileSizeMb`.
 */
export type MasterFieldType =
  | 'text' | 'number' | 'textarea' | 'select' | 'multiselect' | 'permissions' | 'boolean' | 'url' | 'file' | 'date';

export interface MasterFieldConfig<T = any> {
  /** Key on the form data object (not necessarily the same as the entity key) */
  key: string;
  label: string;
  type: MasterFieldType;
  required?: boolean;
  placeholder?: string;
  /** Minimum length of a text value (trimmed). */
  minLength?: number;
  maxLength?: number;
  /** 'file': allowed extensions with the dot, e.g. ['.pdf', '.png']. */
  allowedExtensions?: string[];
  /** 'file': largest allowed size in MB. */
  maxFileSizeMb?: number;
  /** 'date': earliest / latest selectable day (yyyy-mm-dd). The value is a yyyy-mm-dd string. */
  minDate?: string;
  maxDate?: string;
  /** Minimum numeric value (only used for type: 'number') */
  min?: number;
  max?: number;
  /** Static options, or a function returning options (used for 'select'/'permissions') */
  options?: string[] | (() => string[]);
  /** Options whose displayed label differs from the sent value (e.g. `{ value: '1', label: 'Own', prefix: '1' }`). */
  choices?: { value: string; label: string; prefix?: string }[];
  uppercase?: boolean;
  rows?: number;
  /** Column span out of a 3-column responsive grid (1, 2 or 3). Defaults to 3 (full width). */
  colSpan?: 1 | 2 | 3;
  /** Set on Add only: shown read-only on Edit (e.g. a role name). Text, number, url, date and select fields. */
  lockedOnEdit?: boolean;
  /** Shown disabled and never sent (the backend marked it read-only, e.g. a role name on its Edit form). */
  readOnly?: boolean;
  /** A short help line under the field. */
  hint?: string;
}

export interface MasterFilterConfig {
  key: string;
  label: string;
  /** 'text': a typed value (e.g. a backend `search` filter). */
  type?: 'select' | 'date' | 'text';
  options?: string[] | (() => string[]);
  /** Options whose sent value differs from the label (e.g. backend `{ label: 'Active', value: true }`). */
  choices?: { value: string; label: string }[];
  placeholder?: string;
  /** 'select' only: a search box inside the dropdown to find an option by typing (long lists such as roles, tables). */
  searchable?: boolean;
}

/** One page request of a server-paged list (backend filters, see `MasterCrudConfig.serverList`). */
export interface ServerListQuery {
  page: number;
  pageSize: number;
  /** The selected filter values by the backend's filter key (empty values left out). */
  filters: Record<string, string>;
  /** True when the screen has no filter definitions yet: ask the backend for them (`filter=true`). */
  includeFilters: boolean;
}

/** One page of a server-paged list. */
export interface ServerListPage<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  /** The filters the backend offers, when it sent them (only asked for once, see `includeFilters`). */
  filters?: MasterFilterConfig[];
}

/** An Add form the backend describes (e.g. GET /api/news/form): its fields, starting values and how to send it. */
export interface MasterAddForm {
  /** Heading of the form, e.g. "Add News". */
  title?: string;
  fields: MasterFieldConfig[];
  /** Starting values by field key (the backend's `defaultValue`s). */
  defaults: Record<string, unknown>;
  /** Edit form: the record's current values as the backend sent them with the form (they win over the row's). */
  values?: Record<string, unknown>;
  /**
   * Sends the entered values (by field key; a 'file' field holds its `File`) to the form's own submit action, or to
   * `action` when given (Edit: the record's "edit" action, e.g. PUT /api/news/9), in the form's content type.
   */
  submit: (
    values: Record<string, unknown>, action?: import('../../../core/http/api-actions').ApiAction
  ) => import('rxjs').Observable<unknown>;
}

export interface MasterCrudConfig<T extends { id: string; status?: string } = any> {
  /**
   * Display mode for Add/Edit form and View Details:
   * - 'modal' (default): opens centered popup modal dialogs
   * - 'screen': seamlessly switches the current page view into an in-screen form/detail view with Back button,
   *   ideal when there is extensive information (like Course Master with 12+ fields).
   */
  displayMode?: 'modal' | 'screen';
  /** DataEngineService resource key, e.g. 'SECTORS', 'DESIGNATIONS' */
  dataKey: string;
  /** Human label for the entity, e.g. "Sector", "Designation" */
  entityLabel: string;
  /** Page title shown in the header, e.g. "Sector Master" */
  title: string;
  /** Optional subtitle shown in the header */
  subtitle?: string;
  /** Optional custom breadcrumbs shown in the header */
  breadcrumbs?: { label: string; url?: string }[];
  /** Placeholder for the search box */
  searchPlaceholder: string;
  /** Raw item fields to match against when searching */
  searchFields: (keyof T & string)[];
  /** Unit label used in the table pagination footer, e.g. "sectors" */
  itemUnit: string;
  /** Table column definitions (status/action columns are handled automatically) */
  columns: TableColumn<T>[];
  /**
   * Adds the Created At / Updated At columns (hidden until the user ticks them in the filter bar's "Columns")
   * and the date range filter. Defaults to true; false for records without those dates.
   */
  auditColumns?: boolean;
  /** Keys of columns whose values are string[] and should render as pill tags */
  tagsColumns?: string[];
  /** Optional custom cell templates keyed by column key */
  customTemplates?: Record<string, import('@angular/core').TemplateRef<unknown>>;
  /** Whether this entity supports an Active/Inactive status toggle */
  hasStatus?: boolean;
  /** Primary submit button label in the modal (defaults to 'Save') */
  primaryActionLabel?: string;
  /**
   * Add only: a second save button with this label (e.g. "Save & Assign") that saves and then opens the new
   * record's View, so the next step (e.g. a role's permissions, see `viewExtra`) can be done at once.
   */
  saveAndViewLabel?: string;
  /**
   * With `saveAndViewLabel`: called with the saved record instead of opening its View (e.g. a new role goes straight
   * to assigning its permissions). The list still reloads behind it.
   */
  afterSaveAndView?: (saved: T) => void;
  /**
   * Extra content under the record's details in View (e.g. the permissions of a role). Context `$implicit`: the record.
   * A function, so a screen can hand over a template it declares in its own view.
   */
  viewExtra?: () => import('@angular/core').TemplateRef<{ $implicit: T }> | null | undefined;
  /**
   * Extra header action buttons rendered to the left of Edit in the in-screen View header. Context `$implicit`: the record.
   */
  viewHeaderActions?: () => import('@angular/core').TemplateRef<{ $implicit: T }> | null | undefined;
  /** Primary submit button label when editing (defaults to 'Update'). */
  editPrimaryActionLabel?: string;
  /** Secondary button label when editing (defaults to 'Discard'). */
  editSecondaryActionLabel?: string;
  /** Dynamic add/edit modal field definitions */
  fields: MasterFieldConfig<T>[];
  /** Max-width tailwind class for the add/edit modal */
  modalWidthClass?: string;
  /** Max-width tailwind class for the view details modal */
  viewModalWidthClass?: string;
  /** Builds the blank form data object used when opening the "Add" modal */
  createDefaults: () => Record<string, any>;
  /** Transforms submitted form data into the final entity payload sent to the API/mock store.
   *  Typed as `any` (rather than Record<string,any>) so screens can use plain dot-notation
   *  field access without tripping `noPropertyAccessFromIndexSignature`. */
  buildPayload: (formData: any) => Partial<T>;
  /** Optional custom confirmation text for delete */
  deleteConfirmText?: (item: T) => string;
  /**
   * Converts one record as the API (or mock store) returns it into the row the screen shows.
   * Needed when the backend field names differ from the screen's (e.g. `name` / `isActive` vs `roleTypeName` / `status`).
   */
  normalizer?: (raw: unknown, index: number) => T;
  /**
   * API mode only: builds the request body from the screen payload (`buildPayload`, or `{ status }` for the status
   * switch) and the row being edited (null when adding). Lets an endpoint that needs the full record (PUT) get it.
   */
  toApiPayload?: (payload: Partial<T>, current: T | null) => unknown;
  /** Completes the loaded rows (e.g. fills in names from another master); runs after every load. */
  afterLoad?: (rows: T[]) => import('rxjs').Observable<T[]>;
  /** Reload the list after a save instead of using the saved record from the response (when it lacks joined fields). */
  reloadAfterSave?: boolean;
  /** Whether to hide the View action button in the table action column */
  hideViewAction?: boolean;
  /** Explicit column width for the Action column (e.g. 'w-44 min-w-[175px]') */
  actionColumnWidth?: string;
  /** Explicit column definitions for the View Details modal (defaults to config.columns) */
  viewColumns?: TableColumn<T>[];
  /** Dynamic top filter dropdowns (e.g. Sector, Category, Department) */
  filters?: MasterFilterConfig[];
  /** Whether to hide the default quick Status filter [All, Active, Inactive] (defaults to false if hasStatus=true) */
  hideStatusFilter?: boolean;
  /**
   * Reads and writes the records through this repository instead of `DataEngineService.for(dataKey)`. Used by the
   * generic page of a permitted table, whose endpoint comes from GET /auth/permissions.
   */
  repository?: import('../../../core/services/data-engine.service').ResourceRepository<T>;
  /** Backend table whose permissions (GET /auth/permissions) drive the Add / Edit / Delete buttons, instead of `dataKey`. */
  permissionTable?: string;
  /** Shows a Delete button per row (with DELETE permission). */
  showDeleteAction?: boolean;
  /** Hides the Active / Inactive switch in the action column (records without a status). */
  hideStatusToggle?: boolean;
  /**
   * Body of the record's own `actions.status` call (see core/http/api-actions). Defaults to `{ isActive }`;
   * e.g. News expects `{ status }`.
   */
  statusBody?: (active: boolean, item: T) => unknown;
  /**
   * The list's own "create" action (core/http/api-actions). `undefined`: the response carries no list actions, so
   * Add follows the POST permission alone. `null`: the response carries actions without one, so Add is hidden.
   * The repository should create through it.
   */
  createAction?: import('../../../core/http/api-actions').ApiAction | null;
  /**
   * Server-side list: the backend pages and filters, and decides which filters to show. When set, the page shows
   * no search box or status dropdown of its own, only the filters the backend returned; each page or filter
   * change fetches through this. The filter definitions are asked for only while the page has none.
   */
  serverList?: (query: ServerListQuery) => import('rxjs').Observable<ServerListPage<T>>;
  /**
   * With `serverList`: the backend filters by date (createdFrom / createdTo / updatedFrom / updatedTo, see
   * AuditDateQuery), so the date range filter is shown and its values go with every page request.
   */
  serverDateFilter?: boolean;
  /** Rows per page with `serverList` (defaults to 10). */
  serverPageSize?: number;
  /** The first page (with its filters) when the screen already loaded it: shown without fetching it again. */
  serverInitial?: ServerListPage<T>;
  /**
   * The form comes from the backend: loaded when Add (or Edit of a record with its own "edit" action) is clicked;
   * its fields, defaults, validation and submit replace `fields` / `createDefaults` / `repository.create` and
   * update. Edit fills it with the record and sends it to the record's "edit" action. Emits null when the backend
   * has no form (then `fields` are used as before).
   */
  addForm?: () => import('rxjs').Observable<MasterAddForm | null>;
  /**
   * The record's own Edit form (e.g. GET /api/roles/5/form), with its read-only fields and current values. Used on
   * Edit instead of `addForm`; emits null when the backend has none (then `addForm` is used).
   */
  editForm?: (id: string) => import('rxjs').Observable<MasterAddForm | null>;
}
