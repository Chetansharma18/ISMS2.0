<<<<<<< HEAD
import { Injectable, computed, signal } from '@angular/core';
import {
  LOADER_CONFIG,
  LoaderConfig,
  LoadingActivity,
  LoadingOperation
} from '../../shared/components/loader/loader.component';

/**
 * Centralized loading state service:
 * - Preserves `pendingCount` / `isLoading` / `begin()` / `end()` for HTTP interceptor compatibility.
 * - Supports concurrent activity-based operations with `start()`, `finish()`, `updateProgress()`, and display-threshold timers.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly pending = signal(0);
  private readonly ops = signal<LoadingOperation[]>([]);
  private readonly visibleIds = signal<Set<string>>(new Set());
  private readonly delayTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private seq = 0;
=======
import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { LanguageService } from '../services/language.service';
import { LoadingMessageKey } from '../translations/loading.translations';

export type LoadingOperationMode = 'silent' | 'page' | 'fullscreen';

export interface LoadingStartOptions {
  scope?: string;
  mode?: LoadingOperationMode;
  messageKey?: LoadingMessageKey;
  message?: string;
  /** Delay before showing non-blocking page loaders to avoid flicker on fast responses (default 0ms). */
  thresholdMs?: number;
}

interface ActiveOperation {
  id: string;
  scope: string;
  mode: LoadingOperationMode;
  messageKey?: LoadingMessageKey;
  message?: string;
  visible: boolean;
  timerId?: ReturnType<typeof setTimeout>;
}

/**
 * Centralized loading state manager for ISMS 2.0.
 * Tracks concurrent HTTP requests, router navigation, and scoped UI operations
 * with reference-counted IDs, flicker thresholds, and localized messages.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly doc = inject(DOCUMENT);
  private readonly lang = inject(LanguageService);
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

  private nextId = 1;
  private readonly anonymousStack: string[] = [];
  private readonly operations = signal<Record<string, ActiveOperation>>({});

<<<<<<< HEAD
  private readonly reads = signal(0);
  /**
   * GET requests in flight (not those flagged skipLoading, e.g. background polling). A table that is still empty
   * while its screen's first reads run shows filler rows instead of "No records" (TableComponent).
   */
  readonly pendingReads = this.reads.asReadonly();

  beginRead(): void {
    this.reads.update(n => n + 1);
  }

  endRead(): void {
    this.reads.update(n => Math.max(0, n - 1));
  }
  readonly operations = this.ops.asReadonly();
  readonly visibleOperations = computed(() => {
    const visible = this.visibleIds();
    return this.ops().filter(op => visible.has(op.id));
  });

