import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  computed,
  inject,
  TemplateRef,
  ChangeDetectionStrategy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { TableColumn, TableAction, BadgeVariant } from './table.types';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';
import { IconComponent } from '../icon/icon.component';
import { LoaderComponent } from '../loader/loader.component';
import { LanguageService } from '../../../core/services/language.service';

@Component({
  selector: 'app-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterModule, StatusBadgeComponent, IconComponent, LoaderComponent],
  template: `
    <div class="bg-white border border-[#E4E7F1] rounded-[14px] overflow-hidden font-sans" style="box-shadow: 0 6px 20px rgba(11, 42, 107, 0.06);">
      
      <!-- Optional Search & Toolbar -->
      @if (searchable) {
        <div class="p-3 bg-white border-b border-[#E4E7F1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="relative w-full sm:max-w-xs">
            <span class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted">
              <app-icon name="search" [stroke]="2" />
            </span>
            <input
              type="text"
              [(ngModel)]="searchQuery"
              [placeholder]="searchPlaceholder"
              class="form-control pl-9 text-[13px] bg-white w-full"
            />
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <ng-content select="[table-actions]"></ng-content>
          </div>
        </div>
      }

      <!-- Main Responsive Table Container -->
      <div class="overflow-x-auto bg-white">
        <table class="table table-auto w-full text-left border-collapse text-[13px] bg-white">
          <!-- Themed Table Header -->
          <thead>
            <tr class="bg-[#0B2A6B] text-white text-[13.5px] font-semibold select-none border-b border-[#0B2A6B]">
              @for (col of columns; track col.key; let last = $last) {
                <th
                  class="h-12 px-3.5 select-none whitespace-nowrap"
                  [ngClass]="[
                    col.width || '',
                    (col.headerAlign || col.align) === 'center' ? 'text-center' : (col.headerAlign || col.align) === 'right' ? 'text-right' : 'text-left',
                    !last ? 'border-r border-white/10' : '',
                    col.headerClass || ''
                  ]"
                >
                  <div
                    class="flex items-center gap-1.5 w-full"
                    [class.justify-center]="(col.headerAlign || col.align) === 'center'"
                    [class.text-center]="(col.headerAlign || col.align) === 'center'"
                    [class.justify-end]="(col.headerAlign || col.align) === 'right'"
                    [class.text-right]="(col.headerAlign || col.align) === 'right'"
                    [class.cursor-pointer]="col.sortable"
                    (click)="col.sortable && toggleSort(col.key)"
                  >
                    <span [class.text-center]="(col.headerAlign || col.align) === 'center'" class="inline-block">{{ col.label }}</span>
                    @if (col.sortable && sortKey() === col.key) {
                      <span class="text-[11px] text-[#FF8DBA] shrink-0">
                        {{ sortAsc() ? '▲' : '▼' }}
                      </span>
                    }
                  </div>
                </th>
              }
            </tr>
          </thead>

          <!-- Table Body (Pure White background, blush hover) -->
          <tbody class="divide-y divide-[#E4E7F1] bg-white font-normal text-[#1A2240]">
            @if (loading) {
              <tr class="bg-white">
                <td [attr.colspan]="columns.length" class="py-12 text-center text-secondary bg-white">
                  <app-loader mode="inline" size="sm" messageKey="loadingRecords" />
                </td>
              </tr>
            } @else {
              @for (item of paginatedData(); track getTrackBy(item, $index); let idx = $index) {
                <tr
                  class="h-12 bg-white transition-colors duration-100 hover:bg-[#FDF2F7]"
                  [ngClass]="rowClass ? rowClass(item, idx) : ''"
                  (click)="rowClick.emit(item)"
                >
                  @for (col of columns; track col.key; let last = $last) {
                    <td
                      class="px-3.5 text-[13px]"
                      [ngClass]="[
                        col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left',
                        !last ? 'border-r border-[#E4E7F1]' : '',
                        getCellClass(col, item)
                      ]"
                    >
                      <!-- 1. Custom Template override (via customTemplates input or col.template) -->
                      @if (col.template || customTemplates[col.key]) {
                        <ng-container
                          *ngTemplateOutlet="col.template || customTemplates[col.key]; context: { $implicit: item, column: col, index: (currentPage() - 1) * pageSize + idx }"
                        ></ng-container>
                      } @else if (col.type === 'status' || col.type === 'badge') {
                        <!-- 2. Status Badge -->
                        <app-status-badge [variant]="getBadgeVariant(getRawValue(item, col.key), col)">
                          {{ getFormattedValue(item, col, idx) }}
                        </app-status-badge>
                      } @else if (col.key === '$index' || (col.type === 'number' && (col.key === '$index' || col.key === 'sNo' || col.key === 'sno'))) {
                        <!-- 3. Auto Sequential S. No. -->
                        <span class="font-normal text-slate-700 whitespace-nowrap">{{ (currentPage() - 1) * pageSize + idx + 1 }}</span>
                      } @else if (col.type === 'link') {
                        <!-- 4. Direct Reusable Link -->
                        @if (col.link) {
                          <a
                            [routerLink]="getColLink(col, item)"
                            class="text-brand hover:text-navy hover:underline font-normal cursor-pointer transition-colors"
                          >
                            {{ getFormattedValue(item, col, idx) }}
                          </a>
                        } @else {
                          <button
                            type="button"
                            (click)="onLinkClick(col, item, $event)"
                            class="text-brand hover:text-navy hover:underline font-normal cursor-pointer transition-colors text-left"
                          >
                            {{ getFormattedValue(item, col, idx) }}
                          </button>
                        }
                      } @else if (col.type === 'action' && col.actions && col.actions.length > 0) {
                        <!-- 5. Direct Action Buttons -->
                        <div
                          class="flex items-center gap-1.5 flex-wrap"
                          [class.justify-center]="(col.headerAlign || col.align) === 'center'"
                          [class.justify-end]="(col.headerAlign || col.align) === 'right'"
                        >
                          @for (act of col.actions; track act.id) {
                            @if (!act.visible || act.visible(item)) {
                              <button
                                type="button"
                                (click)="handleAction(act, item, $event)"
                                [title]="act.title || act.label"
                                [ngClass]="getActionBtnClass(act)"
                              >
                                @switch (act.icon) {
                                  @case ('view') {
                                    <app-icon name="eye" size="sm" [stroke]="2" />
                                  }
                                  @case ('pdf') {
                                    <app-icon name="download" size="sm" [stroke]="2" />
                                    <span>{{ act.label }}</span>
                                  }
                                  @case ('edit') {
                                    <app-icon name="edit" size="sm" [stroke]="2" />
                                    <span>{{ act.label }}</span>
                                  }
                                  @case ('delete') {
                                    <app-icon name="trash" size="sm" [stroke]="2" />
                                    <span>{{ act.label }}</span>
                                  }
                                  @default {
                                    <span>{{ act.label }}</span>
                                  }
                                }
                              </button>
                            }
                          }
                        </div>
                      } @else {
                        <!-- 6. Default Text Output -->
                        <span>{{ getFormattedValue(item, col, idx) }}</span>
                      }
                    </td>
                  }
                </tr>
              } @empty {
                <tr class="bg-white">
                  <td [attr.colspan]="columns.length" class="py-12 text-center text-text-secondary bg-white">
                    <div class="max-w-sm mx-auto text-center space-y-2">
                      <div class="flex justify-center text-text-muted/60">
                        <app-icon name="document" size="auto" [stroke]="1.5" class="w-9 h-9" />
                      </div>
                      <p class="text-[14px] font-medium text-text-primary">{{ emptyMessage }}</p>
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>

      <!-- Table Pagination Bar (shown only when entries exceed pageSize, i.e. > 10) -->
      @if (pagination && filteredData().length > pageSize) {
        <div class="px-4 py-2.5 bg-white border-t border-[#E4E7F1] flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] text-[#525B76] select-none font-sans">
          <span>
            Showing <strong class="text-[#1A2240] font-semibold">{{ (currentPage() - 1) * pageSize + 1 }}</strong> to <strong class="text-[#1A2240] font-semibold">{{ Math.min(currentPage() * pageSize, filteredData().length) }}</strong> of <strong class="text-[#1A2240] font-semibold">{{ filteredData().length }}</strong> {{ itemUnit }}
          </span>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              (click)="setPage(currentPage() - 1)"
              [disabled]="currentPage() === 1"
              class="h-7.5 px-2.5 rounded-sm border border-[#E4E7F1] bg-white text-[12px] text-[#1A2240] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none hover:bg-[#FDF2F7] cursor-pointer"
            >
              Previous
            </button>

            @for (p of visiblePages(); track $index) {
              @if (p === '...') {
                <span class="min-w-7.5 h-7.5 px-1.5 flex items-center justify-center text-[12px] text-slate-400 select-none">...</span>
              } @else {
                <button
                  type="button"
                  (click)="setPage(+p)"
                  class="min-w-7.5 h-7.5 px-1.5 rounded-sm flex items-center justify-center text-[12px] font-medium transition-colors cursor-pointer border"
                  [class.bg-[#D6246E]]="currentPage() === p"
                  [class.text-white]="currentPage() === p"
                  [class.border-[#D6246E]]="currentPage() === p"
                  [class.bg-white]="currentPage() !== p"
                  [class.text-[#1A2240]]="currentPage() !== p"
                  [class.border-[#E4E7F1]]="currentPage() !== p"
                  [class.hover:bg-[#FDF2F7]]="currentPage() !== p"
                >
                  {{ p }}
                </button>
              }
            }

            <button
              type="button"
              (click)="setPage(currentPage() + 1)"
              [disabled]="currentPage() === totalPages()"
              class="h-7.5 px-2.5 rounded-sm border border-[#E4E7F1] bg-white text-[12px] text-[#1A2240] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none hover:bg-[#FDF2F7] cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      }

    </div>
  `
})
export class TableComponent {
  readonly Math = Math;

