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

  readonly pendingCount = this.pending.asReadonly();
  readonly isLoading = computed(() => this.pending() > 0);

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

  begin(): void {
    this.pending.update(n => n + 1);
  }

  end(): void {
    this.pending.update(n => Math.max(0, n - 1));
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
