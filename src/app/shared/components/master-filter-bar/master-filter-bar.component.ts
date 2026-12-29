import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { InputDirective } from '../form-controls/input/input.directive';
import { DropdownComponent, DropdownOption } from '../dropdown/dropdown.component';
import { FilterTab, FilterTabsComponent } from '../filter-tabs/filter-tabs.component';
import { MasterFilterConfig } from '../master-crud/master-crud.types';
import { FilterSnapshot, FilterState } from '../../services/filter-engine.service';

export interface StatusFilterOption {
  value: string;
  label: string;
  count?: number;
}

@Component({
  selector: 'app-master-filter-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, ButtonComponent, IconComponent, InputDirective, DropdownComponent, FilterTabsComponent],
  template: `
    <div
      class="mb-4 bg-white px-4 py-3.5 rounded-[10px] border border-[#EADCE2] shadow-2xs text-xs font-sans relative z-20 space-y-3"
    >
      @if (tabs().length > 0) {
        <app-filter-tabs
          [options]="tabs()"
          [value]="resolvedTab()"
          (valueChange)="onTabChange($event)"
          [stretch]="tabStretch()"
          [ariaLabel]="tabAriaLabel()"
        />
      }

      @if (showSearch() || showStatusFilter() || filters().length > 0) {
        <div class="flex flex-wrap items-end gap-3 w-full">
          <!-- Search by: which field the search box looks in (All fields by default) -->
          @if (showSearch() && searchFieldOptions().length > 0) {
            <div class="flex flex-col gap-1 w-full sm:flex-[1_1_170px] sm:max-w-[200px]">
              <label class="text-[11px] font-semibold text-[#625663] tracking-wide select-none">Search by</label>
              <app-dropdown
                class="w-full"
                [size]="inputSize()"
                ariaLabel="Field to search in"
                [options]="searchByOptions()"
                [value]="searchField()"
                (valueChange)="onSearchFieldChange($event)"
              />
            </div>
          }

          <!-- Search Input with Search Icon & Clear Button -->
          @if (showSearch()) {
            <div
              class="flex flex-col gap-1 w-full min-w-0"
              [ngClass]="hasOtherFilters() ? 'sm:flex-[2_1_280px]' : 'flex-1'"
            >
              <label class="text-[11px] font-semibold text-[#625663] tracking-wide select-none">Search</label>
              <div class="relative w-full">
                <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#89818A]">
                  <app-icon name="search" size="sm" />
                </span>
                <input
                  appInput
                  [size]="inputSize()"
                  type="text"
                  [placeholder]="searchFieldPlaceholder()"
                  [ngModel]="resolvedSearchQuery()"
                  (ngModelChange)="onSearchChange($event)"
                  class="w-full pl-9 pr-8 text-[13px] font-normal"
                />
                @if (resolvedSearchQuery()) {
                  <button
                    appButton
                    variant="ghost"
                    size="xs"
                    iconOnly
                    type="button"
                    (click)="onSearchChange('')"
                    class="absolute inset-y-0 right-0 pr-2 flex items-center shrink-0"
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <app-icon name="close" size="xs" />
                  </button>
                }
              </div>
            </div>
          }

          <!-- Status Filter Dropdown (Unified Design) -->
          @if (showStatusFilter()) {
            <div class="flex flex-col gap-1 w-full sm:flex-[1_1_160px] sm:max-w-[220px]">
              <label class="text-[11px] font-semibold text-[#625663] tracking-wide select-none">Status</label>
              <app-dropdown
                class="w-full"
                [size]="inputSize()"
                [options]="statusDropdownOptions()"
                [value]="resolvedStatus()"
                (valueChange)="onStatusChange($event)"
                placeholder="All Status"
              />
            </div>
          }

          <!-- Dynamic Master Filters (e.g. Sector, Scheme, Category, Role dropdowns & Date filters) -->
          @for (filter of filters(); track filter.key) {
            @if (filter.type === 'date') {
              <div class="flex flex-col gap-1 w-full sm:flex-[1_1_155px] sm:max-w-[200px]">
                <label class="text-[11px] font-semibold text-[#625663] tracking-wide select-none">{{ filter.label }}</label>
                <input
                  appInput
                  [size]="inputSize()"
                  type="date"
                  [attr.aria-label]="filter.label"
                  [title]="filter.placeholder || filter.label"
                  [ngModel]="resolvedFilterValues()[filter.key] || ''"
                  (ngModelChange)="setFilterValue(filter.key, $event)"
                  class="w-full text-[12.5px]"
                />
              </div>
            } @else if (filter.type === 'text') {
              <div
                class="flex flex-col gap-1 w-full"
                [ngClass]="filter.key === 'search' ? 'sm:flex-[2_1_260px]' : 'sm:flex-[1_1_190px] sm:max-w-[260px]'"
              >
                <label class="text-[11px] font-semibold text-[#625663] tracking-wide select-none">{{ filter.label }}</label>
                <div class="relative w-full">
                  <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#89818A]">
                    <app-icon name="search" size="sm" />
                  </span>
                  <input
                    appInput
                    [size]="inputSize()"
                    type="text"
                    [attr.aria-label]="filter.label"
                    [placeholder]="filter.placeholder || 'Search ' + filter.label.toLowerCase() + '...'"
                    [ngModel]="resolvedFilterValues()[filter.key] || ''"
                    (ngModelChange)="setFilterValue(filter.key, $event)"
                    class="w-full pl-9 text-[12.5px]"
                  />
                </div>
              </div>
            } @else {
              <div class="flex flex-col gap-1 w-full sm:flex-[1_1_175px] sm:max-w-[240px]">
                <label class="text-[11px] font-semibold text-[#625663] tracking-wide select-none">{{ filter.label }}</label>
                <app-dropdown
                  class="w-full"
                  [overlay]="true"
                  [size]="inputSize()"
                  [options]="resolveDropdownFilterOptions(filter)"
                  [value]="resolvedFilterValues()[filter.key] || ''"
                  (valueChange)="setFilterValue(filter.key, $event)"
                  [placeholder]="filter.placeholder || 'All ' + filter.label"
                  [searchable]="!!filter.searchable"
                  [searchPlaceholder]="'Search ' + filter.label.toLowerCase() + '...'"
                  [emptyText]="'No ' + filter.label.toLowerCase() + ' matches'"
                />
              </div>
            }
          }

          <!-- Extra projected filters slot (e.g. custom inputs) -->
          <ng-content></ng-content>

          <!-- One-click Reset Filters Button -->
          @if (isFilterActive()) {
            <button
              appButton
              variant="ghost"
              [size]="inputSize()"
              type="button"
              (click)="onReset()"
              title="Reset all filters"
              class="shrink-0 self-end"
            >
              <app-icon name="close" size="xs" />
              <span>Reset</span>
            </button>
          }
        </div>
      }
    </div>
  `
})
export class MasterFilterBarComponent {
  readonly state = input<FilterState<any> | null>(null);
  readonly inputSize = input<'sm' | 'md'>('md');
  readonly showSearch = input<boolean>(true);
  readonly searchQuery = model<string>('');
  readonly searchPlaceholder = input<string>('Search records...');
  /** Fields the search box can be limited to ("Search by"). Empty: no Search by dropdown. */
  readonly searchFieldOptions = input<readonly { value: string; label: string }[]>([]);
  /** The chosen field; '' = all fields. */
  readonly searchField = model<string>('');

