import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, booleanAttribute, computed, input, model, output, viewChildren } from '@angular/core';

/**
 * A one-time-password / PIN field made of one box per digit. Enforces sequential numeric-only entry
 * (boxes must be filled from left to right without skipping), handles backspace, arrow keys and
 * pasting, and moves focus automatically between boxes.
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
  host: { class: 'flex w-full min-w-0 items-center justify-between gap-1 sm:gap-1.5', '(paste)': 'onPaste($event)' },
  template: `
    @for (digit of digits(); track $index; let i = $index) {
      <input
        #box
        [type]="masked() ? 'password' : 'text'"
        inputmode="numeric"
        maxlength="1"
        pattern="[0-9]*"
        [attr.autocomplete]="masked() ? 'off' : 'one-time-code'"
        [attr.aria-label]="(label() ? label() + ' digit ' : 'Digit ') + (i + 1)"
        [attr.tabindex]="i > firstEmptyIndex() ? -1 : 0"
        [value]="digit"
        [disabled]="disabled()"
        (input)="onInput($event, i)"
        (keydown)="onKeydown($event, i)"
        (focus)="onFocus($event, i)"
        class="flex-1 min-w-0 max-w-12 h-12 sm:h-13 text-center text-xl font-bold text-navy bg-white border rounded-xl outline-none transition-all shadow-2xs select-none focus:border-navy focus:ring-2 focus:ring-navy/15 disabled:opacity-50"
        [class.border-rose-400]="invalid()"
        [class.border-navy]="digit !== '' && !invalid()"
        [class.border-slate-300]="digit === '' && !invalid()"
      />
      @if (i < length() - 1) {
        <span class="w-1.5 sm:w-2.5 h-0.5 bg-slate-300 shrink-0"></span>
      }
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
  /** Hide the digits (a PIN): each box shows a dot. */
  readonly masked = input(false, { transform: booleanAttribute });
  /** Name read out for the boxes, e.g. "New PIN" gives "New PIN digit 1" (two fields on one form stay distinct). */
  readonly label = input('');

  readonly completed = output<string>();

  private readonly boxes = viewChildren<ElementRef<HTMLInputElement>>('box');

  private readonly sanitizedValue = computed(() => this.value().replace(/\D/g, '').slice(0, this.length()));

  /** The furthest box the user is allowed to focus (first unfilled box, or the last box when full). */
  protected readonly firstEmptyIndex = computed(() => Math.min(this.sanitizedValue().length, this.length() - 1));

  protected readonly digits = computed(() => {
    const value = this.sanitizedValue();
    return Array.from({ length: this.length() }, (_, i) => value.charAt(i));
  });

  constructor() {
    afterNextRender(() => {
      if (this.autofocus()) this.focus(0);
    });
  }

  /** Moves the cursor to a box, clamped so focus never skips past an empty earlier box. */
  focus(index: number): void {
    const target = Math.max(0, Math.min(index, this.firstEmptyIndex()));
    this.boxes()[target]?.nativeElement.focus();
  }

  protected onFocus(event: Event, index: number): void {
    const allowed = this.firstEmptyIndex();
    if (index > allowed) {
      this.focus(allowed);
      return;
    }
    (event.target as HTMLInputElement).select();
  }

  protected onInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const raw = input.value;
    const current = this.sanitizedValue();
    const at = Math.min(index, current.length);

    if (raw === '') {
      const next = current.slice(0, at) + current.slice(at + 1);
      this.update(next);
      this.syncBoxes(next);
      return;
    }

    const digit = raw.replace(/\D/g, '').slice(-1);
    if (!digit) {
      this.syncBoxes(current);
      return;
    }

    const next = (current.slice(0, at) + digit + current.slice(at + 1)).slice(0, this.length());
    this.update(next);
    this.syncBoxes(next);
    if (at < this.length() - 1) {
      this.focus(at + 1);
    }
  }

  protected onKeydown(event: KeyboardEvent, index: number): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const current = this.sanitizedValue();
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (this.digits()[index]) {
        const next = current.slice(0, index) + current.slice(index + 1);
        this.update(next);
        this.syncBoxes(next);
        this.focus(Math.min(index, next.length));
      } else if (index > 0) {
        const next = current.slice(0, index - 1) + current.slice(index);
        this.update(next);
        this.syncBoxes(next);
        this.focus(index - 1);
      }
      return;
    }

    if (event.key === 'Delete') {
      event.preventDefault();
      if (this.digits()[index]) {
        const next = current.slice(0, index) + current.slice(index + 1);
        this.update(next);
        this.syncBoxes(next);
      }
      return;
    }

    if (event.key === 'ArrowLeft') {
      if (index > 0) {
        event.preventDefault();
        this.focus(index - 1);
      }
      return;
    }

    if (event.key === 'ArrowRight') {
      if (index < this.firstEmptyIndex()) {
        event.preventDefault();
        this.focus(index + 1);
      }
      return;
    }

    // Block all non-digit printable characters (letters, spaces, symbols, '+', '-', '.', 'e')
    if (event.key.length === 1 && !/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const pasted = (event.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, this.length());
    if (!pasted) return;
    this.update(pasted);
    this.syncBoxes(pasted);
    this.focus(Math.min(pasted.length, this.length() - 1));
  }

  /** Keeps every box's DOM value strictly aligned with `value` so skipped boxes never retain stray characters. */
  private syncBoxes(value: string): void {
    this.boxes().forEach((ref, i) => {
      ref.nativeElement.value = value.charAt(i);
    });
  }

  private update(value: string): void {
    const next = value.replace(/\D/g, '').slice(0, this.length());
    this.value.set(next);
    if (next.length === this.length()) this.completed.emit(next);
  }
}