  @Input({ required: true }) columns: TableColumn[] = [];

  // Use a setter to update an internal signal so computed properties re-evaluate when data changes
  private _dataSignal = signal<any[]>([]);
  @Input() set data(value: any[]) {
    this._dataSignal.set(value || []);
    if (this.currentPage() > 1 && (value || []).length <= (this.currentPage() - 1) * this.pageSize) {
      this.currentPage.set(1);
    }
  }
  get data(): any[] {
    return this._dataSignal();
  }

  @Input() loading = false;
  @Input() searchable = false;
  @Input() searchPlaceholder = 'Search records...';
  @Input() searchFields: string[] = [];
  @Input() pagination = false;
  @Input() pageSize = 10;
  @Input() itemUnit = 'entries';
  @Input() emptyMessage = 'No records found';
  @Input() customTemplates: Record<string, TemplateRef<any>> = {};
  @Input() rowClass?: (row: any, index: number) => string;

  @Output() rowClick = new EventEmitter<any>();
  @Output() actionClick = new EventEmitter<{ action: string; row: any }>();
  @Output() linkClick = new EventEmitter<{ column: TableColumn; row: any; event: MouseEvent }>();

  searchQuery = '';
  sortKey = signal<string | null>(null);
  sortAsc = signal<boolean>(true);
  currentPage = signal<number>(1);

