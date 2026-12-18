import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StorageService } from '../../../core/services/storage.service';
import { ButtonComponent } from '../button/button.component';
import { DropdownComponent, DropdownOption } from '../dropdown/dropdown.component';
import { InputDirective } from '../form-controls/input/input.directive';
import { IconComponent } from '../icon/icon.component';
import { TableColumn } from '../table/table.types';
import {
  AUDIT_DATE_FIELDS,
  AuditDateField,
  DateRange,
  EMPTY_DATE_RANGE,
  defaultShownColumns,
  isDateRangeActive
} from '../../utils/list-view.util';

/**
 * The date range filter (Created / Updated, From, To) and the "Columns" picker of a list screen. Sits inside
 * `app-master-filter-bar` (its projected slot); `app-master-crud-page` and `app-list-page` add it themselves.
 *
 *   <app-list-view-tools [columns]="columns" [(shown)]="shownColumns" [(dateRange)]="dateRange" storageKey="sector-master" />
 *
 * `shown`: keys of the `hideable` columns to show. With a `storageKey` the choice is kept for the next visit.
 */
@Component({
  selector: 'app-list-view-tools',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent, DropdownComponent, InputDirective, IconComponent],
  host: { class: 'contents' },
  template: `
    @if (showDateFilter()) {
      <div class="flex flex-col gap-1 shrink-0 w-full sm:w-[140px]">
        <label class="text-[11px] font-semibold text-slate-500 tracking-wide select-none" [attr.for]="id('field')">Date</label>
        <app-dropdown
          class="w-full"
          [size]="size()"
          [inputId]="id('field')"
          ariaLabel="Date to filter on"
          [options]="dateFieldOptions"
          [value]="dateRange().field"
          (valueChange)="setField($event)"
        />
      </div>
      <div class="flex flex-col gap-1 shrink-0 w-full sm:w-[148px]">
        <label class="text-[11px] font-semibold text-slate-500 tracking-wide select-none" [attr.for]="id('from')">From</label>
        <input appInput [size]="size()" type="date" class="w-full text-[12.5px]" [id]="id('from')"
          [max]="dateRange().to || null" [ngModel]="dateRange().from" (ngModelChange)="setDay('from', $event)" />
      </div>
      <div class="flex flex-col gap-1 shrink-0 w-full sm:w-[148px]">
        <label class="text-[11px] font-semibold text-slate-500 tracking-wide select-none" [attr.for]="id('to')">To</label>
        <input appInput [size]="size()" type="date" class="w-full text-[12.5px]" [id]="id('to')"
          [min]="dateRange().from || null" [ngModel]="dateRange().to" (ngModelChange)="setDay('to', $event)" />
      </div>
      @if (dateActive()) {
        <button appButton variant="ghost" [size]="size()" type="button" class="shrink-0 self-end" title="Clear the date filter" (click)="clearDates()">
          <app-icon name="close" size="xs" />
          <span>Clear dates</span>
        </button>
      }
    }
    @if (showColumnPicker() && pickerOptions().length > 0) {
      <div class="flex flex-col gap-1 shrink-0 w-full sm:w-[170px]">
        <label class="text-[11px] font-semibold text-slate-500 tracking-wide select-none" [attr.for]="id('cols')">Columns</label>
        <app-dropdown
          class="w-full"
          multiple
          [size]="size()"
          [inputId]="id('cols')"
          ariaLabel="Optional columns to show"
          [options]="pickerOptions()"
          [values]="shown()"
          (valuesChange)="setShown($event)"
          placeholder="More columns"
          [maxLabels]="0"
          [summary]="shownSummary()"
        />
      </div>
    }
  `
})
export class ListViewToolsComponent {
  private readonly storage = inject(StorageService);
  private static seq = 0;
  private readonly uid = `lvt-${++ListViewToolsComponent.seq}`;

  /** Every column of the table; the `hideable` ones are offered in the picker. */
  readonly columns = input<readonly TableColumn<any>[]>([]);
  /** Keys of the shown `hideable` columns. */
  readonly shown = model<string[]>([]);
  readonly dateRange = model<DateRange>(EMPTY_DATE_RANGE);
  readonly showDateFilter = input(true);
  readonly showColumnPicker = input(true);
  /** Remembers the shown columns per screen (StorageService) when set. */
  readonly storageKey = input('');
  readonly size = input<'sm' | 'md'>('md');

  protected readonly dateFieldOptions: DropdownOption[] = AUDIT_DATE_FIELDS.map(f => ({ value: f.value, label: f.label }));
  protected readonly dateActive = computed(() => isDateRangeActive(this.dateRange()));
  private readonly hideableKeys = computed(() => this.columns().filter(c => c.hideable).map(c => c.key));
  protected readonly pickerOptions = computed<DropdownOption[]>(() =>
    this.columns().filter(c => c.hideable).map(c => ({ value: c.key, label: c.label }))
  );
  protected readonly shownSummary = computed(() => {
    const n = this.shown().filter(k => this.hideableKeys().includes(k)).length;
    return n === 0 ? '' : `${n} shown`;
  });

  private loadedKey: string | null = null;

  constructor() {
    // A new screen (or new columns): the stored choice for it, else the columns' defaults.
    effect(() => {
      const key = this.storageKey();
      const hideable = this.hideableKeys();
      if (hideable.length === 0) return;
      const marker = `${key}|${hideable.join(',')}`;
      if (this.loadedKey === marker) return;
      this.loadedKey = marker;
      const stored = key ? this.storage.getItem<string[]>(this.storeName(key)) : null;
      const shown = Array.isArray(stored)
        ? stored.filter(k => hideable.includes(k))
        : defaultShownColumns(untracked(() => this.columns()));
      untracked(() => this.shown.set(shown));
    });
  }

  protected id(part: string): string {
    return `${this.uid}-${part}`;
  }

  protected setShown(keys: string[]): void {
    this.shown.set(keys);
    const key = this.storageKey();
    if (key) this.storage.setItem(this.storeName(key), keys);
  }

  protected setField(value: string): void {
    const field: AuditDateField = value === 'updatedAt' ? 'updatedAt' : 'createdAt';
    this.dateRange.update(r => ({ ...r, field }));
  }

  protected setDay(end: 'from' | 'to', value: string | null): void {
    this.dateRange.update(r => ({ ...r, [end]: value ?? '' }));
  }

  protected clearDates(): void {
    this.dateRange.update(r => ({ ...r, from: '', to: '' }));
  }

  private storeName(key: string): string {
    return `list-columns:${key}`;
  }
}
