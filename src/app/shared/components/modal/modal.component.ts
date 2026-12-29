import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { ModalService } from '../../services/modal.service';

export type ModalSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

const WIDTH: Record<ModalSize, string> = {
  xs: 'max-w-[380px]',
  sm: 'max-w-[420px]',
  md: 'max-w-[480px]',
  lg: 'max-w-[600px]',
  xl: 'max-w-[920px]',
  '2xl': 'max-w-[1160px]',
  full: 'max-w-full'
};

let nextId = 0;

/**
 * The one dialog shell of the portal: dark overlay, white panel, navy accent bar, title with a
 * close button, scrolling body and an optional footer. Every dialog is built on it.
 *
 *   @if (open()) {
 *     <app-modal title="Approved Companies" subtitle="MMKVY" size="xl" (close)="open.set(false)">
 *       ...body...
 *       <ng-container modalFooter>
 *         <button appButton variant="outline" (click)="open.set(false)">Close</button>
 *       </ng-container>
 *     </app-modal>
 *   }
 *
 * The dialog exists while it is in the template, so wrap it in `@if`. It closes on Escape, on a
 * click outside the panel and on the close button; each emits `close`.
 */
@Component({
  selector: 'app-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent],
  host: {
    '[attr.title]': 'null'
  },
  template: `
    <div
      class="isms-modal-backdrop fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto font-sans print:static print:p-0 print:block print:bg-white"
      style="background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(2px);"
      (click)="onBackdrop($event)"
    >
      <div
        class="isms-modal-panel w-full bg-white rounded-[14px] border border-[#E2E4E8] relative font-sans my-auto flex flex-col"
        [class.overflow-visible]="!scrollBody()"
        [class.overflow-hidden]="scrollBody()"
        [class.max-h-[90dvh]]="scrollBody()"
        style="box-shadow: 0 20px 48px -12px rgba(16, 24, 40, 0.18), 0 4px 12px -2px rgba(16, 24, 40, 0.06);"
        [class]="widthClass()"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="title() ? titleId : null"
        [attr.aria-describedby]="subtitle() ? subtitleId : null"
        (click)="$event.stopPropagation()"
      >
        <!-- Header -->
        @if (title()) {
          <div class="px-5 sm:px-6 pt-5 pb-4 bg-white border-b border-[#EAECF0] shrink-0 rounded-t-[13px]">
            <h2 [id]="titleId" class="text-[#20242C] text-[18px] sm:text-[19px] font-semibold leading-6 tracking-[-0.01em]">
              {{ title() }}
            </h2>
            @if (subtitle()) {
              <p [id]="subtitleId" class="mt-1 text-[#667085] font-normal leading-5 text-[13.5px]">
                {{ subtitle() }}
              </p>
            }
          </div>
        }

        <!-- Body -->
        <div class="px-5 sm:px-6 py-4 sm:py-5 first:rounded-t-[13px] last:rounded-b-[13px]" [class.flex-1]="scrollBody()" [class.min-h-0]="scrollBody()" [class.overflow-auto]="scrollBody()" [class.overflow-visible]="!scrollBody()">
          <ng-content />
        </div>

        <!-- Footer -->
        <div class="px-5 sm:px-6 py-3.5 sm:py-4 border-t border-[#EAECF0] bg-[#F9FAFB] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 shrink-0 empty:hidden print:hidden rounded-b-[13px]">
          @if (showClose()) {
            <button appButton variant="outline" type="button" (click)="close.emit()">Cancel</button>
          }
          <ng-content select="[modalFooter]" />
        </div>
      </div>
    </div>
  `
})
export class ModalComponent implements OnInit, OnDestroy {
  private readonly modalService = inject(ModalService);
  private previouslyFocused: HTMLElement | null = null;

  readonly title = input('');
  readonly subtitle = input('');
  readonly size = input<ModalSize>('md');
  /** A width class that replaces `size` for the odd dialog, for example `max-w-[560px]`. */
  readonly widthOverride = input('');
  /** Shows a "Cancel" button in the footer that emits `close`. */
  readonly showClose = input(true);
  readonly closeOnBackdrop = input(true);
  /** Turn off when the body manages its own scrolling or contains overlay dropdowns. */
  readonly scrollBody = input(false);

  readonly close = output<void>();

  protected readonly titleId = `app-modal-title-${++nextId}`;
  protected readonly subtitleId = `app-modal-subtitle-${nextId}`;
  protected readonly widthClass = computed(() => this.widthOverride() || WIDTH[this.size()]);

  ngOnInit(): void {
    this.previouslyFocused = document.activeElement as HTMLElement | null;
    this.modalService.registerModalOpen();
  }

  ngOnDestroy(): void {
    this.modalService.registerModalClose();
    if (this.previouslyFocused && typeof this.previouslyFocused.focus === 'function') {
      queueMicrotask(() => this.previouslyFocused?.focus());
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close.emit();
  }

  protected onBackdrop(event: MouseEvent): void {
    if (this.closeOnBackdrop() && event.target === event.currentTarget) {
      this.close.emit();
    }
  }
}
