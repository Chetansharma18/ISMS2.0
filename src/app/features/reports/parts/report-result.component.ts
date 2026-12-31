import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, IconComponent, SectionCardComponent, TableColumn, TableComponent } from '../../../shared';
import { ReportColumn, ReportCrumb, ReportResult } from '../reports.models';
import { replaceEmdLabel } from '../../../shared/utils/field-label.util';
import { cellText } from '../reports.util';
import { ReportChartComponent } from './report-chart.component';

type Row = Record<string, unknown> & { __row: unknown[]; __total?: boolean };

/**
 * One generated page of a report (the backend's ReportResultDto): breadcrumb, filter line, notes, chart, the table
 * (rows are arrays in column order), the total row and the subtotals. A row of a drill-down level opens the next level
 * (`drill`); paging is the server's (`pageChange`). Columns hidden by the user (`hidden`) are left out here; the
 * backend hides the ones of the user's saved view.
 */
@Component({
  selector: 'app-report-result',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent, ReportChartComponent, SectionCardComponent, TableComponent],
  template: `
    @if (result(); as r) {
      <div class="space-y-4">
        @if (r.breadcrumb.length > 1) {
          <nav class="flex flex-wrap items-center gap-1 text-xs" aria-label="Drill-down levels">
            @for (c of r.breadcrumb; track c.level; let last = $last) {
              @if (!last) {
                <button appButton variant="ghost" size="sm" type="button" (click)="crumb.emit(c)">{{ c.label }}</button>
                <app-icon name="chevron-right" size="sm" />
              } @else {
                <span class="font-semibold text-slate-800 px-2">{{ c.label }}</span>
              }
            }
          </nav>
        }
        @if (r.filterLine) { <p class="text-xs text-slate-600"><strong>Filters:</strong> {{ r.filterLine }}</p> }
        @for (n of r.notes; track $index) { <p class="text-xs font-medium text-amber-700">{{ n }}</p> }

        @if (r.chart && r.rows.length) {
          <app-section-card title="Chart">
            <app-report-chart [result]="r" />
          </app-section-card>
        }

        <app-table
          [columns]="tableColumns()"
          [data]="rows()"
          [loading]="loading()"
          [pagination]="true"
          [pageSize]="r.pageSize"
          [totalItems]="r.totalCount"
          [page]="r.page"
          [rowClass]="rowClass"
          [itemUnit]="r.drill ? 'groups' : 'rows'"
          emptyMessage="No rows match the filters."
          (pageChange)="pageChange.emit($event)"
          (rowClick)="open($event)"
        />
        @if (r.drill && r.rows.length) {
          <p class="text-[11px] text-slate-500">Select a row to open its {{ r.drill.nextLevel === 2 ? 'records' : 'details' }}.</p>
        }

        @if (r.subtotals?.length) {
          <app-section-card title="Subtotals">
            <app-table [columns]="subtotalColumns()" [data]="subtotalRows()" [pagination]="false" itemUnit="groups" />
          </app-section-card>
        }
      </div>
    }
  `
})
export class ReportResultComponent {
  readonly result = input<ReportResult | null>(null);
  readonly loading = input(false);
  /** Column keys hidden on screen. */
  readonly hidden = input<ReadonlySet<string>>(new Set());
  /** True: `hidden` decides which columns show; false: the backend's `hidden` flags do (the saved view's). */
  readonly ownsHidden = input(false);

  readonly drill = output<unknown[]>();
  readonly crumb = output<ReportCrumb>();
  readonly pageChange = output<number>();

  /** Indexes of the columns shown. With `hidden` given, it decides (the viewer starts it from the view's hidden columns). */
  private readonly shown = computed(() => {
    const r = this.result();
    if (!r) return [];
    const hidden = this.hidden();
    const owned = this.ownsHidden();
    return r.columns.map((c, i) => ({ c, i })).filter(x => (owned ? !hidden.has(x.c.key) : !x.c.hidden));
  });

  readonly tableColumns = computed<TableColumn<Row>[]>(() => {
    const drillable = !!this.result()?.drill;
    return this.shown().map(({ c, i }, n) => ({
      key: `c${i}`,
      label: replaceEmdLabel(c.label),
      align: c.align === 'right' ? 'right' : 'left',
      cellClass: (_v: unknown, row: Row) =>
        [c.align === 'right' ? 'tabular-nums whitespace-nowrap' : '', row.__total ? 'font-semibold' : '', drillable && n === 0 && !row.__total ? 'text-navy font-medium underline-offset-2 hover:underline cursor-pointer' : '']
          .filter(Boolean)
          .join(' '),
      format: (v: unknown, row: Row) => (row.__total && n === 0 && (v === null || v === undefined) ? 'Total' : cellText(v, c))
    }));
  });

  readonly rows = computed<Row[]>(() => {
    const r = this.result();
    if (!r) return [];
    const toRow = (values: unknown[], total = false): Row => {
      const row: Row = { __row: values, __total: total };
      r.columns.forEach((_, i) => (row[`c${i}`] = values[i]));
      return row;
    };
    const rows = r.rows.map(v => toRow(v));
    if (r.totals && r.rows.length) rows.push(toRow(this.totalValues(r.totals, r.columns), true));
    return rows;
  });

  readonly subtotalColumns = computed<TableColumn<Record<string, unknown>>[]>(() => {
    const r = this.result();
    const first = r?.subtotals?.[0];
    if (!r || !first) return [];
    const keyCount = first.keys.length;
    const keyCols = r.columns.slice(0, keyCount);
    const valueCols = r.columns.filter(c => c.isMeasure || c.type === 'Number' || c.type === 'Money').slice(0, first.values.length);
    return [
      ...keyCols.map((c, i) => ({ key: `k${i}`, label: replaceEmdLabel(c.label), format: (v: unknown) => cellText(v, c) })),
      ...first.values.map((_, i) => {
        const c: ReportColumn = valueCols[i] ?? { key: `v${i}`, label: `Total ${i + 1}`, type: 'Number', align: 'right', isMeasure: true, hidden: false };
        return { key: `v${i}`, label: replaceEmdLabel(c.label), align: 'right' as const, cellClass: 'tabular-nums', format: (v: unknown) => cellText(v, c) };
      })
    ];
  });

  readonly subtotalRows = computed(() =>
    (this.result()?.subtotals ?? []).map(s => {
      const row: Record<string, unknown> = {};
      s.keys.forEach((k, i) => (row[`k${i}`] = k));
      s.values.forEach((v, i) => (row[`v${i}`] = v));
      return row;
    })
  );

  readonly rowClass = (row: Row) => (row.__total ? 'bg-slate-50' : '');

  /** The total row as the backend sends it (group columns empty, then the totals). */
  private totalValues(totals: unknown[], columns: ReportColumn[]): unknown[] {
    return columns.map((_, i) => (i < totals.length ? totals[i] : null));
  }

  open(row: Row): void {
    if (row.__total || !this.result()?.drill) return;
    this.drill.emit(row.__row);
  }
}
