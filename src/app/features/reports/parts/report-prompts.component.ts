import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DropdownComponent, DropdownItem, InputDirective, DateInputComponent } from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { itemsOf } from '../../orders/order-api';
import { OPERATOR_LABEL, PERIOD_LABEL, ReportOption, ReportPrompt } from '../reports.models';
import { replaceEmdLabel } from '../../../shared/utils/field-label.util';
import { opValueShape, parsePeriod } from '../reports.util';

/**
 * The prompted filters of a report (the backend's `prompts`): one control per prompt, by its type and operator. Dates
 * take a relative period ("This month", "Last N days") or dates; text and enum prompts with a list of values use the
 * values the caller may see (GET /reports/sources/{code}/lookups/{field}). "Apply" emits field -> value.
 */
@Component({
  selector: 'app-report-prompts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateInputComponent, FormsModule, ButtonComponent, DropdownComponent, InputDirective],
  template: `
    @if (shown().length) {
      <div class="grid grid-cols-12 gap-x-4 gap-y-3 items-end">
        @for (p of shown(); track p.field) {
          <div class="col-span-12 sm:col-span-6 lg:col-span-3">
            <label class="block mb-1 text-xs font-semibold text-slate-700" [attr.for]="'rp-' + p.field">
              {{ displayLabel(p.label) }} <span class="font-normal text-slate-500">({{ opLabel(p.op) }})</span>@if (p.required) {<span class="text-rose-600">*</span>}
            </label>

            @if (p.type === 'Date' || p.type === 'DateTime') {
              <app-dropdown size="sm" [inputId]="'rp-' + p.field" [options]="periodOptions(p)" [value]="periodOf(p)" (valueChange)="setPeriod(p, $event)" />
              @if (periodOf(p) === 'lastNDays') {
                <input appInput size="sm" type="number" min="1" max="3660" class="w-full mt-1.5 tabular-nums" placeholder="Days"
                  [ngModel]="daysOf(p)" (ngModelChange)="set(p, 'lastNDays:' + ($event || 1))" />
              } @else if (periodOf(p) === 'custom') {
                @if (shape(p) === 'range') {
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5">
                    <app-date-input size="sm" class="w-full" [ngModel]="rangeOf(p)[0]" (ngModelChange)="setRange(p, 0, $event)" ariaLabel="From" />
                    <app-date-input size="sm" class="w-full" [ngModel]="rangeOf(p)[1]" (ngModelChange)="setRange(p, 1, $event)" ariaLabel="To" />
                  </div>
                } @else {
                  <app-date-input size="sm" class="w-full mt-1.5" [ngModel]="textOf(p)" (ngModelChange)="set(p, $event)" />
                }
              }
            } @else if (lookups()[p.field]; as opts) {
              @if (shape(p) === 'list') {
                <app-dropdown multiple size="sm" [inputId]="'rp-' + p.field" [options]="opts" [values]="listOf(p)" [searchable]="true"
                  (valuesChange)="setList(p, $event)" />
              } @else {
                <app-dropdown size="sm" [inputId]="'rp-' + p.field" [options]="opts" [value]="textOf(p)" [searchable]="opts.length > 8" [clearable]="true"
                  (valueChange)="setChoice(p, $event)" />
              }
            } @else if (shape(p) === 'range') {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input appInput size="sm" type="number" class="w-full tabular-nums" placeholder="From" [ngModel]="rangeOf(p)[0]" (ngModelChange)="setRange(p, 0, $event)" />
                <input appInput size="sm" type="number" class="w-full tabular-nums" placeholder="To" [ngModel]="rangeOf(p)[1]" (ngModelChange)="setRange(p, 1, $event)" />
              </div>
            } @else if (shape(p) === 'list') {
              <input appInput size="sm" class="w-full" [id]="'rp-' + p.field" placeholder="Values separated by commas" [ngModel]="listOf(p).join(', ')"
                (ngModelChange)="setList(p, splitList($event))" />
            } @else {
              <input appInput size="sm" class="w-full" [id]="'rp-' + p.field" [type]="p.type === 'Number' || p.type === 'Money' ? 'number' : 'text'"
                [ngModel]="textOf(p)" (ngModelChange)="set(p, p.type === 'Number' || p.type === 'Money' ? numberOr($event) : $event)" />
            }
          </div>
        }
        <div class="col-span-12 sm:col-span-6 lg:col-span-3 flex gap-2">
          <button appButton size="sm" type="button" [disabled]="busy()" (click)="apply.emit(values())">Apply</button>
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="clear()">Clear</button>
        </div>
      </div>
    }
  `
})
export class ReportPromptsComponent {
  private readonly http = inject(HttpService);
  private readonly destroyRef = inject(DestroyRef);

  readonly prompts = input<ReportPrompt[]>([]);
  /** The report's data source (for the value lists). */
  readonly sourceCode = input('');
  readonly relativePeriods = input<string[]>([]);
  readonly lang = input('en');
  readonly busy = input(false);
  readonly apply = output<Record<string, unknown>>();

