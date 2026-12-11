import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonComponent, type ButtonVariant } from '../../../components/button/button.component';
import { IconComponent } from '../../../components/icon/icon.component';
import {
  POPUP_MODE_DEFAULTS,
  POPUP_SIZE_CLASS,
  normalizePopupSize,
  type PopupActionConfig,
  type PopupActionVariant,
  type PopupMode,
  type PopupSize
} from '../models/popup-config.model';
import type { PopupDismissReason } from '../models/popup-result.model';
import { PopupService } from '../services/popup.service';

let nextPopupDomId = 0;

function mapActionVariant(variant?: PopupActionVariant): ButtonVariant {
  switch (variant) {
    case 'danger':
      return 'danger';
    case 'secondary':
      return 'outline';
    case 'ghost':
      return 'ghost';
    case 'primary':
    default:
      return 'primary';
  }
}

@Component({
  selector: 'app-popup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ButtonComponent, IconComponent],
  host: {
    '[attr.title]': 'null',
    '(document:keydown)': 'onDocumentKeydown($event)'
  },
  template: `
    @if (open()) {
      <div
        #backdropEl
        class="app-popup-backdrop print:static print:p-0 print:bg-white"
        (click)="onBackdropClick($event)"
      >
        <div
          #dialogEl
          class="app-popup"
          [ngClass]="sizeClass()"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          [attr.aria-label]="!title() ? (ariaLabel() || 'Dialog') : null"
          [attr.aria-labelledby]="title() ? titleId : null"
          [attr.aria-describedby]="description() ? descId : null"
          (click)="$event.stopPropagation()"
        >
          @if (title() || showClose()) {
            <header class="app-popup__header print:hidden">
              <div class="app-popup__title-group">
                @if (badge()) {
                  <span class="inline-flex items-center px-2.5 py-0.5 mb-2 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[#FCF0F2] text-[#7C0E44] border border-[#EADCE2]">
                    {{ badge() }}
                  </span>
                }
                @if (title()) {
                  <h2 [id]="titleId" class="app-popup__title">
                    {{ title() }}
                  </h2>
                }
                @if (description()) {
                  <p [id]="descId" class="app-popup__subtitle">
                    {{ description() }}
                  </p>
                }
              </div>

              @if (showClose()) {
                <button
                  type="button"
                  class="app-popup__close"
                  aria-label="Close dialog"
                  title="Close"
                  (click)="requestDismiss('close')"
                >
                  <app-icon name="close" size="md" [stroke]="2" />
                </button>
              }
            </header>
          }

          <div
            class="app-popup__body"
            [class.p-0!]="noBodyPadding()"
          >
            @if (message()) {
              <p class="m-0 text-[14px] leading-relaxed text-[#374151] whitespace-pre-line break-words">
                {{ message() }}
              </p>
            }
            <ng-content />
          </div>

          <footer class="app-popup__footer print:hidden">
            <ng-content select="[popupFooter]" />
            <ng-content select="[modalFooter]" />

            @for (extra of visibleExtraActions(); track extra.label) {
              <button
                appButton
                type="button"
                class="app-popup__action"
                [variant]="buttonVariant(extra.variant || 'secondary')"
                [disabled]="extra.disabled || extra.loading || anyActionLoading()"
                [loading]="!!extra.loading"
                (click)="triggerAction(extra, 'custom')"
              >
                {{ extra.label }}
              </button>
            }

            @if (resolvedSecondaryAction(); as sec) {
              @if (!sec.hidden) {
                <button
                  appButton
                  type="button"
                  class="app-popup__action"
                  [variant]="buttonVariant(sec.variant || 'secondary')"
                  [disabled]="sec.disabled || sec.loading || anyActionLoading()"
                  [loading]="!!sec.loading"
                  (click)="triggerAction(sec, 'secondary')"
                >
                  {{ sec.label }}
                </button>
              }
            }

            @if (resolvedPrimaryAction(); as pri) {
              @if (!pri.hidden) {
                <button
                  appButton
                  type="button"
                  class="app-popup__action"
                  [variant]="buttonVariant(pri.variant || modeDefaults().primaryVariant)"
                  [disabled]="pri.disabled || pri.loading || externalLoading() || anyActionLoading()"
                  [loading]="!!pri.loading || externalLoading()"
                  (click)="triggerAction(pri, 'primary')"
                >
                  {{ pri.label }}
                </button>
              }
            }
          </footer>
        </div>
      </div>
    }
  `
})
export class AppPopupComponent implements OnDestroy {
  private readonly popupService = inject(PopupService);

  readonly open = input(true);
  readonly popupId = input('');
  readonly title = input('');
  readonly description = input('');
  readonly badge = input('');
  readonly message = input('');
  readonly mode = input<PopupMode>('custom');
  readonly size = input<PopupSize | string>('md');
  readonly showClose = input(true);
  readonly closeOnEscape = input(true);
  readonly closeOnBackdrop = input<boolean | undefined>(undefined);
  readonly protectUnsavedChanges = input(false);
  readonly dirty = input(false);
  readonly isDirtyFn = input<(() => boolean) | undefined>(undefined);
  readonly initialFocusSelector = input('');
  readonly ariaLabel = input('');
  readonly noBodyPadding = input(false);
  readonly externalLoading = input(false);
  readonly portalToBody = input(true);

  readonly primaryAction = input<PopupActionConfig | null | undefined>(undefined);
  readonly secondaryAction = input<PopupActionConfig | null | undefined>(undefined);
  readonly extraActions = input<PopupActionConfig[]>([]);

  readonly close = output<PopupDismissReason>();
  readonly primaryClick = output<void>();
  readonly secondaryClick = output<void>();

