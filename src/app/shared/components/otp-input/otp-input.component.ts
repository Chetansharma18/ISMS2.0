import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, booleanAttribute, computed, input, model, output, viewChildren } from '@angular/core';

/**
 * A one-time-password field made of one box per digit. It handles typing, backspace, arrow keys and
 * pasting a whole code, and moves the cursor between the boxes.
 *
 *   <app-otp-input [(value)]="otp" [invalid]="!!error()" (completed)="verify()" />
 *
 * `value` holds the digits typed so far (up to `length`). `completed` fires when all boxes are filled.
 * For a PIN: `<app-otp-input [length]="4" masked label="New PIN" [(value)]="pin" />` (digits shown as dots).
 */
@Component({
  selector: 'app-otp-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex w-full min-w-0 items-center justify-center gap-2 sm:gap-3', '(paste)': 'onPaste($event)' },
  template: `
    @for (digit of digits(); track $index; let i = $index) {
      <input
        #box
        [type]="masked() && !revealed() ? 'password' : 'text'"
        inputmode="numeric"
        maxlength="1"
        pattern="[0-9]*"
        [attr.autocomplete]="masked() ? 'off' : 'one-time-code'"
        [attr.aria-label]="(label() ? label() + ' digit ' : 'Digit ') + (i + 1)"
        [attr.aria-invalid]="invalid() ? 'true' : null"
        [value]="digit"
        [disabled]="disabled()"
        (input)="onInput($event, i)"
        (keydown)="onKeydown($event, i)"
        (focus)="selectAll($event)"
        class="w-11 h-12 sm:w-[50px] sm:h-[50px] min-w-0 text-center text-lg sm:text-xl font-semibold text-[#20242C] bg-white border rounded-[10px] outline-none focus:outline-none focus-visible:outline-none transition-all select-none selection:bg-transparent focus:border-[#7B1049] focus:ring-2 focus:ring-[#7B1049]/20 disabled:opacity-50 disabled:bg-[#F8F9FA]"
        [class.border-[#B42318]]="invalid()"
        [class.bg-[#FEF3F2]/40]="invalid()"
        [class.border-[#98A2B3]]="digit !== '' && !invalid()"
        [class.border-[#E2E4E8]]="digit === '' && !invalid()"
      />
    }
  `
})
export class OtpInputComponent {
  readonly length = input(6);
  readonly value = model('');
  readonly invalid = input(false);
  readonly disabled = input(false);
  /** Focus the first box when the field appears. */
  readonly autofocus = input(true);
  /** Hide the digits (a PIN): each box shows a dot unless `revealed` is true. */
  readonly masked = input(false, { transform: booleanAttribute });
  /** Temporarily reveal masked digits (e.g. via a single "Show PIN" toggle below the group). */
  readonly revealed = input(false);
  /** Name read out for the boxes, e.g. "New PIN" gives "New PIN digit 1" (two fields on one form stay distinct). */
  readonly label = input('');

  readonly completed = output<string>();

  private readonly boxes = viewChildren<ElementRef<HTMLInputElement>>('box');

  protected readonly digits = computed(() => {
    const value = this.value();
    return Array.from({ length: this.length() }, (_, i) => value.charAt(i));
  });

  constructor() {
    afterNextRender(() => {
      if (this.autofocus()) this.focus(0);
    });
  }

  /** Moves the cursor to a box, for example back to the first one after a resend. */
  focus(index: number): void {
    this.boxes()[index]?.nativeElement.focus();
  }

  protected selectAll(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  protected onInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const digit = input.value.replace(/\D/g, '').slice(-1);
    input.value = digit;
    const current = this.value();
    // The code never has gaps: a digit typed past the end is added at the end.
    const at = Math.min(index, current.length);
    this.update(digit ? current.slice(0, at) + digit + current.slice(at + 1) : current.slice(0, at) + current.slice(at + 1));
    if (digit && index < this.length() - 1) this.focus(index + 1);
  }

  protected onKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Backspace') {
      if (!this.digits()[index] && index > 0) {
        event.preventDefault();
        const current = this.value();
        this.update(current.slice(0, index - 1) + current.slice(index));
        this.focus(index - 1);
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      this.focus(index - 1);
    } else if (event.key === 'ArrowRight' && index < this.length() - 1) {
      this.focus(index + 1);
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    const pasted = (event.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, this.length());
    if (!pasted) return;
    event.preventDefault();
    this.update(pasted);
    this.focus(Math.min(pasted.length, this.length() - 1));
  }

  private update(value: string): void {
    const next = value.slice(0, this.length());
    this.value.set(next);
    if (next.length === this.length()) this.completed.emit(next);
  }
}
