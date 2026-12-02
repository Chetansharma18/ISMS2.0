import { signal } from '@angular/core';
import type { PopupResult } from '../models/popup-result.model';

export class PopupRef<TResult = unknown> {
  private readonly _loading = signal(false);
  private readonly _dirty = signal(false);
  private resolveClosed!: (result: PopupResult<TResult>) => void;
  private closedResolved = false;

  readonly loading = this._loading.asReadonly();
  readonly dirty = this._dirty.asReadonly();

  private readonly closedPromise = new Promise<PopupResult<TResult>>(resolve => {
    this.resolveClosed = resolve;
  });

  constructor(
    public readonly id: string,
    private readonly onCloseRequest: (ref: PopupRef<TResult>, result: PopupResult<TResult>) => void
  ) {}

  close(result: PopupResult<TResult> = { action: 'close' }): void {
    this.onCloseRequest(this, result);
  }

  /** Called internally once the popup is actually dismissed. */
  _finalizeClose(result: PopupResult<TResult>): void {
    if (this.closedResolved) return;
    this.closedResolved = true;
    this.resolveClosed(result);
  }

  afterClosed(): Promise<PopupResult<TResult>> {
    return this.closedPromise;
  }

  setLoading(loading: boolean): void {
    this._loading.set(loading);
  }

  setDirty(dirty: boolean): void {
    this._dirty.set(dirty);
  }
}

