import { WritableSignal, signal, inject } from '@angular/core';
import { Observable, merge, tap } from 'rxjs';
import { DataEngineService, ResourceRepository } from './data-engine.service';
import { StorageService } from './storage.service';
import { TableAccessService } from '../permissions/table-access.service';

export interface PersistedStoreOptions<T> {
  /**
   * The resource key in API_ENDPOINTS. The list is loaded from its LIST endpoint and every `persist()` sends the
   * changed records to its ADD / UPDATE / DELETE endpoints. Without it (no API for the feature yet) the list stays
   * empty and in memory only: nothing is invented or kept in the browser.
   */
  dataKey?: string;
  /** Field that identifies a record, used to work out what changed. Default `id`. */
  idKey?: Extract<keyof T, string>;
  /** False for a read-only reference list: `persist()` never writes it anywhere. Default true. */
  writable?: boolean;
}

/**
 * A signal-backed list that is the single data source of a feature service (SDC, batch, aspirant, attendance ...).
 *
 * It loads the list from the API and syncs every `persist()` to the API, sending only the records that were added,
 * changed or removed. When a write fails the list is reloaded from the server, so the screen never shows a change the
 * backend did not accept. Must be created in an injection context (a field initializer is fine).
 */
export class PersistedStore<T> {
  private readonly storage = inject(StorageService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly repo: ResourceRepository<T> | null = null;
  private readonly idKey: string;
  /** JSON of each record as the server last saw it, by id. */
  private synced = new Map<string, string>();

  /** The live list. Update it immutably, then call `persist()`. */
  readonly items: WritableSignal<T[]> = signal<T[]>([]);
  /** True while the list is being (re)loaded from the server. */
  readonly loading = signal(false);
  /** The last load failed. */
  readonly loadFailed = signal(false);

  constructor(private readonly options: PersistedStoreOptions<T>) {
    this.idKey = options.idKey ?? 'id';
    if (options.dataKey) {
      this.repo = inject(DataEngineService).for<T>(options.dataKey, { idKey: this.idKey });
      this.reload();
    }
  }

  /** Sends the changes of the given list (or the current one) to the API. */
  persist(list: T[] = this.items()): void {
    if (this.options.writable === false || !this.repo) return;
    this.syncToApi(list);
  }

  /** Replaces the list with the server's. No-op without an API, or when unauthenticated / not permitted. */
  reload(): void {
    if (!this.repo) return;
    if (!this.storage.getItem('isms_user')) return;
    const key = this.options.dataKey;
    if (key && this.tableAccess.loaded() && !this.tableAccess.canDataKey(key, 'GET')) return;
    this.loading.set(true);
    this.repo.getAll().subscribe({
      next: list => {
        this.synced = new Map(list.map(item => [this.idOf(item), JSON.stringify(item)]));
        this.items.set(list);
        this.loadFailed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      }
    });
  }

  private syncToApi(list: T[]): void {
    const repo = this.repo!;
    const next = new Map<string, string>();
    const writes: Observable<unknown>[] = [];

    for (const item of list) {
      const id = this.idOf(item);
      const json = JSON.stringify(item);
      next.set(id, json);
      const before = this.synced.get(id);
      if (before === undefined) {
        writes.push(repo.create(item).pipe(tap(saved => this.adoptSaved(id, saved))));
      } else if (before !== json) {
        writes.push(repo.update(id, item));
      }
    }
    for (const id of this.synced.keys()) {
      if (!next.has(id)) writes.push(repo.delete(id));
    }

    this.synced = next;
    if (writes.length === 0) return;
    merge(...writes).subscribe({ error: () => this.reload() });
  }

  /** Puts the record the server saved (it may carry a server id or computed fields) in place of the local one. */
  private adoptSaved(localId: string, saved: T): void {
    if (!saved || typeof saved !== 'object') return;
    const savedId = this.idOf(saved) || localId;
    this.synced.delete(localId);
    this.synced.set(savedId, JSON.stringify(saved));
    this.items.update(list => list.map(item => (this.idOf(item) === localId ? saved : item)));
  }

  private idOf(item: T): string {
    const id = (item as Record<string, unknown> | null)?.[this.idKey];
    return id === undefined || id === null ? '' : String(id);
  }
}

/** Convenience factory; call from a field initializer so `inject()` works. */
export function createPersistedStore<T>(options: PersistedStoreOptions<T>): PersistedStore<T> {
  return new PersistedStore<T>(options);
}
