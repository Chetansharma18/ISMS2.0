import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  computed,
  effect,
  inject,
  untracked,
  TemplateRef,
  ChangeDetectionStrategy,
  DestroyRef,
  ElementRef,
  afterNextRender
} from '@angular/core';
import { LoadingService } from '../../../core/http/loading.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { TableColumn, TableAction, BadgeVariant } from './table.types';
import { StatusBadgeComponent } from '../status-badge/status-badge.component';
import { IconComponent } from '../icon/icon.component';
export interface ActionLegendEntry {
  key: string;
  /** The icon name, or undefined for the Active / Inactive switch. */
  icon?: string;
  label: string;
}

/** What a row icon means when its button carries no name of its own. */
const DEFAULT_ACTION_LABELS: Record<string, string> = {
  eye: 'View',
  edit: 'Edit',
  trash: 'Delete',
  download: 'Download',
  'document-download': 'Download PDF',
  'users-committee': 'Committee',
  'arrow-right': 'Continue',
  refresh: 'Refresh',
  check: 'Approve',
  close: 'Reject',
  send: 'Send',
  print: 'Print',
  upload: 'Upload',
  history: 'History',
  clock: 'History'
};

/**
 * The legend of a table's icon-only buttons, in the order they first appear: one entry per icon, named by
 * `labels` (screen override), else the button's aria-label, else a short title, else the default for the icon.
 * Buttons with words need no legend and are skipped; an `app-switch` adds "Active / Inactive".
 * Icon buttons without a name get the label as their tooltip and screen-reader name.
 */
export function collectActionLegend(body: Element, labels: Record<string, string> = {}): ActionLegendEntry[] {
  const entries: ActionLegendEntry[] = [];
  const seen = new Set<string>();
  for (const icon of Array.from(body.querySelectorAll('app-icon[data-icon]'))) {
    const control = icon.closest<HTMLElement>('button, a');
    const name = icon.getAttribute('data-icon') ?? '';
    if (!control || !name || seen.has(name)) continue;
    // Icon only: no words on the button (a count badge such as "2" is fine).
    if ((control.textContent ?? '').replace(/\d+/g, '').trim() !== '') continue;
    const title = (control.getAttribute('title') ?? '').trim();
    const label =
      labels[name] ||
      (control.getAttribute('aria-label') ?? '').trim() ||
      (title.length <= 24 ? title : '') ||
      DEFAULT_ACTION_LABELS[name];
    if (!label) continue;
    if (!control.getAttribute('title') && !control.getAttribute('aria-label')) {
      control.setAttribute('title', label);
      control.setAttribute('aria-label', label);
    }
    seen.add(name);
    entries.push({ key: name, icon: name, label });
  }
  if (body.querySelector('app-switch')) entries.push({ key: '$switch', label: labels['$switch'] || 'Active / Inactive' });
  return entries;
}

export interface TablePins {
  /** Columns pinned on the left (0, 1 or 2). */
  left: number;
  /** The last (Action) column is pinned on the right. */
  right: boolean;
  /** Left offset of the second pinned column: the first column's width. */
  offset: number;
  /** Columns are scrolled under the left / right pinned area (shows its edge shadow). */
  shadowLeft: boolean;
  shadowRight: boolean;
}

export const NO_PINS: TablePins = { left: 0, right: false, offset: 0, shadowLeft: false, shadowRight: false };

/** A second column wider than this is not pinned (it would take too much of the scrolling area). */
const MAX_PINNED_SECOND_PX = 300;
/** Below this viewport width only the left columns are pinned. */
const MIN_RIGHT_PIN_VIEWPORT_PX = 640;

/** The last column holds the row buttons: an action column, or one keyed / labelled "action(s)". */
export function isActionColumn(col: TableColumn | undefined): boolean {
  if (!col) return false;
  return col.type === 'action' || /action/i.test(col.key) || /^actions?$/i.test((col.label ?? '').trim());
}

/**
 * Which columns to pin while a table is wider than its frame: S. No. and the second column (the record's reference)
 * on the left, the Action column on the right, so the record and its buttons stay in view. Nothing is pinned when the
 * table fits, has three columns or fewer, or `enabled` is false.
 */
