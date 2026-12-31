import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DropdownComponent, DropdownItem, InputDirective, DateInputComponent } from '../../../shared';
import { PERIOD_LABEL, ReportFieldType } from '../reports.models';
import { opValueShape, parsePeriod } from '../reports.util';

/**
 * The value of one filter condition, shaped by its operator (one value, a list for in / notIn, a pair for between,
 * none for empty / yes / no) and its field type. Date conditions also take a relative period. Enum fields with value
 * labels choose from them.
 */
@Component({
  selector: 'app-report-value-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateInputComponent, FormsModule, DropdownComponent, InputDirective],
  template: `
    @switch (shape()) {
      @case ('none') {
        <p class="text-[11px] text-slate-500 pt-2">No value needed.</p>
      }
      @default {
        @if (isDate()) {
          <app-dropdown size="sm" [options]="periodOptions()" [value]="period()" (valueChange)="setPeriod($event)" />
          @if (period() === 'lastNDays') {
            <input appInput size="sm" type="number" min="1" max="3660" class="w-full mt-1.5 tabular-nums" placeholder="Days" [ngModel]="days()"
              (ngModelChange)="valueChange.emit('lastNDays:' + ($event || 1))" />
          } @else if (period() === 'custom') {
            @if (shape() === 'range') {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5">
                <app-date-input size="sm" class="w-full" ariaLabel="From" [ngModel]="range()[0]" (ngModelChange)="setRange(0, $event)" />
                <app-date-input size="sm" class="w-full" ariaLabel="To" [ngModel]="range()[1]" (ngModelChange)="setRange(1, $event)" />
              </div>
            } @else {
              <app-date-input size="sm" class="w-full mt-1.5" [ngModel]="text()" (ngModelChange)="valueChange.emit($event || null)" />
            }
          }
        } @else if (labelOptions().length && shape() === 'list') {
          <app-dropdown multiple size="sm" [options]="labelOptions()" [values]="list()" (valuesChange)="valueChange.emit($event.length ? $event : null)" />
        } @else if (labelOptions().length) {
          <app-dropdown size="sm" [options]="labelOptions()" [value]="text()" [clearable]="true" (valueChange)="valueChange.emit($event || null)" />
        } @else if (shape() === 'range') {
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input appInput size="sm" type="number" class="w-full tabular-nums" placeholder="From" [ngModel]="range()[0]" (ngModelChange)="setRange(0, $event)" />
            <input appInput size="sm" type="number" class="w-full tabular-nums" placeholder="To" [ngModel]="range()[1]" (ngModelChange)="setRange(1, $event)" />
          </div>
        } @else if (shape() === 'list') {
          <input appInput size="sm" class="w-full" placeholder="Values separated by commas" [ngModel]="list().join(', ')" (ngModelChange)="setList($event)" />
        } @else {
          <input appInput size="sm" class="w-full" [type]="isNumber() ? 'number' : 'text'" [ngModel]="text()" (ngModelChange)="setOne($event)" />
        }
      }
    }
  `
})
export class ReportValueInputComponent {
  readonly type = input<ReportFieldType>('Text');
  readonly op = input('eq');
  readonly value = input<unknown>(null);
  readonly relativePeriods = input<string[]>([]);
  /** Enum value -> label (from the field). */
  readonly valueLabels = input<Record<string, string> | null | undefined>(null);
  readonly valueChange = output<unknown>();

  shape() {
    return opValueShape(this.op());
  }

  isDate(): boolean {
    return this.type() === 'Date' || this.type() === 'DateTime';
  }

  isNumber(): boolean {
    return this.type() === 'Number' || this.type() === 'Money';
  }

  labelOptions(): DropdownItem[] {
    return Object.entries(this.valueLabels() ?? {}).map(([value, label]) => ({ value, label }));
  }

  text(): string {
    const v = this.value();
    return v === null || v === undefined || Array.isArray(v) ? '' : String(v);
  }

  list(): string[] {
    const v = this.value();
    return Array.isArray(v) ? v.map(String) : [];
  }

  range(): [unknown, unknown] {
    const v = this.value();
    return Array.isArray(v) ? [v[0] ?? null, v[1] ?? null] : [null, null];
  }

  period(): string {
    const v = this.value();
    if (v === null || v === undefined || v === '') return '';
    return parsePeriod(v)?.period ?? 'custom';
  }

  days(): number {
    return parsePeriod(this.value())?.days ?? 30;
  }

  periodOptions(): DropdownItem[] {
    return [
      { value: '', label: 'Choose' },
      ...this.relativePeriods().map(r => ({ value: r, label: PERIOD_LABEL[r] ?? r })),
      { value: 'custom', label: this.shape() === 'range' ? 'Between dates' : 'On a date' }
    ];
  }

  setPeriod(p: string): void {
    if (!p) this.valueChange.emit(null);
    else if (p === 'lastNDays') this.valueChange.emit('lastNDays:30');
    else if (p === 'custom') this.valueChange.emit(this.shape() === 'range' ? [null, null] : '');
    else this.valueChange.emit(p);
  }

  setOne(v: unknown): void {
    if (v === '' || v === null || v === undefined) return this.valueChange.emit(null);
    if (this.isNumber()) {
      const n = Number(v);
      return this.valueChange.emit(Number.isFinite(n) ? n : v);
    }
    this.valueChange.emit(v);
  }

  setRange(i: 0 | 1, v: unknown): void {
    const r = [...this.range()];
    r[i] = v === '' || v === null || v === undefined ? null : this.isNumber() ? Number(v) : v;
    this.valueChange.emit(r.every(x => x === null) ? null : r);
  }

  setList(text: string): void {
    const parts = text.split(',').map(s => s.trim()).filter(Boolean);
    this.valueChange.emit(parts.length ? (this.isNumber() ? parts.map(Number) : parts) : null);
  }
}
