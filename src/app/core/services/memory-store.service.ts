import { Injectable } from '@angular/core';

/**
 * Keeps screen state (unsaved drafts, "already shown" flags, edit counters) in memory for the current tab and page
 * load only. Nothing is written to localStorage or sessionStorage: the browser keeps only the signed-in user, the
 * permissions and the API read cache (StorageService). Same method names as StorageService, so a screen can switch
 * by changing what it injects.
 */
@Injectable({ providedIn: 'root' })
export class MemoryStoreService {
  private readonly values = new Map<string, unknown>();
  private readonly sessionValues = new Map<string, unknown>();

  getItem<T>(key: string): T | null {
    return this.values.has(key) ? (structuredClone(this.values.get(key)) as T) : null;
  }

  setItem<T>(key: string, value: T): void {
    this.values.set(key, structuredClone(value));
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  getString(key: string): string | null {
    const value = this.values.get(key);
    return typeof value === 'string' ? value : null;
  }

  setString(key: string, value: string): void {
    this.values.set(key, value);
  }

  getSessionItem<T>(key: string): T | null {
    return this.sessionValues.has(key) ? (structuredClone(this.sessionValues.get(key)) as T) : null;
  }

  setSessionItem<T>(key: string, value: T): void {
    this.sessionValues.set(key, structuredClone(value));
  }

  removeSessionItem(key: string): void {
    this.sessionValues.delete(key);
  }

  getSessionString(key: string): string | null {
    const value = this.sessionValues.get(key);
    return typeof value === 'string' ? value : null;
  }

  setSessionString(key: string, value: string): void {
    this.sessionValues.set(key, value);
  }
}
