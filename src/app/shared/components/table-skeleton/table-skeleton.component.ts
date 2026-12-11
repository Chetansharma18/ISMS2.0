import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Loading placeholder in the shape of a table screen: an optional filter row, the table's header row and grey
 * pulsing rows. Shown while a list screen reads its data, instead of an empty table with a spinner:
 *
 *   <app-table-skeleton [rows]="8" [columns]="5" [filters]="2" />
 */
@Component({
  selector: 'app-table-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'status', 'aria-live': 'polite', 'aria-label': 'Loading records' },
  template: `
    <div class="animate-pulse space-y-4" aria-hidden="true">
      @if (filterCells().length > 0) {
        <div class="rounded-xl border border-[#EADCE2] bg-white p-4 flex flex-wrap gap-4">
          @for (f of filterCells(); track f) {
            <div class="flex flex-col gap-2 min-w-[160px] flex-1">
              <div class="h-3 w-20 rounded bg-slate-200"></div>
              <div class="h-9 rounded-lg bg-slate-100"></div>
            </div>
          }
        </div>
      }

      <div class="rounded-xl border border-[#EADCE2] bg-white overflow-hidden">
        <!-- Header row -->
        <div class="grid gap-4 px-4 py-3.5 bg-[#F8EDF1]" [style.grid-template-columns]="gridColumns()">
          @for (c of columnCells(); track c) {
            <div class="h-3 rounded bg-[#E4C9D4]" [style.width]="c === 0 ? '40%' : '60%'"></div>
          }
        </div>
        <!-- Body rows -->
        @for (r of rowCells(); track r) {
          <div class="grid gap-4 px-4 py-4 border-t border-[#EADCE2]" [style.grid-template-columns]="gridColumns()">
            @for (c of columnCells(); track c) {
              <div class="h-3 rounded bg-slate-100" [style.width]="cellWidth(r, c)"></div>
            }
          </div>
        }
        <!-- Pagination row -->
        <div class="flex items-center justify-between px-4 py-3 border-t border-[#EADCE2]">
          <div class="h-3 w-32 rounded bg-slate-100"></div>
          <div class="flex gap-2">
            <div class="h-7 w-7 rounded bg-slate-100"></div>
            <div class="h-7 w-7 rounded bg-slate-100"></div>
            <div class="h-7 w-7 rounded bg-slate-100"></div>
          </div>
        </div>
      </div>
    </div>
    <span class="sr-only">Loading records</span>
  `
})
export class TableSkeletonComponent {
  /** Placeholder rows. */
  readonly rows = input(8);
  /** Placeholder columns (the first one is narrow, like S. No.). */
  readonly columns = input(5);
  /** Placeholder filter fields above the table (0 for none). */
  readonly filters = input(0);

  protected readonly rowCells = computed(() => Array.from({ length: Math.max(1, this.rows()) }, (_, i) => i));
  protected readonly columnCells = computed(() => Array.from({ length: Math.max(1, this.columns()) }, (_, i) => i));
  protected readonly filterCells = computed(() => Array.from({ length: Math.max(0, this.filters()) }, (_, i) => i));
  protected readonly gridColumns = computed(() => `64px repeat(${Math.max(0, this.columns() - 1)}, minmax(0, 1fr))`);

  /** Varied bar widths so the rows look like text, the same on every render. */
  protected cellWidth(row: number, col: number): string {
    if (col === 0) return '24px';
    return `${55 + ((row * 7 + col * 13) % 40)}%`;
  }
}