export function tablePins(m: {
  enabled: boolean;
  columns: TableColumn[];
  widths: number[];
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  viewportWidth: number;
}): TablePins {
  const overflowing = m.scrollWidth > m.clientWidth + 1;
  if (!m.enabled || !overflowing || m.columns.length <= 3 || m.widths.length !== m.columns.length) return NO_PINS;
  const left = (m.widths[1] ?? Infinity) <= MAX_PINNED_SECOND_PX ? 2 : 1;
  const right = isActionColumn(m.columns[m.columns.length - 1]) && m.viewportWidth >= MIN_RIGHT_PIN_VIEWPORT_PX;
  return {
    left,
    right,
    // Floored so the second pinned cell overlaps the first by a fraction of a pixel instead of leaving a gap.
    offset: Math.floor(m.widths[0] ?? 0),
    shadowLeft: m.scrollLeft > 0,
    shadowRight: right && m.scrollLeft + m.clientWidth < m.scrollWidth - 1
  };
}

export interface ColumnFit {
  /** Every value is one short token (code, number, date, single word): keep it on one line. */
  nowrap: boolean;
  /**
   * Minimum width in px (0: none) for columns of longer text: wide enough to show a value of up to ~50 characters
   * (a scheme name with its NEW tag) on one line, capped at 360px so long descriptions wrap instead of stretching.
   */
  minWidth: number;
  /** The values are all shorter than the header: let the header wrap so the column does not stay wide for nothing. */
  headerWraps: boolean;
}

const MAX_TOKEN = 32;
/** Average width of a 13px Inter character, plus the cell's 28px side padding. */
const CHAR_PX = 7.5;
const CELL_PADDING_PX = 28;
const MAX_MIN_WIDTH_PX = 360;
const SHORT_TEXT = 24;

/** The text of each body cell by column key, from rendered rows (filler rows and the empty row are skipped). */
export function readCellTexts(body: Element, columns: TableColumn[]): Record<string, string[]> {
  const texts: Record<string, string[]> = Object.fromEntries(columns.map(c => [c.key, [] as string[]]));
  for (const row of Array.from(body.querySelectorAll(':scope > tr'))) {
    if (row.getAttribute('aria-hidden') === 'true') continue;
    const cells = Array.from(row.children).filter(c => c.tagName === 'TD');
    if (cells.length !== columns.length) continue;
    cells.forEach((cell, i) => texts[columns[i].key].push((cell.textContent ?? '').replace(/\s+/g, ' ').trim()));
  }
  return texts;
}

/**
 * Sizes the columns from what they hold on the current page. Without it the browser gives short values
 * ("5", "Yes") the full width of a long header and squeezes long text (names, descriptions) into a few words per line.
 * Columns the screen sized itself (`width`) keep their size.
 */
export function fitColumns(
  columns: TableColumn[],
  rows: unknown[],
  textOf: (row: any, col: TableColumn) => string
): Record<string, ColumnFit> {
  return fitColumnTexts(columns, Object.fromEntries(columns.map(col => [col.key, rows.map(r => textOf(r, col) ?? '')])));
}

/** fitColumns on the text each column's cells show (by column key). */
export function fitColumnTexts(columns: TableColumn[], textsByKey: Record<string, string[]>): Record<string, ColumnFit> {
  const fit: Record<string, ColumnFit> = {};
  for (const col of columns) {
    const texts = (textsByKey[col.key] ?? []).map(t => t.replace(/\s+/g, ' ').trim()).filter(t => t !== '' && t !== '-');
    const longest = texts.reduce((n, t) => Math.max(n, t.length), 0);
    // One line when every value is a short phrase ("v2 Current", "12/12/2026", "Yes") or one token (a code);
    // cells with no text (icon buttons, switches) too. Longer text wraps.
    const nowrap = texts.every(t => t.length <= SHORT_TEXT || (!/\s/.test(t) && t.length <= MAX_TOKEN));
    const minWidth = col.width || nowrap || longest <= SHORT_TEXT
      ? 0
      : Math.min(MAX_MIN_WIDTH_PX, Math.round(longest * CHAR_PX + CELL_PADDING_PX));
    const label = (col.label ?? '').trim();
    const headerWraps = /\s/.test(label) && label.length > 10 && longest < label.length && col.type !== 'action';
    fit[col.key] = { nowrap, minWidth, headerWraps };
  }
  return fit;
}

