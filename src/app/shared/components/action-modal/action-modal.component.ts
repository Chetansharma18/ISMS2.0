import {
  Component,
  Input,
  Output,
  EventEmitter,
  HostListener,
  ChangeDetectionStrategy,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalService } from '../../services/modal.service';

export type ActionModalSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

const ACTION_MODAL_WIDTHS: Record<ActionModalSize, string> = {
  xs: 'max-w-[360px]',
  sm: 'max-w-[400px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[720px]',
  xl: 'max-w-[960px]',
  '2xl': 'max-w-[1200px]',
  full: 'max-w-full'
};

@Component({
  selector: 'app-action-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  host: {
    '[attr.title]': 'null'
  },
  template: `
    @if (isOpen) {
      <div
        class="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        style="background: rgba(10,20,40,0.45); backdrop-filter: blur(3px);"
        (click)="onBackdropClick($event)"
      >
        <div
          class="w-full bg-white rounded-xl border border-[#E2E8F0] relative font-sans my-auto flex flex-col"
          [class.overflow-visible]="!scrollable"
          [class.overflow-hidden]="scrollable"
          [class.max-h-[82vh]]="scrollable"
          [ngClass]="resolvedMaxWidthClass"
          style="box-shadow: 0 20px 60px rgba(0,0,0,0.18);"
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="title ? titleId : null"
          (click)="$event.stopPropagation()"
        >
          <!-- Top Accent Bar -->
          @if (showAccentBar) {
            <div class="h-1 w-full shrink-0 rounded-t-[11px]" [ngClass]="accentBarClass"></div>
          }

          <!-- Modal Body -->
          <div
            class="px-4 sm:px-7 pt-5 sm:pt-6 pb-5 sm:pb-7 flex flex-col"
            [class.overflow-y-auto]="scrollable"
            [class.overflow-visible]="!scrollable"
            [class.flex-1]="scrollable"
            [class.min-h-0]="scrollable"
          >

            <!-- Badge Pill -->
            @if (badge) {
              <div class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-widest bg-amber-50 text-amber-800 border border-amber-200 mb-3">
                {{ badge }}
              </div>
            }

            <!-- Title -->
            @if (title) {
              <h2 [id]="titleId" class="text-[#7C0E44]" style="font-size: 18px; font-weight: 800; line-height: 24px; letter-spacing: -0.01em;">
                {{ title }}
              </h2>
            }

            <!-- Description -->
            @if (description) {
              <p class="mt-2 text-[#625663] font-normal leading-relaxed" style="font-size: 13.5px;">
                {{ description }}
              </p>
            }

            <!-- Projected Custom Slot -->
            <div class="w-full flex-1 min-h-0 flex flex-col" [class.overflow-y-auto]="scrollable" [class.overflow-visible]="!scrollable" [class.pr-0.5]="scrollable">
              <ng-content></ng-content>
            </div>

            <!-- Action Buttons Footer -->
            @if (primaryLabel || cancelLabel) {
              <div class="mt-auto shrink-0">
                @if (showFooterDivider) {
                  <div class="mt-6 mb-5 border-t border-[#E2E8F0]"></div>
                }

                <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3" [class.mt-5]="!showFooterDivider" [class.sm:flex-row-reverse]="!cancelLabel">
                  @if (cancelLabel) {
                    <button
                      type="button"
                      (click)="secondaryLabel ? onSecondaryAction() : onClose()"
                      class="w-full sm:flex-1 py-2.5 px-4 rounded-lg border border-[#7C0E44] text-[#7C0E44] text-sm font-medium hover:bg-[#FCF0F2] transition-colors cursor-pointer"
                    >
                      {{ cancelLabel }}
                    </button>
                  }
                  @if (extraLabel) {
                    <span
                      class="inline-flex w-full sm:flex-1"
                      [class.cursor-not-allowed]="disablePrimary || primaryLoading || extraLoading"
                      [attr.title]="disablePrimary && !primaryLoading && primaryTitle ? primaryTitle : null"
                    >
                      <button
                        type="button"
                        (click)="extraAction.emit()"
                        [disabled]="disablePrimary || primaryLoading || extraLoading"
                        [attr.aria-busy]="extraLoading ? 'true' : null"
                        class="w-full py-2.5 px-4 rounded-lg border border-[#7C0E44] text-[#7C0E44] text-sm font-semibold hover:bg-[#F8EDF1] transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-2"
                      >
                        @if (extraLoading) {
                          <span class="app-loader app-loader--inline" aria-hidden="true">
                            <span class="minimal-orbit"></span>
                          </span>
                        }
                        {{ extraLabel }}
                      </button>
                    </span>
                  }
                  @if (primaryLabel) {
                    <span
                      class="inline-flex w-full"
                      [class.sm:flex-1]="cancelLabel"
                      [class.sm:w-auto]="!cancelLabel"
                      [class.cursor-not-allowed]="disablePrimary || primaryLoading"
                      [attr.title]="disablePrimary && !primaryLoading && primaryTitle ? primaryTitle : null"
                    >
                      <button
                        type="button"
                        (click)="onPrimaryAction()"
                        [disabled]="disablePrimary || primaryLoading"
                        [attr.aria-busy]="primaryLoading ? 'true' : null"
                        class="w-full py-2.5 px-5 rounded-lg text-white! text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-2"
                        [ngClass]="primaryVariantClass"
                        [class.sm:min-w-[130px]]="!cancelLabel"
                      >
                        @if (primaryLoading) {
                          <span class="app-loader app-loader--inline loader-inverse" aria-hidden="true">
                            <span class="minimal-orbit"></span>
                          </span>
                        }
                        {{ primaryLabel }}
                      </button>
                    </span>
                  }
                </div>
              </div>
            }

          </div>
        </div>
      </div>
    }
  `
})
export class ActionModalComponent implements OnChanges, OnDestroy {
  private static nextId = 0;
  private readonly modalService = inject(ModalService);
  private wasOpen = false;

