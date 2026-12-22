import { Injectable, InjectionToken, computed, signal } from '@angular/core';
import type { PopupConfig } from '../models/popup-config.model';
import type { PopupResult } from '../models/popup-result.model';
import { PopupRef } from './popup-ref';

export const POPUP_DATA = new InjectionToken<unknown>('ISMS_POPUP_DATA');

export interface ActiveProgrammaticPopup<TData = unknown, TResult = unknown> {
  id: string;
  config: PopupConfig<TData>;
  ref: PopupRef<TResult>;
}

let nextPopupSeq = 0;

/**
 * Centralized Enterprise Popup Service.
 * Single source of truth for dialog stacking, body scroll locking, focus restoration,
 * unsaved-changes confirmation, and programmatic popups (`open`, `confirm`, `alert`).
 */
@Injectable({
  providedIn: 'root'
})
export class PopupService {
  private readonly stack = signal<string[]>([]);
  private readonly focusRestoreMap = new Map<string, HTMLElement | null>();
  private readonly programmaticPopupsSignal = signal<ActiveProgrammaticPopup<any, any>[]>([]);
  private portalContainer: HTMLElement | null = null;

  readonly activeCount = computed(() => this.stack().length);
  readonly hasOpenPopup = computed(() => this.stack().length > 0 || this.programmaticPopupsSignal().length > 0);
  readonly programmaticPopups = this.programmaticPopupsSignal.asReadonly();

  /** Returns the shared `#isms-popup-portal` attached directly to `document.body`. */
  getPortalContainer(): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    if (!this.portalContainer || !document.body.contains(this.portalContainer)) {
      this.portalContainer = document.getElementById('isms-popup-portal');
      if (!this.portalContainer) {
        this.portalContainer = document.createElement('div');
        this.portalContainer.id = 'isms-popup-portal';
        document.body.appendChild(this.portalContainer);
      }
    }
    return this.portalContainer;
  }

  /** Registers a popup in the global stack, locks body scroll, and remembers focus origin. */
  registerOpen(id?: string): string {
    const popupId = id || `isms-popup-${++nextPopupSeq}`;
    if (typeof document !== 'undefined') {
      const active = document.activeElement;
      this.focusRestoreMap.set(popupId, active instanceof HTMLElement ? active : null);
    }
    this.stack.update(list => (list.includes(popupId) ? list : [...list, popupId]));
    if (this.stack().length === 1 && typeof document !== 'undefined') {
      document.body.classList.add('overflow-hidden');
    }
    return popupId;
  }

  /** Unregisters a popup from the global stack, unlocks scroll when empty, and restores focus. */
  registerClose(popupId: string): void {
    const prev = this.focusRestoreMap.get(popupId);
    this.focusRestoreMap.delete(popupId);
    this.stack.update(list => list.filter(item => item !== popupId));
    if (this.stack().length === 0 && typeof document !== 'undefined') {
      document.body.classList.remove('overflow-hidden');
    }
    if (prev && typeof document !== 'undefined' && document.body.contains(prev)) {
      queueMicrotask(() => {
        try {
          prev.focus({ preventScroll: true });
        } catch {
          // Ignore focus errors if element became unfocusable.
        }
      });
    }
  }

  /** True when `popupId` is currently the topmost active popup. */
  isTopmost(popupId: string): boolean {
    const current = this.stack();
    return current.length > 0 && current[current.length - 1] === popupId;
  }

  /** Opens a programmatic popup rendered by `<app-popup-host>`. */
  open<TData = unknown, TResult = unknown>(config: PopupConfig<TData>): PopupRef<TResult> {
    const id = config.id || `isms-popup-${++nextPopupSeq}`;
    const ref = new PopupRef<TResult>(id, (popupRef, result) => {
      this.closeProgrammatic(popupRef, result);
    });
    const entry: ActiveProgrammaticPopup<TData, TResult> = {
      id,
      config: { ...config, id },
      ref
    };
    this.programmaticPopupsSignal.update(list => [...list, entry]);
    return ref;
  }

  /** Opens a standardized confirmation dialog and resolves `true` on confirm, `false` otherwise. */
  confirm(options: {
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'primary' | 'danger';
    badge?: string;
  }): Promise<boolean> {
    const ref = this.open<unknown, boolean>({
      title: options.title,
      badge: options.badge,
      message: options.message,
      mode: options.variant === 'danger' ? 'delete' : 'confirm',
      size: 'sm',
      closeOnBackdrop: false,
      primaryAction: {
        label: options.confirmLabel || (options.variant === 'danger' ? 'Delete' : 'Confirm'),
        variant: options.variant === 'danger' ? 'danger' : 'primary',
        handler: () => {
          ref.close({ action: 'primary', data: true });
        }
      },
      secondaryAction: {
        label: options.cancelLabel || 'Cancel',
        variant: 'secondary',
        handler: () => {
          ref.close({ action: 'secondary', data: false });
        }
      }
    });
    return ref.afterClosed().then(res => res.action === 'primary' && res.data === true);
  }

  /** Opens a standardized informational alert dialog. */
  alert(options: {
    title: string;
    message: string;
    okLabel?: string;
    variant?: 'info' | 'warning' | 'error' | 'success';
  }): Promise<void> {
    const mode = options.variant === 'warning'
      ? 'warning'
      : options.variant === 'error'
        ? 'error'
        : options.variant === 'success'
          ? 'success'
          : 'info';
    const ref = this.open({
      title: options.title,
      message: options.message,
      mode,
      size: 'sm',
      closeOnBackdrop: true,
      primaryAction: {
        label: options.okLabel || 'OK',
        variant: 'primary',
        handler: () => {
          ref.close({ action: 'primary' });
        }
      },
      secondaryAction: null
    });
    return ref.afterClosed().then(() => undefined);
  }

  /** Standardized unsaved-changes confirmation prompt. */
  confirmDiscardChanges(): Promise<boolean> {
    return this.confirm({
      title: 'Unsaved Changes',
      message: 'You have unsaved changes. Are you sure you want to leave without saving?',
      confirmLabel: 'Discard Changes',
      cancelLabel: 'Continue Editing',
      variant: 'danger'
    });
  }

  private async closeProgrammatic<TResult>(
    ref: PopupRef<TResult>,
    result: PopupResult<TResult>
  ): Promise<void> {
    const entry = this.programmaticPopupsSignal().find(item => item.id === ref.id);
    if (!entry) return;

    const isDismissal =
      result.action === 'secondary' ||
      result.action === 'close' ||
      result.action === 'backdrop' ||
      result.action === 'escape';

    const dirty =
      ref.dirty() ||
      Boolean(entry.config.isDirty?.());

    if (isDismissal && entry.config.protectUnsavedChanges && dirty) {
      const discard = await this.confirmDiscardChanges();
      if (!discard) return;
    }

    this.programmaticPopupsSignal.update(list => list.filter(item => item.id !== ref.id));
    ref._finalizeClose(result);
  }
}
