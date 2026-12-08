import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, tap } from 'rxjs';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';

export interface TableUiActions {
  allowGet: boolean;
  allowPost: boolean;
  allowPut: boolean;
  allowDelete: boolean;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

export interface RelatedColumnMetadata {
  path: string;
  foreignKey: string;
}

export interface ApiItemAction {
  method: string;
  url: string;
}

export type ApiItemActions = Record<string, ApiItemAction>;

export interface AvailableFilterOption {
  label: string;
  value: unknown;
}

export interface AvailableFilterDefinition {
  key: string;
  type: 'text' | 'boolean' | 'select' | 'date';
  label: string;
  options?: Array<string | AvailableFilterOption>;
}

export interface TableUiMetadata {
  success: boolean;
  tableName: string | null;
  endpoint: string | null;
  roles: string[];
  actions: TableUiActions;
  availableFields: string[];
  availableFilters: string[];
  relatedColumns: RelatedColumnMetadata[];
}

const EMPTY_METADATA: TableUiMetadata = {
  success: false,
  tableName: null,
  endpoint: null,
  roles: [],
  actions: {
    allowGet: false,
    allowPost: false,
    allowPut: false,
    allowDelete: false,
    canView: false,
    canCreate: false,
    canEdit: false,
    canDelete: false
  },
  availableFields: [],
  availableFilters: [],
  relatedColumns: []
};

/**
 * Fetches and caches per-table / per-endpoint UI metadata from `GET /api/permissions/table-metadata`:
 * - `actions`: backend-permitted action buttons (`canView`, `canCreate`, `canEdit`, `canDelete`)
 * - `availableFilters`: query filters permitted for the caller's active role
 * - `availableFields`: GET fields permitted for the caller's active role
 * - `relatedColumns`: Django-style dot-notation referenced columns
 */
@Injectable({ providedIn: 'root' })
export class TableMetadataService {
  private readonly http = inject(HttpService);
  private readonly cache = new Map<string, TableUiMetadata>();
  private readonly inFlight = new Map<string, Observable<TableUiMetadata>>();

  readonly lastLoaded = signal<TableUiMetadata | null>(null);

  load(endpoint?: string | null, tableName?: string | null, force = false): Observable<TableUiMetadata> {
    const ep = endpoint?.trim() || '';
    const tbl = tableName?.trim() || '';
    const key = `${ep}|${tbl}`;

    if (!force && this.cache.has(key)) {
      return of(this.cache.get(key)!);
    }

    if (!force && this.inFlight.has(key)) {
      return this.inFlight.get(key)!;
    }

    const params: Record<string, string> = {};
    if (ep) params['endpoint'] = ep;
    if (tbl) params['tableName'] = tbl;

    const req$ = this.http
      .call<TableUiMetadata>(API_ENDPOINTS.PERMISSIONS.TABLE_METADATA, {
        params,
        flags: { skipErrorToast: true }
      })
      .pipe(
        map(res => res ?? EMPTY_METADATA),
        tap(meta => {
          this.cache.set(key, meta);
          this.lastLoaded.set(meta);
          this.inFlight.delete(key);
        }),
        catchError(() => {
          this.inFlight.delete(key);
          return of(EMPTY_METADATA);
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );

    this.inFlight.set(key, req$);
    return req$;
  }

  clear(): void {
    this.cache.clear();
    this.inFlight.clear();
    this.lastLoaded.set(null);
  }

  isFilterAllowed(meta: TableUiMetadata | null | undefined, filterKey: string): boolean {
    if (!meta || meta.availableFilters.length === 0) return false;
    return meta.availableFilters.some(
      f => f === '*' || f.toLowerCase() === filterKey.trim().toLowerCase()
    );
  }

  isFieldAllowed(meta: TableUiMetadata | null | undefined, fieldPath: string): boolean {
    if (!meta || meta.availableFields.length === 0) return false;
    return meta.availableFields.some(
      f => f === '*' || f.toLowerCase() === fieldPath.trim().toLowerCase()
    );
  }
}