/** The row's View control (the eye button) outside the given cell, or null when the row has none. */
export function findRowViewControl(cell: HTMLElement): HTMLElement | null {
  const row = cell.closest('tr');
  if (!row) return null;
  for (const icon of Array.from(row.querySelectorAll('app-icon[data-icon="eye"]'))) {
    const control = icon.closest<HTMLElement>('button, a');
    if (control && !cell.contains(control) && !(control as HTMLButtonElement).disabled) return control;
  }
  return null;
}

@Component({
  selector: 'app-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterModule, StatusBadgeComponent, IconComponent],
  template: `
    <div class="bg-white border border-[#EADCE2] rounded-[12px] overflow-hidden font-sans" style="box-shadow: 0 2px 6px rgba(124, 14, 68, 0.05);">
      
      <!-- Optional Search & Toolbar -->
      @if (searchable) {
        <div class="p-3 bg-white border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
      <div class="overflow-x-auto bg-white" data-table-scroller>
        <table class="table table-auto w-full text-left border-collapse text-[13px] bg-white">
          <!-- Themed Table Header -->
          <thead>
            <tr class="bg-[#F6E7EC] text-[#7C0E44] text-[13.5px] font-semibold select-none border-b border-[#EADCE2]">
              @for (col of columns; track col.key; let ci = $index; let last = $last) {
                <th
                  class="h-12 px-3.5 select-none"
                  [style.min-width.px]="columnFit()[col.key]?.minWidth || null"
                  [class]="pinClass(ci, last)"
                  [style.left.px]="pinLeft(ci)"
                  [style.right.px]="pinRight(last)"
                  [ngClass]="[
                    col.width || '',
                    columnFit()[col.key]?.headerWraps ? 'whitespace-normal leading-tight' : 'whitespace-nowrap',
                    (col.headerAlign || col.align) === 'center' ? 'text-center' : (col.headerAlign || col.align) === 'right' ? 'text-right' : 'text-left',
                    !last ? 'border-r border-[#EADCE2]' : '',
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
                    <span [class.text-center]="(col.headerAlign || col.align) === 'center'" class="inline-block">
                      {{ col.label }}
                      @if (col.subLabel) {
                        <span class="block text-[10.5px] font-normal opacity-80">{{ col.subLabel }}</span>
                      }
                    </span>
                    @if (col.sortable && sortKey() === col.key) {
                      <span class="text-[11px] text-[#7C0E44] shrink-0">
                        {{ sortAsc() ? '▲' : '▼' }}
                      </span>
                    }
                  </div>
                </th>
              }
            </tr>
          </thead>

          <!-- Table Body (Pure White background, blush hover) -->
          <tbody class="divide-y divide-[#EADCE2] bg-white font-normal text-[#25212A]">
            @if (showFiller()) {
              <!-- Filler rows in the shape of this table's own columns (width, alignment) while the records load -->
              @for (r of skeletonRows(); track r) {
                <tr class="h-12 bg-white animate-pulse" aria-hidden="true">
                  @for (col of columns; track col.key; let c = $index; let last = $last) {
                    <td
                      class="px-3.5"
                      [class.border-r]="!last"
                      [class.border-[#EADCE2]]="!last"
                      [class]="pinClass(c, last)"
                      [style.left.px]="pinLeft(c)"
                      [style.right.px]="pinRight(last)"
                    >
                      <div
                        class="h-3 rounded bg-slate-100"
                        [class.mx-auto]="col.align === 'center'"
                        [class.ml-auto]="col.align === 'right'"
                        [style.width]="skeletonWidth(col, r, c)"
                      ></div>
                    </td>
                  }
                </tr>
              }
              <tr class="sr-only"><td [attr.colspan]="columns.length" role="status" aria-live="polite">Loading records</td></tr>
            } @else {
              @for (item of paginatedData(); track getTrackBy(item, $index); let idx = $index) {
                <tr
                  class="h-12 bg-white transition-colors duration-100 hover:bg-[#FCF8FA]"
                  [ngClass]="rowClass ? rowClass(item, idx) : ''"
                  (click)="rowClick.emit(item)"
                >
                  @for (col of columns; track col.key; let last = $last; let ci = $index) {
                    <td
                      class="px-3.5 text-[13px]"
                      [class]="pinClass(ci, last)"
                      [style.left.px]="pinLeft(ci)"
                      [style.right.px]="pinRight(last)"
                      [class.app-table-view-cell]="ci === 1 && columns.length > 2"
                      (click)="ci === 1 && columns.length > 2 ? openRowView($event) : null"
                      [ngClass]="[
                        col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left',
                        !last ? 'border-r border-[#EADCE2]' : '',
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
                        <span class="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-[#FCE7F3] text-[#520A2E] font-semibold text-xs whitespace-nowrap tabular-nums">{{ (currentPage() - 1) * pageSize + idx + 1 }}</span>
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
                      } @else if (isUrlCell(item, col)) {
                        <!-- 6. Auto-detected URL link -->
                        <a
                          [href]="getUrlCellHref(item, col)"
                          target="_blank"
                          rel="noopener noreferrer"
                          (click)="$event.stopPropagation()"
                          class="text-brand hover:underline cursor-pointer break-all"
                        >
                          {{ getFormattedValue(item, col, idx) }}
                        </a>
                      } @else {
                        <!-- 7. Default Text Output -->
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

      <!-- Legend of the icon-only row buttons, built from the buttons the rows actually show -->
      @if (actionLegend && legend().length > 0 && !showFiller()) {
        <div class="px-4 py-2 bg-white border-t border-[#EADCE2] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-slate-500 select-none" aria-label="What the action buttons do">
          <span class="font-semibold text-slate-600">Actions:</span>
          @for (entry of legend(); track entry.key) {
            <span class="inline-flex items-center gap-1.5">
              @if (entry.icon) {
                <app-icon [name]="$any(entry.icon)" size="sm" class="text-[#7C0E44]" />
              } @else {
                <!-- drawn like app-switch's default (on) look -->
                <span class="relative inline-block w-6 h-3.5 rounded-full bg-emerald-600" aria-hidden="true">
                  <span class="absolute right-0.5 top-0.5 w-2.5 h-2.5 rounded-full bg-white"></span>
                </span>
              }
              <span>{{ entry.label }}</span>
            </span>
          }
        </div>
      }

      <!-- Table Pagination Bar (shown only when entries exceed pageSize, i.e. > 10) -->
      @if (pagination && totalCount() > pageSize) {
        <div class="px-4 py-2.5 bg-white border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] text-[#475569] select-none font-sans">
          <span>
            Showing <strong class="text-[#7C0E44] font-semibold">{{ (currentPage() - 1) * pageSize + 1 }}</strong> to <strong class="text-[#7C0E44] font-semibold">{{ Math.min(currentPage() * pageSize, totalCount()) }}</strong> of <strong class="text-[#0F172A] font-semibold">{{ totalCount() }}</strong> {{ itemUnit }}
          </span>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              (click)="setPage(currentPage() - 1)"
              [disabled]="currentPage() === 1"
              class="h-7.5 px-2.5 rounded-md border border-[#E2E8F0] bg-white text-[12px] text-[#0F172A] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none hover:bg-[#FCF0F2] cursor-pointer"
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
                  class="min-w-7.5 h-7.5 px-1.5 rounded-md flex items-center justify-center text-[12px] font-semibold transition-colors cursor-pointer border"
                  [class.bg-[#7C0E44]]="currentPage() === p"
                  [class.text-white]="currentPage() === p"
                  [class.border-[#7C0E44]]="currentPage() === p"
                  [class.bg-white]="currentPage() !== p"
                  [class.text-[#0F172A]]="currentPage() !== p"
                  [class.border-[#E2E8F0]]="currentPage() !== p"
                  [class.hover:bg-[#FCF0F2]]="currentPage() !== p"
                >
                  {{ p }}
                </button>
              }
            }

            <button
              type="button"
              (click)="setPage(currentPage() + 1)"
              [disabled]="currentPage() === totalPages()"
              class="h-7.5 px-2.5 rounded-md border border-[#E2E8F0] bg-white text-[12px] text-[#0F172A] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none hover:bg-[#FCF0F2] cursor-pointer"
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

  private readonly _columns = signal<TableColumn[]>([]);
  @Input({ required: true }) set columns(value: TableColumn[]) {
    this._columns.set(value || []);
  }
  get columns(): TableColumn[] {
    return this._columns();
  }

  /** Per column: one-line codes, a minimum width for long text, wrapping headers over short values (see fitColumns). */
  protected readonly columnFit = computed(() => {
    const measured = this.measuredText();
    // The rendered cell text when read (covers custom templates: "v2 Current"), else the data before the first render.
    return measured
      ? fitColumnTexts(this._columns(), measured)
      : fitColumns(this._columns(), this.paginatedData(), (row, col) => this.cellText(row, col));
  });
  /** Text of each rendered cell by column key, read from the DOM after each render of the rows. */
  private readonly measuredText = signal<Record<string, string[]> | null>(null);

  /** The text a cell shows, for measuring: the formatted value, or the raw value under a custom template. */
  private cellText(item: any, col: TableColumn): string {
    if (col.type === 'action' || col.type === 'status' || col.type === 'badge') return '';
    const raw = this.getRawValue(item, col.key);
    if (col.format) return col.format(raw, item, 0);
    return raw == null || typeof raw === 'object' ? '' : String(raw);
  }

  // Use a setter to update an internal signal so computed properties re-evaluate when data changes
  private _dataSignal = signal<any[]>([]);
  @Input() set data(value: any[]) {
    this._dataSignal.set(value || []);
    if (this._totalItems() === null && this.currentPage() > 1 && (value || []).length <= (this.currentPage() - 1) * this.pageSize) {
      this.currentPage.set(1);
    }
  }
  get data(): any[] {
    return this._dataSignal();
  }

  @Input() loading = false;

  private readonly loadingService = inject(LoadingService);
  /**
   * True until the API reads that were running when the table appeared have all answered. A screen that passes no
   * `[loading]` then still shows filler rows instead of "No records" while its first data is on the way; later
   * reads (polling, other parts of the page) never blank a table that has settled.
   */
  private readonly settled = signal(false);
  private readonly settle = effect(() => {
    if (this.loadingService.pendingReads() === 0) untracked(() => this.settled.set(true));
  });

  /** Filler rows: while `loading`, or while the table is still empty and the first reads have not answered. */
  protected showFiller(): boolean {
    return this.loading || (!this.settled() && this._dataSignal().length === 0);
  }

  /** Filler rows while loading: as many as a page holds (at most 8), so the table keeps its height. */
  protected skeletonRows(): number[] {
    const n = Math.min(8, Math.max(3, this.pageSize || 8));
    return Array.from({ length: n }, (_, i) => i);
  }

  /** A filler bar per cell: short for numbers / S. No. / actions, text-like otherwise; stable across renders. */
  protected skeletonWidth(col: TableColumn<any>, row: number, index: number): string {
    const key = String(col.key).toLowerCase();
    if (key === '$index' || key === 'sno' || col.type === 'number') return '24px';
    if (col.type === 'status' || col.type === 'badge') return '64px';
    if (key.includes('action')) return '56px';
    return `${50 + ((row * 7 + index * 13) % 40)}%`;
  }
  @Input() searchable = false;
  @Input() searchPlaceholder = 'Search records...';
  @Input() searchFields: string[] = [];
  @Input() pagination = false;
  @Input() pageSize = 10;
  @Input() itemUnit = 'entries';
  @Input() emptyMessage = 'No records found';
  @Input() customTemplates: Record<string, TemplateRef<any>> = {};
  @Input() rowClass?: (row: any, index: number) => string;
  /** Gives each row a unique key for `@for` tracking. Set it when `id` is not unique (e.g. several rows with id 0). */
  @Input() trackBy?: (row: any, index: number) => unknown;

  /**
   * Server-side paging: the total number of records on the backend. When set, `data` is the current page only
   * (not sliced or searched here), the page bar counts `totalItems`, and changing page emits `pageChange` for the
   * screen to fetch that page. Null (default): client-side paging of `data`.
   */
  private readonly _totalItems = signal<number | null>(null);
  @Input() set totalItems(value: number | null | undefined) {
    this._totalItems.set(typeof value === 'number' ? value : null);
  }
  /** Server-side paging: the page `data` holds (1-based). */
  @Input() set page(value: number | null | undefined) {
    if (typeof value === 'number' && value >= 1) this.currentPage.set(value);
  }
  @Output() pageChange = new EventEmitter<number>();

  /** Show the "Actions:" legend under the table (on by default; it only appears when rows have icon-only buttons). */
  @Input() actionLegend = true;
  /** Rename a legend entry by icon name, when an icon means something specific here: `{ 'users-committee': 'Manage Committee' }`. */
  @Input() actionLabels: Record<string, string> = {};

  /** The legend entries, read from the rendered rows (see collectActionLegend). */
  protected readonly legend = signal<ActionLegendEntry[]>([]);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** Pin S. No. + the second column on the left and the Action column on the right while the table scrolls sideways. */
  @Input() pinColumns = true;

  /** What is pinned now (only while the table is wider than its frame), measured from the rendered table. */
  protected readonly pins = signal<TablePins>(NO_PINS);

  /** Classes of a pinned header / body cell: sticky, plus a shadow on the inner edge while columns scroll under it. */
  protected pinClass(index: number, last: boolean): string {
    const p = this.pins();
    if (index < p.left) {
      const edge = index === p.left - 1;
      return `app-pin${edge ? ' app-pin-edge-left' : ''}${edge && p.shadowLeft ? ' app-pin-shadow' : ''}`;
    }
    if (last && p.right) return `app-pin app-pin-edge-right${p.shadowRight ? ' app-pin-shadow' : ''}`;
    return '';
  }

  protected pinLeft(index: number): number | null {
    const p = this.pins();
    return index < p.left ? (index === 0 ? 0 : p.offset) : null;
  }

  protected pinRight(last: boolean): number | null {
    return last && this.pins().right ? 0 : null;
  }

  private measurePins(scroller: HTMLElement): void {
    const firstRow = scroller.querySelector('thead tr');
    const widths = firstRow ? Array.from(firstRow.children).map(th => (th as HTMLElement).getBoundingClientRect().width) : [];
    const next = tablePins({
      enabled: this.pinColumns,
      columns: this._columns(),
      widths,
      scrollLeft: scroller.scrollLeft,
      scrollWidth: scroller.scrollWidth,
      clientWidth: scroller.clientWidth,
      viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1024
    });
    const p = this.pins();
    if (next.left !== p.left || next.right !== p.right || next.offset !== p.offset || next.shadowLeft !== p.shadowLeft || next.shadowRight !== p.shadowRight) {
      this.pins.set(next);
    }
  }

  constructor() {
    let observer: MutationObserver | null = null;
    let resize: ResizeObserver | null = null;
    let scroller: HTMLElement | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => scroller && this.measurePins(scroller);
    const refresh = () => {
      timer = null;
      if (scroller) this.measurePins(scroller);
      const body = this.host.nativeElement.querySelector('tbody');
      if (!body) return;
      const texts = readCellTexts(body, this._columns());
      const hasRows = Object.values(texts).some(list => list.length > 0);
      const previous = this.measuredText();
      if (!hasRows) {
        if (previous !== null) this.measuredText.set(null);
      } else if (!previous || JSON.stringify(previous) !== JSON.stringify(texts)) {
        this.measuredText.set(texts);
      }
      const next = collectActionLegend(body, this.actionLabels);
      const current = this.legend();
      if (next.length !== current.length || next.some((e, i) => e.key !== current[i].key || e.label !== current[i].label)) {
        this.legend.set(next);
      }
    };
    const schedule = () => {
      if (timer === null) timer = setTimeout(refresh, 50);
    };
    afterNextRender(() => {
      scroller = this.host.nativeElement.querySelector('[data-table-scroller]');
      if (scroller) {
        scroller.addEventListener('scroll', onScroll, { passive: true });
        if (typeof ResizeObserver !== 'undefined') {
          resize = new ResizeObserver(schedule);
          resize.observe(scroller);
          const table = scroller.querySelector('table');
          if (table) resize.observe(table);
        }
      }
      const body = this.host.nativeElement.querySelector('tbody');
      if (!body || typeof MutationObserver === 'undefined') return;
      observer = new MutationObserver(schedule);
      observer.observe(body, {
        childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'data-icon']
      });
      schedule();
    });
    inject(DestroyRef).onDestroy(() => {
      observer?.disconnect();
      resize?.disconnect();
      scroller?.removeEventListener('scroll', onScroll);
      if (timer !== null) clearTimeout(timer);
    });
  }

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

  /** Records counted by the page bar: the backend total in server-side paging, else the filtered rows. */
  totalCount = computed(() => this._totalItems() ?? this.filteredData().length);

  totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.totalCount() / this.pageSize));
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
    // Server-side paging: the backend already sent just this page.
    if (!this.pagination || this._totalItems() !== null) return this.filteredData();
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
    if (page >= 1 && page <= this.totalPages() && page !== this.currentPage()) {
      this.currentPage.set(page);
      if (this._totalItems() !== null) this.pageChange.emit(page);
    }
  }

  getRawValue(item: any, key: string): any {
    if (!item || !key) return '';
    if (key.includes('.')) {
      return key.split('.').reduce((acc, part) => acc?.[part], item);
    }
    return item[key];
  }

  isUrlCell(item: any, col: TableColumn): boolean {
    const val = this.getUrlCellHref(item, col);
    return /^https?:\/\//i.test(val) || val.startsWith('/api/');
  }

  getUrlCellHref(item: any, col: TableColumn): string {
    const raw = this.getRawValue(item, col.key);
    return typeof raw === 'string' ? raw.trim() : '';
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
    if (this.trackBy) return this.trackBy(item, index);
    return item?.id ?? item?.referenceNo ?? item?.eoiRefNo ?? index;
  }

  /**
   * Second column click: does what the row's View (eye) button does, so every table opens a record from its
   * second column too. Rows without a View button, and clicks on a link or button already in the cell, are left alone.
   * The look (pointer, underline on hover) is in styles.css, shown only on rows that have a View button.
   */
  openRowView(event: MouseEvent): void {
    const cell = event.currentTarget as HTMLElement | null;
    const target = event.target as HTMLElement | null;
    if (!cell || target?.closest('a, button, input, select, textarea, label')) return;
    const control = findRowViewControl(cell);
    if (!control) return;
    event.stopPropagation();
    control.click();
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
      return 'p-1 text-[#7C0E44] hover:bg-[#FCF0F2] rounded transition-colors cursor-pointer inline-flex items-center justify-center';
    }
    const base = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors shadow-2xs ';
    switch (act.variant) {
      case 'primary':
      case 'pdf-view':
        return base + 'bg-[#7C0E44] hover:bg-[#520A2E] text-white';
      case 'secondary':
        return base + 'bg-[#7C0E44] hover:bg-[#520A2E] text-white';
      case 'outline':
        return base + 'border border-[#7C0E44] text-[#7C0E44] bg-white hover:bg-[#FCF0F2]';
      case 'danger':
        return base + 'bg-[#FCE8E8] text-[#C62828] hover:bg-[#F9C5C5] border border-[#F9C5C5]';
      default:
        return base + 'bg-[#7C0E44] hover:bg-[#520A2E] text-white';
    }
  }
}
