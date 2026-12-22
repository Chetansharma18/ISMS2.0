import { Injectable } from '@angular/core';
import type { PermittedTable } from './permitted-tables.model';

/**
 * Hands the tables of GET /auth/permissions to `HttpService`, which sends each call to its table's `apiEndpoint`.
 * `TableAccessService` plugs itself in; this class has no dependencies, so `HttpService` (which `TableAccessService`
 * uses) can read it without a circular dependency. Before the permissions are known there are no tables, and calls
 * use the paths of `api.config.ts`.
 */
@Injectable({ providedIn: 'root' })
export class PermittedEndpointsRegistry {
  private source: (() => readonly PermittedTable[]) | null = null;

  connect(source: () => readonly PermittedTable[]): void {
    this.source = source;
  }

  tables(): readonly PermittedTable[] {
    return this.source?.() ?? [];
  }
}
