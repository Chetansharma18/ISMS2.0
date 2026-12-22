import { Injectable, Injector, Signal, WritableSignal, computed, effect, inject, signal } from '@angular/core';

export interface FilterTabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}

export interface FilterStateOptions {
  /** Optional unique key to register this filter state in FilterEngineService. */
  scopeKey?: string;
  defaultStatus?: string;
  defaultTab?: string;
  defaultFilters?: Record<string, string>;
  defaultPageSize?: number;
  /** Whether filtering is handled by the backend API (defaults to true). */
  apiFilter?: boolean;
}

export interface FilterSnapshot {
  searchQuery: string;
  status: string;
  tab: string;
  filterValues: Record<string, string>;
  page: number;
  pageSize: number;
}

export interface FilterState<T = any> {
  readonly searchQuery: WritableSignal<string>;
  readonly status: WritableSignal<string>;
  readonly tab: WritableSignal<string>;
  readonly filterValues: WritableSignal<Record<string, string>>;
  readonly page: WritableSignal<number>;
  readonly pageSize: WritableSignal<number>;
  readonly snapshot: Signal<FilterSnapshot>;
  readonly isActive: Signal<boolean>;
  /** Whether filtering is handled by the backend API. */
  readonly apiFilter: boolean;
  /** Normalized query params for backend API calls (omits empty, 'ALL', and 'all'). */
  readonly queryParams: Signal<Record<string, string>>;
  setSearch(value: string): void;
  setStatus(value: string): void;
  setTab(value: string): void;
  setFilterValue(key: string, value: string): void;
  patchFilters(values: Record<string, string>): void;
  reset(): void;
}

/**
 * Single centralized filter engine for the entire application.
 * Manages reactive filter state, normalized API query params, client-side filtering,
 * and dynamic change hooks across all list, master, and tab-based screens.
 */
@Injectable({ providedIn: 'root' })
export class FilterEngineService {
  private readonly injector = inject(Injector);
  private readonly registry = new Map<string, FilterState<any>>();

  createState<T = any>(options: FilterStateOptions = {}): FilterState<T> {
    const defaultStatus = options.defaultStatus ?? 'ALL';
    const defaultTab = options.defaultTab ?? 'all';
    const defaultFilters = { ...(options.defaultFilters ?? {}) };
    const defaultPageSize = options.defaultPageSize ?? 10;
    const apiFilter = options.apiFilter ?? true;

    const searchQuery = signal('');
    const status = signal(defaultStatus);
    const tab = signal(defaultTab);
    const filterValues = signal<Record<string, string>>({ ...defaultFilters });
    const page = signal(1);
    const pageSize = signal(defaultPageSize);

    const snapshot = computed<FilterSnapshot>(() => ({
      searchQuery: searchQuery(),
      status: status(),
      tab: tab(),
      filterValues: filterValues(),
      page: page(),
      pageSize: pageSize()
    }));

    const isActive = computed<boolean>(() => {
      if (searchQuery().trim()) return true;
      if (status() !== defaultStatus && status() !== 'ALL' && status() !== 'all') return true;
      if (tab() !== defaultTab) return true;
      return Object.values(filterValues()).some(v => !!v && v !== 'ALL' && v !== 'all');
    });

    const queryParams = computed<Record<string, string>>(() => {
      const params: Record<string, string> = {};
      const q = searchQuery().trim();
      if (q) params['search'] = q;

      const s = status();
      if (s && s !== 'ALL' && s !== 'all') params['status'] = s;

      const t = tab();
      if (t && t !== 'ALL' && t !== 'all') params['tab'] = t;

      for (const [k, v] of Object.entries(filterValues())) {
        if (v && v !== 'ALL' && v !== 'all') {
          params[k] = v;
        }
      }
      return params;
    });

    const state: FilterState<T> = {
      searchQuery,
      status,
      tab,
      filterValues,
      page,
      pageSize,
      snapshot,
      isActive,
      apiFilter,
      queryParams,
      setSearch: (value: string) => {
        searchQuery.set(value);
        page.set(1);
      },
      setStatus: (value: string) => {
        status.set(value);
        page.set(1);
      },
      setTab: (value: string) => {
        tab.set(value);
        page.set(1);
      },
      setFilterValue: (key: string, value: string) => {
        filterValues.update(prev => ({ ...prev, [key]: value }));
        page.set(1);
      },
      patchFilters: (values: Record<string, string>) => {
        filterValues.update(prev => ({ ...prev, ...values }));
        page.set(1);
      },
      reset: () => {
        searchQuery.set('');
        status.set(defaultStatus);
        tab.set(defaultTab);
        filterValues.set({ ...defaultFilters });
        page.set(1);
      }
    };

    if (options.scopeKey) {
      this.registry.set(options.scopeKey, state);
    }

    return state;
  }

  /** Subscribes a dynamic callback to any filter/search/tab/status change. */
  onActivity<T>(
    state: FilterState<T>,
    callback: (queryParams: Record<string, string>, snapshot: FilterSnapshot) => void,
    options: { debounceMs?: number; injector?: Injector } = {}
  ): void {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const debounceMs = options.debounceMs ?? 0;

    effect(
      () => {
        const params = state.queryParams();
        const snap = state.snapshot();
        if (timer) clearTimeout(timer);
        if (debounceMs > 0) {
          timer = setTimeout(() => callback(params, snap), debounceMs);
        } else {
          callback(params, snap);
        }
      },
      { injector: options.injector ?? this.injector }
    );
  }

  getState<T = any>(scopeKey: string): FilterState<T> | undefined {
    return this.registry.get(scopeKey);
  }

  resetScope(scopeKey: string): void {
    this.registry.get(scopeKey)?.reset();
  }

  resetAll(): void {
    for (const state of this.registry.values()) {
      state.reset();
    }
  }
}
