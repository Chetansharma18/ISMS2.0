import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  forwardRef,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ButtonComponent } from '../../button/button.component';
import { IconComponent } from '../../icon/icon.component';
import { InputDirective, InputSize } from '../input/input.directive';
import { dateProblem, displayToIso, isoToDisplay, maskTyped, toIsoDay } from './date-input.util';

/**
 * The date field of the portal. It always shows and takes dd/mm/yyyy, whatever language the browser is set to
 * (a native <input type="date"> shows mm/dd/yyyy in an English (US) browser). The value stays the ISO day
 * the backend uses, 'yyyy-mm-dd' ('' when empty), so it replaces <input type="date"> one for one:
 *
 *   <app-date-input [(ngModel)]="from" [max]="to" size="sm" ariaLabel="From" />
 *   <app-date-input inputId="close" [(ngModel)]="form.closingDate" [min]="today" [invalid]="submitted && !form.closingDate" />
 *   <app-date-input [formControl]="dob" [max]="today" />
 *
 * Type the digits (the slashes come by themselves) or open the calendar with the button. A day that is not real or
 * is outside min / max is shown in red with the reason and is not given to the form until it is fixed.
 */
@Component({
  selector: 'app-date-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InputDirective, ButtonComponent, IconComponent],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateInputComponent), multi: true }],
  host: { class: 'app-date-input' },
  template: `
    <input
      #field
      appInput
      type="text"
      inputmode="numeric"
      autocomplete="off"
      maxlength="10"
      class="w-full tabular-nums date-input-field"
      [size]="size()"
      [invalid]="invalid() || !!problem()"
      [class.is-edited]="edited()"
      [attr.id]="inputId() || null"
      [attr.aria-label]="ariaLabel() || null"
      [attr.title]="problem() || null"
      [placeholder]="placeholder()"
      [disabled]="disabled()"
      [readOnly]="readonly()"
      [value]="text()"
      (input)="onType($event)"
      (blur)="onBlur()"
      (keydown.enter)="commit()"
    />
    <button
      appButton
      type="button"
      variant="ghost"
      size="sm"
      iconOnly
      class="date-input-button"
      [disabled]="disabled() || readonly()"
      [attr.aria-label]="'Open calendar' + (ariaLabel() ? ' for ' + ariaLabel() : '')"
      title="Open calendar"
      (click)="openCalendar()"
    >
      <app-icon name="calendar" size="sm" />
    </button>
    <!-- The browser's calendar only; never shown as a field, so its own date format never reaches the user. -->
    <input
      #picker
      type="date"
      class="date-input-picker"
      tabindex="-1"
      aria-hidden="true"
      [attr.min]="minDay() || null"
      [attr.max]="maxDay() || null"
      [value]="value()"
      (change)="onPicked($event)"
    />
  `,
  styles: [
    `
      :host { position: relative; display: block; width: 100%; }
      :host .date-input-field { padding-right: 2.25rem; }
      :host .date-input-button { position: absolute; right: 0.25rem; top: 50%; transform: translateY(-50%); }
      :host .date-input-picker {
        position: absolute; left: 0; bottom: 0; width: 100%; height: 0; padding: 0; border: 0; margin: 0;
        opacity: 0; pointer-events: none;
      }
    `
  ]
})
export class DateInputComponent implements ControlValueAccessor {
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
  readonly size = input<InputSize>('md');
  readonly placeholder = input('dd/mm/yyyy');
  /** Shows the error border (e.g. a required date left empty). A wrong date shows it by itself. */
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly readonly = input(false, { transform: booleanAttribute });
  /** Marks a value changed in an edit form (the same highlight as the other fields). */
  readonly edited = input(false, { transform: booleanAttribute });
  /** The id of the text field, for a <label for="...">. */
  readonly inputId = input('');
  readonly ariaLabel = input('');
  /** Without a form: the ISO day each time it changes ('' when cleared). */
  readonly dateChange = output<string>();

  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');

  /** The ISO day given to the form ('' when empty). */
  protected readonly value = signal('');
  /** What the field shows (dd/mm/yyyy, or what is being typed). */
  protected readonly text = signal('');
  protected readonly disabled = signal(false);
  /** Set when the user leaves a date that cannot be used. */
  protected readonly problem = signal<string | null>(null);
  protected readonly minDay = computed(() => toIsoDay(this.min()));
  protected readonly maxDay = computed(() => toIsoDay(this.max()));

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    const iso = toIsoDay(value);
    this.value.set(iso);
    this.text.set(isoToDisplay(iso));
    this.problem.set(null);
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onType(event: Event): void {
    const el = event.target as HTMLInputElement;
    const masked = maskTyped(el.value);
    if (masked !== el.value) el.value = masked;
    this.text.set(masked);
    this.problem.set(null);
    // A complete day is used at once (a filter applies without leaving the field); clearing the field clears it.
    if (masked.length === 10 || masked === '') this.commit();
  }

  protected onBlur(): void {
    this.commit();
    this.onTouched();
  }

  /** Uses what is typed when it is a usable day, clears the value when the field is empty, else shows why. */
  protected commit(): void {
    const text = this.text();
    const why = dateProblem(text, this.minDay(), this.maxDay());
    if (why) {
      this.problem.set(why);
      return;
    }
    this.problem.set(null);
    const iso = text ? displayToIso(text) ?? '' : '';
    if (iso) this.text.set(isoToDisplay(iso));
    this.emit(iso);
  }

  protected openCalendar(): void {
    const el = this.picker().nativeElement;
    try {
      el.showPicker();
    } catch {
      // Older browsers: the field keeps working by typing.
      this.field().nativeElement.focus();
    }
  }

  protected onPicked(event: Event): void {
    const iso = toIsoDay((event.target as HTMLInputElement).value);
    this.text.set(isoToDisplay(iso));
    this.problem.set(null);
    this.emit(iso);
    this.onTouched();
  }

  private emit(iso: string): void {
    if (iso === this.value()) return;
    this.value.set(iso);
    this.onChange(iso);
    this.dateChange.emit(iso);
  }
}