  readonly status = model<string>('ALL');
  readonly showStatusFilter = input<boolean>(true);
  readonly statusOptions = input<StatusFilterOption[]>([]);

  readonly tabs = input<readonly FilterTab[]>([]);
  readonly tab = model<string>('all');
  readonly tabStretch = input<boolean>(false);
  readonly tabAriaLabel = input<string>('');

  readonly filters = input<MasterFilterConfig[]>([]);
  readonly filterValues = model<Record<string, string>>({});

  readonly totalCount = input<number>(0);
  readonly filteredCount = input<number>(0);
  readonly itemUnit = input<string>('entries');
  readonly showCount = input<boolean>(false);

  readonly resetFilters = output<void>();
  readonly filterChange = output<FilterSnapshot>();

  readonly resolvedSearchQuery = computed(() => this.state()?.searchQuery() ?? this.searchQuery());
  readonly resolvedStatus = computed(() => this.state()?.status() ?? this.status());
  readonly resolvedTab = computed(() => this.state()?.tab() ?? this.tab());
  readonly resolvedFilterValues = computed(() => this.state()?.filterValues() ?? this.filterValues());

  protected readonly searchByOptions = computed<DropdownOption[]>(() => [
    { value: '', label: 'All fields' },
    ...this.searchFieldOptions().map(o => ({ value: o.value, label: o.label }))
  ]);