  filteredData = computed(() => {
    let result = [...this._dataSignal()];

    // 1. Text Search Filter
    const query = this.searchQuery.trim().toLowerCase();
    if (query) {
      result = result.filter(item => {
        if (this.searchFields.length > 0) {
          return this.searchFields.some(field =>
            String(item[field] ?? '').toLowerCase().includes(query)
          );
        }
        return this.columns.some(col => {
          const val = this.getRawValue(item, col.key);
          return String(val ?? '').toLowerCase().includes(query);
        });
      });
    }

    // 2. Sorting
    const key = this.sortKey();
    if (key) {
      const asc = this.sortAsc();
      result.sort((a, b) => {
        const valA = this.getRawValue(a, key);
        const valB = this.getRawValue(b, key);

        if (valA == null) return 1;
        if (valB == null) return -1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return asc ? valA - valB : valB - valA;
        }

        const strA = String(valA).toLowerCase();
        const strB = String(valB).toLowerCase();
        return asc ? strA.localeCompare(strB) : strB.localeCompare(strA);
      });
    }

    return result;
  });

  totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.filteredData().length / this.pageSize));
  });

  totalPagesArray = computed(() => {
    return Array.from({ length: this.totalPages() }, (_, i) => i + 1);
  });

  visiblePages = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: (number | string)[] = [];
    if (current <= 4) {
      for (let i = 1; i <= 5; i++) pages.push(i);
      pages.push('...');
      pages.push(total);
    } else if (current >= total - 3) {
      pages.push(1);
      pages.push('...');
      for (let i = total - 4; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);
      pages.push('...');
      pages.push(current - 1);
      pages.push(current);
      pages.push(current + 1);
      pages.push('...');
      pages.push(total);
    }
    return pages;
  });

  paginatedData = computed(() => {
    if (!this.pagination) return this.filteredData();
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredData().slice(start, start + this.pageSize);
  });

  toggleSort(key: string): void {
    if (this.sortKey() === key) {
      if (this.sortAsc()) {
        this.sortAsc.set(false);
      } else {
        this.sortKey.set(null);
        this.sortAsc.set(true);
      }
    } else {
      this.sortKey.set(key);
      this.sortAsc.set(true);
    }
  }

  setPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  getRawValue(item: any, key: string): any {
    if (!item || !key) return '';
    if (key.includes('.')) {
      return key.split('.').reduce((acc, part) => acc?.[part], item);
    }
    return item[key];
  }

  getFormattedValue(item: any, col: TableColumn, index: number): string {
    const raw = this.getRawValue(item, col.key);
    if (col.format) {
      return col.format(raw, item, index);
    }
    if (raw == null || raw === '') {
      return '-';
    }
    return String(raw);
  }

  getBadgeVariant(value: any, col: TableColumn): BadgeVariant {
    if (col.badgeVariantMap && value != null) {
      const mapped = col.badgeVariantMap[String(value)];
      if (mapped) return mapped;
    }

    const val = String(value || '').toLowerCase();
    if (val.includes('submit')) {
      return 'submitted';
    }
    if (val.includes('return')) {
      return 'returned';
    }
    if (val.includes('open') || val.includes('active') || val.includes('approve') || val.includes('accept') || val.includes('resolve')) {
      return 'success';
    }
    if (val.includes('review') || val.includes('evaluat')) {
      return 'info';
    }
    if (val.includes('pending') || val.includes('progress') || val.includes('process') || val.includes('enquir')) {
      return 'warning';
    }
    if (val.includes('reject') || val.includes('cancel') || val.includes('inactive')) {
      return 'danger';
    }
    if (val.includes('close') || val.includes('archive')) {
      return 'neutral';
    }
    return 'info';
  }

  getCellClass(col: TableColumn, item: any): string {
    if (typeof col.cellClass === 'function') {
      return col.cellClass(this.getRawValue(item, col.key), item);
    }
    return col.cellClass || '';
  }

  getTrackBy(item: any, index: number): any {
    return item?.id ?? item?.referenceNo ?? item?.eoiRefNo ?? index;
  }

  onLinkClick(col: TableColumn, item: any, event: MouseEvent): void {
    event.stopPropagation();
    this.linkClick.emit({ column: col, row: item, event });
  }

  getColLink(col: TableColumn, item: any): string | any[] {
    if (typeof col.link === 'function') {
      return col.link(item);
    }
    return [];
  }

  handleAction(act: TableAction, item: any, event: MouseEvent): void {
    event.stopPropagation();
    if (act.action) {
      act.action(item);
    }
    this.actionClick.emit({ action: act.id, row: item });
  }

  getActionBtnClass(act: TableAction): string {
    if (act.icon === 'view' || act.variant === 'ghost') {
      return 'w-7 h-7 text-[#0B2A6B] bg-[#EEF1FA] hover:bg-[#FDEEF4] hover:text-[#D6246E] rounded-full transition-colors cursor-pointer inline-flex items-center justify-center';
    }
    const base = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors shadow-2xs ';
    switch (act.variant) {
      case 'primary':
      case 'pdf-view':
        return base + 'bg-[#D6246E] hover:bg-[#B01A59] text-white';
      case 'secondary':
        return base + 'bg-[#0B2A6B] hover:bg-[#081F52] text-white';
      case 'outline':
        return base + 'border border-[#F3B8CF] text-[#0B2A6B] bg-white hover:bg-[#FDEEF4]';
      case 'danger':
        return base + 'bg-[#FCE8E8] text-[#C62828] hover:bg-[#F9C5C5] border border-[#F9C5C5]';
      default:
        return base + 'bg-[#0B2A6B] hover:bg-[#081F52] text-white';
    }
  }
}
