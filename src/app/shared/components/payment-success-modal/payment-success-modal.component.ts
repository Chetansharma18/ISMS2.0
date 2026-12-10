import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  OnDestroy,
  effect,
  inject,
  input,
  output
} from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { ModalService } from '../../services/modal.service';

export interface PaymentReceiptRow {
  label: string;
  value: string;
  /** Render in tabular figures with easy click-to-select (e.g. PRN, Transaction ID, Reference No.). */
  numeric?: boolean;
  /** Emphasize the value (e.g. Amount Paid or Application Reference No.). */
  highlight?: 'emerald' | 'brand';
}

/**
 * Realistic payment confirmation & receipt modal.
 * Stays open until the user explicitly closes it via the top-right cross mark (✕) or the action button.
 */
@Component({
  selector: 'app-payment-success-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent],
  template: `
    @if (isOpen()) {
      <div
        class="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto font-sans"
        style="background: rgba(10, 20, 40, 0.52); backdrop-filter: blur(4px);"
      >
        <div
          class="w-full max-w-[460px] bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden relative my-auto shadow-2xl"
          role="dialog"
          aria-modal="true"
          [attr.aria-labelledby]="titleId"
          (click)="$event.stopPropagation()"
        >
          <!-- Top emerald accent strip -->
          <div class="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500"></div>

          <!-- Top-right Close (✕) Button -->
          <button
            type="button"
            (click)="closed.emit()"
            class="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-white/95 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center shadow-2xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            aria-label="Close payment confirmation"
            title="Close"
          >
            <app-icon name="close" size="sm" [stroke]="2.25" />
          </button>

          <!-- Hero Confirmation Header -->
          <div class="px-6 pt-7 pb-5 text-center bg-gradient-to-b from-emerald-50/85 via-emerald-50/35 to-white">
            <!-- Animated Check Emblem -->
            <div class="w-16 h-16 mx-auto rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/25 ring-8 ring-emerald-100/90">
              <app-icon name="check" size="2xl" [stroke]="3" />
            </div>

            <!-- Verified Status Pill -->
            <div class="mt-4 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100/90 border border-emerald-200 text-emerald-800 text-[11px] font-semibold tracking-wide uppercase">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true"></span>
              <span>{{ statusBadge() }}</span>
            </div>

            <h3 [id]="titleId" class="mt-2.5 mb-0 text-xl sm:text-[22px] font-extrabold text-slate-900 tracking-tight">
              {{ title() }}
            </h3>

            @if (amount()) {
              <div class="mt-2 text-2xl sm:text-[28px] font-black text-emerald-700 tabular-nums tracking-tight leading-none">
                {{ amount() }}
              </div>
            }

            @if (subtitle()) {
              <p class="mt-2 mb-0 text-xs sm:text-[13px] text-slate-600 leading-relaxed max-w-[360px] mx-auto">
                {{ subtitle() }}
              </p>
            }
          </div>

          <!-- Perforated Receipt Divider -->
          <div class="relative flex items-center" aria-hidden="true">
            <span class="w-3.5 h-7 -ml-1.5 rounded-r-full bg-slate-900/15 border-r border-y border-slate-200/80 shrink-0"></span>
            <div class="flex-1 border-t border-dashed border-slate-200 mx-1"></div>
            <span class="w-3.5 h-7 -mr-1.5 rounded-l-full bg-slate-900/15 border-l border-y border-slate-200/80 shrink-0"></span>
          </div>

          <!-- Receipt Details Body -->
          <div class="px-6 pt-4 pb-5 space-y-4">
            <div class="rounded-xl bg-slate-50/90 border border-slate-200/90 divide-y divide-slate-200/75 text-xs">
              @for (row of rows(); track row.label) {
                <div class="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <span class="text-slate-500 text-[11.5px] font-medium shrink-0">{{ row.label }}</span>
                  <span
                    class="text-right break-all"
                    [class.tabular-nums]="row.numeric"
                    [class.select-all]="row.numeric"
                    [class.font-semibold]="!row.highlight"
                    [class.text-slate-800]="!row.highlight"
                    [class.font-extrabold]="row.highlight === 'emerald'"
                    [class.text-emerald-700]="row.highlight === 'emerald'"
                    [class.text-[13px]]="row.highlight === 'emerald'"
                    [class.font-bold]="row.highlight === 'brand'"
                    [class.text-[#0B3D91]]="row.highlight === 'brand'"
                  >
                    {{ row.value }}
                  </span>
                </div>
              }
            </div>

            <!-- Action Buttons -->
            <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
              @if (showDownloadReceipt()) {
                <button
                  appButton
                  variant="outline"
                  type="button"
                  class="sm:flex-1"
                  (click)="downloadReceipt.emit()"
                >
                  <app-icon name="download" size="sm" />
                  <span>Download Receipt</span>
                </button>
              }
              <button
                appButton
                type="button"
                class="sm:flex-1"
                (click)="closed.emit()"
              >
                <span>{{ primaryLabel() }}</span>
                <app-icon name="forward" size="sm" />
              </button>
            </div>

            @if (footerNote()) {
              <p class="m-0 pt-0.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 text-center">
                <app-icon name="shield-check" size="xs" class="text-emerald-600 shrink-0" />
                <span>{{ footerNote() }}</span>
              </p>
            }
          </div>
        </div>
      </div>
    }
  `
})
export class PaymentSuccessModalComponent implements OnDestroy {
  private static nextId = 0;
  private readonly modalService = inject(ModalService);
  private registered = false;

  protected readonly titleId = `payment-success-title-${++PaymentSuccessModalComponent.nextId}`;

  readonly isOpen = input(false);
  readonly title = input('Payment Successful');
  readonly subtitle = input('');
  readonly amount = input('');
  readonly statusBadge = input('Payment Verified');
  readonly rows = input<PaymentReceiptRow[]>([]);
  readonly primaryLabel = input('Continue');
  readonly showDownloadReceipt = input(false);
  readonly footerNote = input('Transaction verified via Rajasthan Payment Platform (RPP).');

  readonly closed = output<void>();
  readonly downloadReceipt = output<void>();

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (open && !this.registered) {
        this.modalService.registerModalOpen();
        this.registered = true;
      } else if (!open && this.registered) {
        this.modalService.registerModalClose();
        this.registered = false;
      }
    });
  }

  ngOnDestroy(): void {
    if (this.registered) {
      this.modalService.registerModalClose();
      this.registered = false;
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.isOpen()) {
      this.closed.emit();
    }
  }
}