=======
  readonly pendingCount = computed(() => Object.keys(this.operations()).length);
  readonly isLoading = computed(() => this.pendingCount() > 0);

  readonly isFullScreenLoading = computed(() =>
    Object.values(this.operations()).some(op => op.mode === 'fullscreen' && op.visible)
  );

  readonly isPageLoading = computed(() =>
    !this.isFullScreenLoading() &&
    Object.values(this.operations()).some(op => op.mode === 'page' && op.visible)
  );

  readonly fullScreenMessage = computed(() => {
    const active = Object.values(this.operations()).find(op => op.mode === 'fullscreen' && op.visible);
    if (!active) return this.lang.getLoadingMessage('loadingApplication');
    if (active.messageKey) return this.lang.getLoadingMessage(active.messageKey);
    return active.message || this.lang.getLoadingMessage('loadingApplication');
  });

  readonly pageMessage = computed(() => {
    const active = Object.values(this.operations()).find(op => op.mode === 'page' && op.visible);
    if (!active) return this.lang.getLoadingMessage('loadingPage');
    if (active.messageKey) return this.lang.getLoadingMessage(active.messageKey);
    return active.message || this.lang.getLoadingMessage('loadingPage');
  });

  /** Backward-compatible counter start for HTTP interceptor & callers. */
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  begin(): void {
    const id = this.start({ scope: 'http', mode: 'silent' });
    this.anonymousStack.push(id);
  }

  /** Backward-compatible counter end for HTTP interceptor & callers. */
  end(): void {
    const id = this.anonymousStack.pop();
    if (id) this.stop(id);
  }

  /** Starts a tracked loading operation and returns its unique token for `stop(id)`. */
  start(options: LoadingStartOptions = {}): string {
    const id = `load-${this.nextId++}`;
    const mode: LoadingOperationMode = options.mode ?? 'silent';
    const scope = options.scope ?? 'global';
    const threshold = options.thresholdMs ?? 0;

    const op: ActiveOperation = {
      id,
      scope,
      mode,
      messageKey: options.messageKey,
      message: options.message,
      visible: threshold <= 0
    };

    if (threshold > 0) {
      op.timerId = setTimeout(() => {
        this.operations.update(curr => {
          const existing = curr[id];
          if (!existing) return curr;
          return { ...curr, [id]: { ...existing, visible: true, timerId: undefined } };
        });
      }, threshold);
    }

    this.operations.update(curr => ({ ...curr, [id]: op }));
    return id;
  }

  /** Immediately completes a specific tracked loading operation (idempotent). */
  stop(id: string | null | undefined): void {
    if (!id) return;
    this.operations.update(curr => {
      const existing = curr[id];
      if (!existing) return curr;
      if (existing.timerId) clearTimeout(existing.timerId);
      const next = { ...curr };
      delete next[id];
      return next;
    });
  }

  /** Stops all active operations belonging to a given scope. */
  stopScope(scope: string): void {
    this.operations.update(curr => {
      let changed = false;
      const next: Record<string, ActiveOperation> = {};
      for (const [key, op] of Object.entries(curr)) {
        if (op.scope === scope) {
          if (op.timerId) clearTimeout(op.timerId);
          changed = true;
        } else {
          next[key] = op;
        }
      }
      return changed ? next : curr;
    });
  }

  /** Returns true if any active operation exists for the given scope. */
  isScopeLoading(scope: string): boolean {
    return Object.values(this.operations()).some(op => op.scope === scope);
  }

  /** Clears all pending operations (e.g. on fatal reset/sign-out). */
  clearAll(): void {
    const curr = this.operations();
    for (const op of Object.values(curr)) {
      if (op.timerId) clearTimeout(op.timerId);
    }
    this.anonymousStack.length = 0;
    this.operations.set({});
  }

  /** Dismisses the initial index.html startup loader smoothly once the app shell is ready. */
  markAppReady(): void {
    const win = this.doc.defaultView as (Window & { __ismsStartupWatchdog?: number }) | null;
    if (win?.__ismsStartupWatchdog) {
      clearTimeout(win.__ismsStartupWatchdog);
      win.__ismsStartupWatchdog = undefined;
    }
    const el = this.doc.getElementById('isms-startup-loader');
    if (!el || el.classList.contains('isms-startup-hidden')) return;
    el.setAttribute('aria-busy', 'false');
    el.classList.add('isms-startup-hidden');
    setTimeout(() => {
      el.remove();
    }, 200);
  }

  /** Transitions the initial startup loader into an accessible failure/recovery state. */
  reportStartupError(message?: string): void {
    const win = this.doc.defaultView as (Window & { __ismsStartupFail?: (msg?: string) => void }) | null;
    if (typeof win?.__ismsStartupFail === 'function') {
      win.__ismsStartupFail(message);
    }
  }

  start(
    activity: LoadingActivity,
    targetId?: string,
    override?: Partial<LoaderConfig>
  ): string {
    const base = LOADER_CONFIG[activity];
    const id = `op-${++this.seq}-${Date.now()}`;
    if (!base && !override) {
      return id;
    }

    const config: LoaderConfig = {
      variant: override?.variant ?? base?.variant ?? 'minimal-orbit',
      scope: override?.scope ?? base?.scope ?? 'section',
      backdrop: override?.backdrop ?? base?.backdrop ?? 'transparent',
      showMessage: override?.showMessage ?? base?.showMessage ?? false,
      message: override?.message ?? base?.message,
      delayMs: override?.delayMs ?? base?.delayMs ?? 0
    };

    const op: LoadingOperation = { id, activity, targetId, config };
    this.ops.update(list => [...list, op]);

    if (!config.delayMs || config.delayMs <= 0) {
      this.markVisible(id);
    } else {
      const timer = setTimeout(() => {
        this.delayTimers.delete(id);
        this.markVisible(id);
      }, config.delayMs);
      this.delayTimers.set(id, timer);
    }

    return id;
  }

  updateProgress(operationId: string, progress: number): void {
    const clamped = Math.max(0, Math.min(100, progress));
    this.ops.update(list =>
      list.map(op => (op.id === operationId ? { ...op, progress: clamped } : op))
    );
  }

  finish(operationId: string): void {
    const timer = this.delayTimers.get(operationId);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.delayTimers.delete(operationId);
    }

    if (!this.ops().some(op => op.id === operationId)) return;

    this.ops.update(list => list.filter(op => op.id !== operationId));
    this.visibleIds.update(set => {
      if (!set.has(operationId)) return set;
      const next = new Set(set);
      next.delete(operationId);
      return next;
    });
  }

  activeForTarget(targetId: string): LoadingOperation | undefined {
    return this.visibleOperations().find(op => op.targetId === targetId);
  }

  private markVisible(id: string): void {
    if (!this.ops().some(op => op.id === id)) return;
    this.visibleIds.update(set => {
      const next = new Set(set);
      next.add(id);
      return next;
    });
  }
}
