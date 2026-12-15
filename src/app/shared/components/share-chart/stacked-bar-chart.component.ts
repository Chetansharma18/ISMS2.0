import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CHART_COLOURS } from './chart-colours';

export interface StackedBarSeries {
  name: string;
  values: number[];
}

/**
 * Columns per category, each split into the series' parts (stacked), or the series side by side (`grouped`), with a
 * legend. For one series without stacking use `app-bar-chart`.
 *
 *   <app-stacked-bar-chart [categories]="['Jaipur', 'Kota']" [series]="[{ name: 'Approved', values: [2, 4] }]" />
 */
@Component({
  selector: 'app-stacked-bar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (categories().length === 0 || max() <= 0) {
      <p class="text-xs text-slate-500 py-6 text-center">{{ emptyMessage() }}</p>
    } @else {
      <div role="img" [attr.aria-label]="summary()" class="flex items-end gap-2 overflow-x-auto pb-1" [style.height.px]="height()">
        @for (c of columns(); track c.label + $index) {
          <div class="flex-1 min-w-[34px] h-full flex flex-col items-center justify-end gap-1" [title]="c.hint">
            @if (dataLabels()) { <span class="text-[10px] tabular-nums text-slate-600">{{ format(c.total) }}</span> }
            @if (grouped()) {
              <div class="w-full flex items-end justify-center gap-0.5 h-full">
                @for (p of c.parts; track $index) {
                  <div class="flex-1 rounded-t-[2px]" [style.background]="p.colour" [style.height.%]="p.percent" style="min-height: 1px"></div>
                }
              </div>
            } @else {
              <div class="w-full flex flex-col-reverse rounded-t-[3px] overflow-hidden" [style.height.%]="c.percent">
                @for (p of c.parts; track $index) {
                  <div [style.background]="p.colour" [style.height.%]="p.share"></div>
                }
              </div>
            }
            <span class="text-[10px] text-slate-500 whitespace-nowrap max-w-[90px] truncate">{{ c.label }}</span>
          </div>
        }
      </div>
      <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        @for (s of series(); track s.name + $index) {
          <li class="flex items-center gap-1.5">
            <span class="inline-block w-3 h-3 rounded-sm" [style.background]="colour($index)"></span>
            <span class="text-slate-700">{{ s.name }}</span>
          </li>
        }
      </ul>
    }
  `
})
export class StackedBarChartComponent {
  readonly categories = input.required<string[]>();
  readonly series = input.required<StackedBarSeries[]>();
  /** Series side by side instead of stacked. */
  readonly grouped = input(false);
  readonly dataLabels = input(false);
  readonly height = input(220);
  readonly emptyMessage = input('Nothing to show yet.');

  private readonly totals = computed(() =>
    this.categories().map((_, ci) => this.series().reduce((sum, s) => sum + Math.max(0, s.values[ci] ?? 0), 0))
  );

  protected readonly max = computed(() =>
    this.grouped() ? Math.max(0, ...this.series().flatMap(s => s.values.map(v => Math.max(0, v)))) : Math.max(0, ...this.totals())
  );

  protected readonly columns = computed(() => {
    const max = this.max();
    return this.categories().map((label, ci) => {
      const total = this.totals()[ci];
      return {
        label,
        total,
        percent: max > 0 ? (total / max) * 100 : 0,
        hint: `${label}: ` + this.series().map(s => `${s.name} ${this.format(s.values[ci] ?? 0)}`).join(', '),
        parts: this.series().map((s, si) => {
          const v = Math.max(0, s.values[ci] ?? 0);
          return { colour: this.colour(si), share: total > 0 ? (v / total) * 100 : 0, percent: max > 0 ? (v / max) * 100 : 0 };
        })
      };
    });
  });

  protected readonly summary = computed(() => this.columns().map(c => c.hint).join('; '));

  colour(i: number): string {
    return CHART_COLOURS[i % CHART_COLOURS.length];
  }

  format(v: number): string {
    return v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }
}
