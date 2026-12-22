import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** The layout a placeholder imitates while its content loads. */
export type SkeletonShape = 'table' | 'detail' | 'form' | 'cards' | 'list' | 'text';

/**
 * Filler loader in the shape of the content that is loading (grey pulsing blocks), so a screen keeps its layout
 * instead of showing a spinner:
 *
 *   <app-skeleton shape="detail" />            label / value pairs in sections (a record's View, a profile)
 *   <app-skeleton shape="form" [items]="6" />  labels and fields (an add / edit form)
 *   <app-skeleton shape="table" [items]="8" [columns]="5" />
 *   <app-skeleton shape="cards" [items]="3" /> dashboard / summary cards
 *   <app-skeleton shape="list" />              stacked rows (documents, notifications, steps)
 *   <app-skeleton shape="text" [items]="3" />  a few lines of text
 *
 * `app-table [loading]` and `app-loader` (page / section scope) show it on their own.
 */
@Component({
  selector: 'app-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'status', 'aria-live': 'polite', '[attr.aria-label]': 'label()' },
  template: `
    <div class="animate-pulse" aria-hidden="true">
      @switch (shape()) {
        @case ('table') {
          <div class="rounded-xl border border-[#EADCE2] bg-white overflow-hidden">
            <div class="grid gap-4 px-4 py-3.5 bg-[#F8EDF1]" [style.grid-template-columns]="gridColumns()">
              @for (c of columnCells(); track c) {
                <div class="h-3 rounded bg-[#E4C9D4]" [style.width]="c === 0 ? '40%' : '60%'"></div>
              }
            </div>
            @for (r of itemCells(); track r) {
              <div class="grid gap-4 px-4 py-4 border-t border-[#EADCE2]" [style.grid-template-columns]="gridColumns()">
                @for (c of columnCells(); track c) {
                  <div class="h-3 rounded bg-slate-100" [style.width]="width(r, c, c === 0)"></div>
                }
              </div>
            }
          </div>
        }
        @case ('detail') {
          <div class="space-y-4">
            @for (s of sectionCells(); track s) {
              <div class="rounded-xl border border-[#EADCE2] bg-white">
                <div class="px-5 py-3.5 border-b border-[#EADCE2] bg-[#FCF5F7]">
                  <div class="h-3.5 w-40 rounded bg-[#E4C9D4]"></div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5 p-5">
                  @for (i of itemCells(); track i) {
                    <div class="space-y-2">
                      <div class="h-2.5 rounded bg-slate-200" [style.width]="width(s, i, false, 25, 25)"></div>
                      <div class="h-3.5 rounded bg-slate-100" [style.width]="width(s + 1, i)"></div>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }
        @case ('form') {
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-5">
            @for (i of itemCells(); track i) {
              <div class="space-y-2">
                <div class="h-3 rounded bg-slate-200" [style.width]="width(0, i, false, 25, 30)"></div>
                <div class="h-10 rounded-lg border border-slate-200 bg-slate-50"></div>
              </div>
            }
          </div>
          <div class="mt-6 flex justify-end gap-3">
            <div class="h-10 w-24 rounded-lg bg-slate-100"></div>
            <div class="h-10 w-28 rounded-lg bg-[#E4C9D4]"></div>
          </div>
        }
        @case ('cards') {
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            @for (i of itemCells(); track i) {
              <div class="rounded-xl border border-[#EADCE2] bg-white p-5 space-y-3">
                <div class="h-3 w-24 rounded bg-slate-200"></div>
                <div class="h-6 w-16 rounded bg-[#E4C9D4]"></div>
                <div class="h-2.5 rounded bg-slate-100" [style.width]="width(1, i)"></div>
              </div>
            }
          </div>
        }
        @case ('list') {
          <div class="rounded-xl border border-[#EADCE2] bg-white divide-y divide-[#EADCE2]">
            @for (i of itemCells(); track i) {
              <div class="flex items-center gap-3 px-4 py-3.5">
                <div class="h-9 w-9 shrink-0 rounded-lg bg-slate-100"></div>
                <div class="flex-1 space-y-2">
                  <div class="h-3 rounded bg-slate-200" [style.width]="width(0, i, false, 30, 40)"></div>
                  <div class="h-2.5 rounded bg-slate-100" [style.width]="width(1, i, false, 20, 30)"></div>
                </div>
                <div class="h-7 w-16 shrink-0 rounded bg-slate-100"></div>
              </div>
            }
          </div>
        }
        @default {
          <div class="space-y-2.5">
            @for (i of itemCells(); track i) {
              <div class="h-3 rounded bg-slate-100" [style.width]="$last && itemCells().length > 1 ? '60%' : width(0, i, false, 85, 15)"></div>
            }
          </div>
        }
      }
    </div>
    <span class="sr-only">{{ label() }}</span>
  `
})
export class SkeletonComponent {
  readonly shape = input<SkeletonShape>('detail');
  /** Rows, fields, cards or lines (a sensible default per shape when not set). */
  readonly items = input<number | null>(null);
  /** Table shape: its columns (the first one narrow, like S. No.). */
  readonly columns = input(5);
  /** Detail shape: its section cards. */
  readonly sections = input(1);
  /** Read by screen readers. */
  readonly label = input('Loading');

  private readonly defaultItems: Record<SkeletonShape, number> = { table: 6, detail: 6, form: 6, cards: 3, list: 4, text: 3 };

  protected readonly itemCells = computed(() => range(this.items() ?? this.defaultItems[this.shape()], 1));
  protected readonly columnCells = computed(() => range(this.columns(), 1));
  protected readonly sectionCells = computed(() => range(this.sections(), 1));
  protected readonly gridColumns = computed(() => `64px repeat(${Math.max(0, this.columns() - 1)}, minmax(0, 1fr))`);

  /** Varied bar widths so the blocks look like text, the same on every render. */
  protected width(row: number, col: number, narrow = false, min = 55, spread = 40): string {
    if (narrow) return '24px';
    return `${min + ((row * 7 + col * 13) % spread)}%`;
  }
}

function range(count: number, min: number): number[] {
  return Array.from({ length: Math.max(min, Math.floor(count)) }, (_, i) => i);
}