  private readonly backdropEl = viewChild<ElementRef<HTMLElement>>('backdropEl');
  private readonly dialogEl = viewChild<ElementRef<HTMLElement>>('dialogEl');

  private readonly internalActionLoading = signal(false);
  private registeredStackId: string | null = null;
  private mountedBackdropNode: HTMLElement | null = null;

  protected readonly titleId = `app-popup-title-${++nextPopupDomId}`;
  protected readonly descId = `app-popup-desc-${nextPopupDomId}`;

  protected readonly modeDefaults = computed(() => POPUP_MODE_DEFAULTS[this.mode()] ?? POPUP_MODE_DEFAULTS.custom);
  protected readonly sizeClass = computed(() => POPUP_SIZE_CLASS[normalizePopupSize(this.size())]);
  protected readonly anyActionLoading = computed(() => this.internalActionLoading() || this.externalLoading());

  protected readonly resolvedPrimaryAction = computed<PopupActionConfig | null>(() => {
    const val = this.primaryAction();
    if (val === undefined) return null;
    return val;
  });

  protected readonly resolvedSecondaryAction = computed<PopupActionConfig | null>(() => {
    const val = this.secondaryAction();
    if (val === undefined) return null;
    return val;
  });

  protected readonly visibleExtraActions = computed(() =>
    (this.extraActions() || []).filter(a => !a.hidden)
  );

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const backdrop = this.backdropEl()?.nativeElement ?? null;
      const dialog = this.dialogEl()?.nativeElement ?? null;

      if (isOpen && !this.registeredStackId) {
        this.registeredStackId = this.popupService.registerOpen(this.popupId() || undefined);
      } else if (!isOpen && this.registeredStackId) {
        this.cleanupPortalNode();
        this.popupService.registerClose(this.registeredStackId);
        this.registeredStackId = null;
      }

      if (isOpen && backdrop && this.portalToBody()) {
        const portal = this.popupService.getPortalContainer();
        if (portal && backdrop.parentElement !== portal) {
          portal.appendChild(backdrop);
          this.mountedBackdropNode = backdrop;
        }
      }

      if (isOpen && dialog) {
        queueMicrotask(() => this.focusInitialElement(dialog));
      }
    });
  }

  ngOnDestroy(): void {
    this.cleanupPortalNode();
    if (this.registeredStackId) {
      this.popupService.registerClose(this.registeredStackId);
      this.registeredStackId = null;
    }
  }

  protected buttonVariant(variant: PopupActionVariant): ButtonVariant {
    return mapActionVariant(variant);
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target !== event.currentTarget) return;
    const allowBackdrop = this.closeOnBackdrop() ?? this.modeDefaults().closeOnBackdrop;
    if (allowBackdrop) {
      void this.requestDismiss('backdrop');
    }
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open() || !this.registeredStackId) return;
    if (!this.popupService.isTopmost(this.registeredStackId)) return;

    if (event.key === 'Escape' && this.closeOnEscape()) {
      event.preventDefault();
      void this.requestDismiss('escape');
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  protected async triggerAction(action: PopupActionConfig, reason: 'primary' | 'secondary' | 'custom'): Promise<void> {
    if (action.disabled || action.loading || this.anyActionLoading()) return;

    if (reason === 'secondary') {
      if (action.handler) {
        await this.runHandler(action.handler);
      } else {
        this.secondaryClick.emit();
        await this.requestDismiss('secondary');
      }
      return;
    }

    if (reason === 'primary') {
      if (action.handler) {
        await this.runHandler(action.handler);
      } else {
        this.primaryClick.emit();
      }
      return;
    }

    if (action.handler) {
      await this.runHandler(action.handler);
    }
  }

  protected async requestDismiss(reason: PopupDismissReason): Promise<void> {
    if (this.anyActionLoading()) return;

    const dirtyNow = this.dirty() || Boolean(this.isDirtyFn()?.());
    if (this.protectUnsavedChanges() && dirtyNow) {
      const discard = await this.popupService.confirmDiscardChanges();
      if (!discard) return;
    }

    this.close.emit(reason);
  }

  private async runHandler(handler: () => void | boolean | Promise<void | boolean>): Promise<void> {
    try {
      this.internalActionLoading.set(true);
      await handler();
    } finally {
      this.internalActionLoading.set(false);
    }
  }

  private focusInitialElement(dialog: HTMLElement): void {
    if (typeof document === 'undefined') return;
    const selector = this.initialFocusSelector();
    if (selector) {
      const target = dialog.querySelector<HTMLElement>(selector);
      if (target) {
        target.focus({ preventScroll: true });
        return;
      }
    }
    const focusables = this.getFocusableElements(dialog);
    if (focusables.length > 0) {
      focusables[0].focus({ preventScroll: true });
    } else {
      dialog.focus({ preventScroll: true });
    }
  }

  private trapFocus(event: KeyboardEvent): void {
    const dialog = this.dialogEl()?.nativeElement;
    if (!dialog || typeof document === 'undefined') return;
    const focusables = this.getFocusableElements(dialog);
    if (focusables.length === 0) {
      event.preventDefault();
      dialog.focus({ preventScroll: true });
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey) {
      if (!active || active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else {
      if (!active || active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }
  }

  private getFocusableElements(root: HTMLElement): HTMLElement[] {
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled]):not([type="hidden"])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',');
    return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
      el => el.offsetParent !== null || el.getClientRects().length > 0
    );
  }

  private cleanupPortalNode(): void {
    if (this.mountedBackdropNode) {
      this.mountedBackdropNode.remove();
      this.mountedBackdropNode = null;
    }
  }
}

