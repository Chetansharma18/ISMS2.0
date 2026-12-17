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
import { ModalService } from '../../services/modal.service';
import { ButtonComponent } from '../button/button.component';

export type ModalSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';

const WIDTH: Record<ModalSize, string> = {
  xs: 'max-w-[360px]',
  sm: 'max-w-[400px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[720px]',
  xl: 'max-w-[960px]',
  '2xl': 'max-w-[1200px]',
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
      class="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto font-sans print:static print:p-0 print:block print:bg-white"
      style="background: rgba(10, 20, 40, 0.45); backdrop-filter: blur(3px);"
      (click)="onBackdrop($event)"
    >
      <div
        class="w-full bg-white rounded-xl border border-[#E4E7F1] relative font-sans my-auto flex flex-col overflow-hidden max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] print:max-h-none print:overflow-visible"
        [class.max-h-[82vh]]="scrollBody()"
        style="box-shadow: 0 20px 60px rgba(0,0,0,0.18);"
        [class]="widthClass()"
        role="dialog"
        aria-modal="true"
        [attr.aria-labelledby]="title() ? titleId : null"
        (click)="$event.stopPropagation()"
      >
        <!-- Header -->
        @if (title()) {
<<<<<<< HEAD
          <div class="px-4 sm:px-7 py-4 bg-[#F8EDF1] border-b border-[#EADCE2] shrink-0 rounded-t-[11px]">
            <h2 [id]="titleId" class="text-[#7C0E44]" style="font-size: 18px; font-weight: 800; line-height: 24px; letter-spacing: -0.01em;">
              {{ title() }}
            </h2>
            @if (subtitle()) {
              <p class="mt-1 text-[#625663] font-normal leading-relaxed text-xs">
=======
          <div class="px-5 sm:px-6 py-4 bg-[#F8F9FD] border-b border-[#E4E7F1] shrink-0">
            <h2 [id]="titleId" class="m-0 text-[#0B2A6B]" style="font-size: 18px; font-weight: 700; line-height: 24px; letter-spacing: -0.01em;">
              {{ title() }}
            </h2>
            @if (subtitle()) {
              <p class="m-0 mt-1 text-[#525B76] font-normal leading-relaxed text-xs">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                {{ subtitle() }}
              </p>
            }
          </div>
        }

        <!-- Body -->
<<<<<<< HEAD
        <div class="px-4 sm:px-7 py-4 first:rounded-t-[11px] last:rounded-b-[11px]" [class.flex-1]="scrollBody()" [class.min-h-0]="scrollBody()" [class.overflow-auto]="scrollBody()" [class.overflow-visible]="!scrollBody()">
=======
        <!-- The body scrolls so the header and footer always stay on screen. Dropdowns float above it (OverlayService). -->
        <div class="px-5 sm:px-6 py-4 flex-1 min-h-0 overflow-y-auto print:overflow-visible">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
          <ng-content />
        </div>

        <!-- Footer -->
        <div class="px-4 sm:px-7 py-4 border-t border-[#EADCE2] bg-[#FCF8FA] flex items-center justify-end gap-2.5 shrink-0 whitespace-nowrap empty:hidden print:hidden rounded-b-[11px]">
          <!-- No top-right ✕: the footer's Cancel closes the dialog (turn off with [showClose]="false" when the
               dialog has its own Cancel / Close button) -->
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

  readonly title = input('');
  readonly subtitle = input('');
  readonly size = input<ModalSize>('md');
  /** A width class that replaces `size` for the odd dialog, for example `max-w-[560px]`. */
  readonly widthOverride = input('');
  /** Shows a "Cancel" button in the footer that emits `close`. */
  readonly showClose = input(true);
  readonly closeOnBackdrop = input(true);
  /**
   * The dialog always fits the screen and its body scrolls when the content is taller.
   * `scrollBody` additionally caps the dialog at 82% of the screen height.
   */
  readonly scrollBody = input(false);

  readonly close = output<void>();

  protected readonly titleId = `app-modal-title-${++nextId}`;
  protected readonly widthClass = computed(() => this.widthOverride() || WIDTH[this.size()]);

  ngOnInit(): void {
    this.modalService.registerModalOpen();
  }

  ngOnDestroy(): void {
    this.modalService.registerModalClose();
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