  readonly titleId = `action-modal-title-${++ActionModalComponent.nextId}`;

  @Input() isOpen = false;
  @Input() title = '';
  @Input() description = '';
  @Input() badge = '';
  @Input() primaryLabel = 'Confirm';
  @Input() secondaryLabel = 'Cancel';
  @Input() showPrimaryArrow = true;
  @Input() showAccentBar = false;
  @Input() accentBarClass = 'bg-navy';
  /**
   * The dialog needs a way to close. There is no top-right ✕: when the dialog has no secondary button and its
   * primary button is not itself a close button (Close, OK, Done), a "Cancel" button that emits `close` is shown.
   */
  @Input() showCloseButton = false;
  @Input() showFooterDivider = true;
  @Input() size?: ActionModalSize;
  @Input() maxWidthClass = 'max-w-[490px]';
  @Input() closeOnBackdrop = true;
  @Input() disablePrimary = false;
  /** Optional tooltip shown when hovering over a disabled primary button. */
  @Input() primaryTitle = '';
  /** The primary action is running (e.g. saving): the button shows a loader and cannot be pressed again. */
  @Input() primaryLoading = false;
  /**
   * A second action next to the primary one (e.g. "Save & Assign"), outlined. Disabled together with the primary
   * button; shows the loader while `extraLoading`. Empty: no button.
   */
  @Input() extraLabel = '';
  @Input() extraLoading = false;
  @Input() reverseButtons = false;
  /** When true, forces the modal body to scroll internally instead of natural height with overlay dropdowns */
  @Input() scrollable = false;
  /** Colour of the primary action button. 'primary' keeps the default dark brand blue. */
  @Input() primaryVariant: 'primary' | 'success' | 'danger' = 'primary';

  /** The left footer button: the screen's secondary label, else the automatic "Cancel" (see `showCloseButton`). */
  get cancelLabel(): string {
    if (this.secondaryLabel) return this.secondaryLabel;
    if (!this.showCloseButton) return '';
    return /^(close|ok|done|cancel)$/i.test(this.primaryLabel.trim()) ? '' : 'Cancel';
  }

  get resolvedMaxWidthClass(): string {
    if (this.size && ACTION_MODAL_WIDTHS[this.size]) {
      return ACTION_MODAL_WIDTHS[this.size];
    }
    return this.maxWidthClass;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen']) {
      if (this.isOpen && !this.wasOpen) {
        this.modalService.registerModalOpen();
        this.wasOpen = true;
      } else if (!this.isOpen && this.wasOpen) {
        this.modalService.registerModalClose();
        this.wasOpen = false;
      }
    }
  }

  ngOnDestroy(): void {
    if (this.wasOpen) {
      this.modalService.registerModalClose();
      this.wasOpen = false;
    }
  }

  get primaryVariantClass(): string {
    switch (this.primaryVariant) {
      case 'success':
        return 'bg-emerald-600 hover:bg-emerald-700';
      case 'danger':
        return 'bg-rose-600 hover:bg-rose-700';
      default:
        return 'bg-navy hover:bg-navy-dark';
    }
  }

  @Output() primaryAction = new EventEmitter<void>();
  /** The optional button next to the primary one (`extraLabel`, e.g. "Save & Assign"). */
  @Output() extraAction = new EventEmitter<void>();
  @Output() secondaryAction = new EventEmitter<void>();
  @Output() close = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen) {
      this.onClose();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (this.closeOnBackdrop && event.target === event.currentTarget) {
      this.onClose();
    }
  }

  onPrimaryAction(): void {
    this.primaryAction.emit();
  }

  onSecondaryAction(): void {
    this.secondaryAction.emit();
  }

  onClose(): void {
    this.close.emit();
  }
}