  readonly values = signal<Record<string, unknown>>({});
  /** Field -> its value list (when the field has one). */
  readonly lookups = signal<Record<string, DropdownItem[]>>({});
  /** Field -> raw value by option text (lookups answer numbers too). */
  private readonly raw = new Map<string, Map<string, unknown>>();
  private readonly asked = new Set<string>();

  /** Prompts that take a value (Yes / No / empty operators take none). */
  readonly shown = signal<ReportPrompt[]>([]);

  constructor() {
    effect(() => {
      const prompts = this.prompts();
      untracked(() => {
        this.shown.set(prompts.filter(p => opValueShape(p.op) !== 'none'));
        const values: Record<string, unknown> = {};
        for (const p of prompts) values[p.field] = p.value ?? null;
        this.values.set(values);
        for (const p of prompts) this.loadLookup(p);
      });
    });
  }

  displayLabel(label: string): string {
    return replaceEmdLabel(label);
  }

  opLabel(op: string): string {
    return OPERATOR_LABEL[op] ?? op;
  }

  shape(p: ReportPrompt) {
    return opValueShape(p.op);
  }

  textOf(p: ReportPrompt): string {
    const v = this.values()[p.field];
    return v === null || v === undefined || Array.isArray(v) ? '' : String(v);
  }

  listOf(p: ReportPrompt): string[] {
    const v = this.values()[p.field];
    return Array.isArray(v) ? v.map(x => String(x)) : [];
  }

  rangeOf(p: ReportPrompt): [unknown, unknown] {
    const v = this.values()[p.field];
    return Array.isArray(v) ? [v[0] ?? null, v[1] ?? null] : [null, null];
  }

  periodOptions(p: ReportPrompt): DropdownItem[] {
    return [
      { value: '', label: 'Any time' },
      ...this.relativePeriods().map(r => ({ value: r, label: PERIOD_LABEL[r] ?? r })),
      { value: 'custom', label: this.shape(p) === 'range' ? 'Between dates' : 'On a date' }
    ];
  }

  periodOf(p: ReportPrompt): string {
    const v = this.values()[p.field];
    if (v === null || v === undefined || v === '') return '';
    return parsePeriod(v)?.period ?? 'custom';
  }

  daysOf(p: ReportPrompt): number {
    return parsePeriod(this.values()[p.field])?.days ?? 30;
  }

  setPeriod(p: ReportPrompt, period: string): void {
    if (!period) this.set(p, null);
    else if (period === 'lastNDays') this.set(p, 'lastNDays:30');
    else if (period === 'custom') this.set(p, this.shape(p) === 'range' ? [null, null] : '');
    else this.set(p, period);
  }

  set(p: ReportPrompt, value: unknown): void {
    this.values.update(v => ({ ...v, [p.field]: value }));
  }

  setRange(p: ReportPrompt, i: 0 | 1, value: unknown): void {
    const r = [...this.rangeOf(p)];
    r[i] = value === '' ? null : p.type === 'Number' || p.type === 'Money' ? this.numberOr(value) : value;
    this.set(p, r.every(x => x === null) ? null : r);
  }

  setChoice(p: ReportPrompt, text: string): void {
    this.set(p, text === '' ? null : (this.raw.get(p.field)?.get(text) ?? text));
  }

  setList(p: ReportPrompt, texts: string[]): void {
    const map = this.raw.get(p.field);
    this.set(p, texts.length ? texts.map(t => map?.get(t) ?? t) : null);
  }

  splitList(text: string): string[] {
    return text.split(',').map(s => s.trim()).filter(Boolean);
  }

  numberOr(value: unknown): unknown {
    if (value === '' || value === null || value === undefined) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }

  clear(): void {
    const values: Record<string, unknown> = {};
    for (const p of this.prompts()) values[p.field] = null;
    this.values.set(values);
    this.apply.emit(values);
  }

  /** The value list of a text / enum prompt that compares to values (not "contains"); a field without one keeps a text box. */
  private loadLookup(p: ReportPrompt): void {
    const wanted = (p.type === 'Text' || p.type === 'Enum') && ['eq', 'neq', 'in', 'notIn'].includes(p.op);
    const code = this.sourceCode();
    if (!wanted || !code || this.asked.has(p.field)) return;
    this.asked.add(p.field);
    // Quietly: a field without a value list answers 400, and the prompt then stays a text box.
    this.http
      .call<unknown>(API_ENDPOINTS.REPORTS.LOOKUP, {
        id: `${encodeURIComponent(code)}/lookups/${encodeURIComponent(p.field)}`,
        params: { lang: this.lang() },
        flags: { skipLoading: true, skipErrorToast: true, skipCache: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          const options = itemsOf<ReportOption>(r);
          const map = new Map<string, unknown>(options.map(o => [String(o.value), o.value]));
          this.raw.set(p.field, map);
          this.lookups.update(l => ({ ...l, [p.field]: options.map(o => ({ value: String(o.value), label: o.label })) }));
        },
        // No list for this field (or not allowed): it stays a text box.
        error: () => {}
      });
  }
}