  /** "Search Doc Name..." while a field is chosen, else the screen's own placeholder. */
  protected readonly searchFieldPlaceholder = computed(() => {
    const field = this.searchFieldOptions().find(o => o.value === this.searchField());
    return field ? `Search ${field.label}...` : this.searchPlaceholder();
  });

  readonly hasOtherFilters = computed<boolean>(() => {
    return this.showStatusFilter() || (this.filters() && this.filters().length > 0);
  });

  readonly resolvedStatusOptions = computed<StatusFilterOption[]>(() => {
    const opts = this.statusOptions();
    if (opts && opts.length > 0) {
      return opts;
    }
    return [
      { value: 'ALL', label: 'All Status' },
      { value: 'Active', label: 'Active' },
      { value: 'Inactive', label: 'Inactive' }
    ];
  });

  readonly statusDropdownOptions = computed<DropdownOption[]>(() => {
    return this.resolvedStatusOptions().map(opt => ({
      value: opt.value,
      label: opt.label === 'All' ? 'All Status' : opt.label
    }));
  });

  readonly isFilterActive = computed(() => {
    const st = this.state();
    if (st) return st.isActive();
    if (this.resolvedSearchQuery().trim()) return true;
    if (this.searchField()) return true;
    if (this.showStatusFilter() && this.resolvedStatus() !== 'ALL') return true;
    const fv = this.resolvedFilterValues();
    return Object.values(fv).some(v => !!v);
  });

  resolveFilterOptions(filter: MasterFilterConfig): string[] {
    if (!filter.options) return [];
    return typeof filter.options === 'function' ? filter.options() : filter.options;
  }

  resolveDropdownFilterOptions(filter: MasterFilterConfig): DropdownOption[] {
    const options: DropdownOption[] = [{ value: '', label: filter.placeholder || 'All ' + filter.label }];
    if (filter.choices?.length) {
      for (const choice of filter.choices) options.push({ value: choice.value, label: choice.label });
      return options;
    }
    for (const opt of this.resolveFilterOptions(filter)) {
      options.push({ value: opt, label: opt });
    }
    return options;
  }

  onSearchChange(val: string): void {
    this.searchQuery.set(val);
    this.state()?.setSearch(val);
    this.emitChange();
  }

  onSearchFieldChange(val: string): void {
    this.searchField.set(val ?? '');
    this.emitChange();
  }

  onStatusChange(val: string): void {
    this.status.set(val);
    this.state()?.setStatus(val);
    this.emitChange();
  }

  onTabChange(val: string): void {
    this.tab.set(val);
    this.state()?.setTab(val);
    this.emitChange();
  }

  setFilterValue(key: string, val: string): void {
    this.filterValues.update(prev => ({ ...prev, [key]: val }));
    this.state()?.setFilterValue(key, val);
    this.emitChange();
  }

  onReset(): void {
    this.searchQuery.set('');
    this.searchField.set('');
    this.status.set('ALL');
    this.tab.set('all');
    this.filterValues.set({});
    this.state()?.reset();
    this.resetFilters.emit();
    this.emitChange();
  }

  private emitChange(): void {
    const st = this.state();
    if (st) {
      this.filterChange.emit(st.snapshot());
      return;
    }
    this.filterChange.emit({
      searchQuery: this.searchQuery(),
      status: this.status(),
      tab: this.tab(),
      filterValues: this.filterValues(),
      page: 1,
      pageSize: 10
    });
  }
}
