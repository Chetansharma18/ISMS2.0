import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BarChartComponent, BarChartItem, ShareChartComponent, ShareChartItem, StackedBarChartComponent } from '../../../shared';
import { ReportResult } from '../reports.models';
import { chartData } from '../reports.util';

/**
 * The chart of a Graphical report, as the backend's `chart` describes it (type, category / series / value columns).
 * column / bar / line with one series: the kit bar chart; with several series or stackedColumn: stacked columns;
 * pie / doughnut: the share chart. A line chart is drawn as columns (the kit has no line chart).
 */
@Component({
  selector: 'app-report-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BarChartComponent, ShareChartComponent, StackedBarChartComponent],
  template: `
    @if (result().chart; as chart) {
      @switch (kind()) {
        @case ('share') {
          <app-share-chart [items]="shareItems()" [doughnut]="chart.type === 'doughnut'" />
        }
        @case ('stacked') {
          <app-stacked-bar-chart [categories]="data().categories" [series]="data().series" [grouped]="chart.type !== 'stackedColumn'"
            [dataLabels]="chart.dataLabels" />
        }
        @default {
          <app-bar-chart [items]="barItems()" [max]="barMax()" [orientation]="chart.type === 'bar' ? 'horizontal' : 'vertical'" [height]="220" />
          @if (chart.type === 'line') { <p class="mt-2 text-[11px] text-slate-500">Shown as columns.</p> }
        }
      }
    }
  `
})
export class ReportChartComponent {
  readonly result = input.required<ReportResult>();

  readonly data = computed(() => {
    const r = this.result();
    return r.chart ? chartData(r, r.chart) : { categories: [], series: [] };
  });

  readonly kind = computed<'share' | 'stacked' | 'bar'>(() => {
    const type = this.result().chart?.type ?? 'column';
    if (type === 'pie' || type === 'doughnut') return 'share';
    if (type === 'stackedColumn' || this.data().series.length > 1) return 'stacked';
    return 'bar';
  });

  readonly shareItems = computed<ShareChartItem[]>(() => {
    const d = this.data();
    const values = d.series[0]?.values ?? [];
    return d.categories.map((label, i) => ({ label, value: values[i] ?? 0 }));
  });

  readonly barItems = computed<BarChartItem[]>(() => {
    const d = this.data();
    const values = d.series[0]?.values ?? [];
    return d.categories.map((label, i) => ({ label, value: Math.round((values[i] ?? 0) * 100) / 100 }));
  });

  readonly barMax = computed(() => Math.max(1, ...this.barItems().map(b => b.value)));
}
