import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CHART_COLOURS } from './chart-colours';

export interface ShareChartItem {
  label: string;
  value: number;
}

/**
 * A pie or doughnut chart of shares (each item's part of the total), with a legend. Drawn with a CSS conic gradient,
 * so it needs no SVG and prints.
 *
 *   <app-share-chart [items]="[{ label: 'Jaipur', value: 12 }, { label: 'Kota', value: 4 }]" [doughnut]="true" />
 */
@Component({
  selector: 'app-share-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (total() <= 0) {
      <p class="text-xs text-slate-500 py-6 text-center">{{ emptyMessage() }}</p>
    } @else {
      <div class="flex flex-col sm:flex-row items-center gap-6">
        <div role="img" [attr.aria-label]="summary()" class="relative shrink-0 rounded-full" [style.width.px]="size()" [style.height.px]="size()"
          [style.background]="gradient()">
          @if (doughnut()) {
            <div class="absolute inset-[22%] rounded-full bg-white flex flex-col items-center justify-center">
              <span class="text-[11px] text-slate-500">Total</span>
              <span class="text-sm font-semibold tabular-nums text-slate-800">{{ format(total()) }}</span>
            </div>
          }
        </div>
        <ul class="space-y-1.5 text-xs min-w-0">
          @for (slice of slices(); track slice.label + $index) {
            <li class="flex items-center gap-2">
              <span class="inline-block w-3 h-3 rounded-sm shrink-0" [style.background]="slice.colour"></span>
              <span class="text-slate-700 truncate">{{ slice.label }}</span>
              <span class="tabular-nums text-slate-500">{{ format(slice.value) }}{{ showPercent() ? ' (' + slice.percent + '%)' : '' }}</span>
            </li>
          }
        </ul>
      </div>
    }
  `
})
export class ShareChartComponent {
  readonly items = input.required<ShareChartItem[]>();
  readonly doughnut = input(false);
  readonly size = input(180);
  readonly showPercent = input(true);
  readonly emptyMessage = input('Nothing to show yet.');

  protected readonly total = computed(() => this.items().reduce((sum, i) => sum + Math.max(0, i.value), 0));

  protected readonly slices = computed(() => {
    const total = this.total();
    return this.items().map((item, i) => ({
      label: item.label,
      value: item.value,
      colour: CHART_COLOURS[i % CHART_COLOURS.length],
      percent: total > 0 ? Math.round((Math.max(0, item.value) / total) * 1000) / 10 : 0
    }));
  });

  protected readonly gradient = computed(() => {
    const total = this.total();
    let at = 0;
    const stops = this.slices().map(s => {
      const from = at;
      at += total > 0 ? (Math.max(0, s.value) / total) * 360 : 0;
      return `${s.colour} ${from}deg ${at}deg`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  });

  protected readonly summary = computed(() => this.slices().map(s => `${s.label} ${s.value}`).join(', '));

  format(v: number): string {
    return v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }
}
