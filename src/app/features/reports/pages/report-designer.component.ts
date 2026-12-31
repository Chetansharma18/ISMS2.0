import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  SwitchComponent
} from '../../../shared';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { ApiError } from '../../../core/http/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { replaceEmdLabel } from '../../../shared/utils/field-label.util';
import { OrderApi, itemsOf, unwrap } from '../../orders/order-api';
import { ReportFieldListComponent } from '../parts/report-field-list.component';
import { ReportResultComponent } from '../parts/report-result.component';
import { ReportValueInputComponent } from '../parts/report-value-input.component';
import {
  AGGREGATE_LABEL,
  CHART_LABEL,
  OPERATOR_LABEL,
  REPORT_TYPE_LABEL,
  ReportDefinition,
  ReportDetail,
  ReportField,
  ReportFilter,
  ReportLevel,
  ReportMeasure,
  ReportMeta,
  ReportResult,
  ReportSort,
  ReportSourceFields,
  ReportSourceSummary,
  ReportStatus,
  ReportType
} from '../reports.models';
import { definitionFor, drillKeys, drillLevels, emptyDefinition, measureLabel, newFilter } from '../reports.util';

/**
 * The report designer (`/reports/new`, `/reports/:id/edit`): name, data source, type, then the parts the type uses
 * (`meta.types[].sections`): columns, group-by, measures, filters (fixed or prompted), sort, period comparison,
 * chart, or the three drill-down levels. "Preview" runs the unsaved definition on live data (POST /reports/preview);
 * "Save" creates or changes the report (If-Match). The fields, operators and aggregates come from the source.
 */
@Component({
  selector: 'app-report-designer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    ButtonComponent,
    DropdownComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    ReportFieldListComponent,
    ReportResultComponent,
    ReportValueInputComponent,
    SectionCardComponent,
    SkeletonComponent,
    SwitchComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="reportId ? 'Edit Report' : 'New Report'"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Reports', url: '/reports' }, { label: name || 'Report' }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to Reports"
      >
        @if (ready()) {
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy() || !sourceCode" (click)="preview(0)">Preview</button>
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="save('Draft')">Save as Draft</button>
          <button appButton size="sm" type="button" [loading]="busy()" [disabled]="busy()" (click)="save('Saved')">Save Report</button>
        }
      </app-page-header>

      @if (!ready()) {
        @if (loadError()) {
          <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
        } @else {
          <app-skeleton shape="form" [items]="8" label="Loading the designer" />
        }
      } @else {
        <div class="space-y-5">
          <app-section-card title="Report">
            <div class="grid grid-cols-12 gap-x-5 gap-y-4">
              <div class="col-span-12 md:col-span-6">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-name">Report name*</label>
                <input appInput id="rd-name" size="sm" class="w-full" maxlength="150" [(ngModel)]="name" />
              </div>
              <div class="col-span-12 md:col-span-6">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-name-hi">Report name (Hindi)</label>
                <input appInput id="rd-name-hi" size="sm" class="w-full" maxlength="150" [(ngModel)]="nameHi" />
              </div>
              <div class="col-span-12 md:col-span-6">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-source">Data source*</label>
                <app-dropdown inputId="rd-source" size="sm" [options]="sourceOptions()" [value]="sourceCode" [searchable]="true"
                  [disabled]="!!reportId" placeholder="Choose the module table" (valueChange)="chooseSource($event)" />
                @if (reportId) { <p class="mt-1 text-[11px] text-slate-500">The data source of a saved report does not change. Copy it to use another.</p> }
              </div>
              <div class="col-span-12 md:col-span-6">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-category">Category</label>
                <input appInput id="rd-category" size="sm" class="w-full" maxlength="100" placeholder="e.g. Payments" [(ngModel)]="category" />
              </div>
              <div class="col-span-12">
                <span class="block mb-1 text-xs font-semibold text-slate-700">Report type*</span>
                <app-filter-tabs [options]="typeTabs()" [value]="type" (valueChange)="setType($any($event))" />
              </div>
              <div class="col-span-12 md:col-span-6">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-heading">Heading</label>
                <input appInput id="rd-heading" size="sm" class="w-full" maxlength="200" placeholder="Printed on the report" [(ngModel)]="def.heading.en" />
              </div>
              <div class="col-span-12 md:col-span-6">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-heading-hi">Heading (Hindi)</label>
                <input appInput id="rd-heading-hi" size="sm" class="w-full" maxlength="200" [ngModel]="def.heading.hi ?? ''" (ngModelChange)="def.heading.hi = $event" />
              </div>
            </div>
          </app-section-card>

          @if (!sourceCode) {
            <p class="text-sm text-slate-600">Choose a data source to pick its fields.</p>
          } @else if (fieldsLoading()) {
            <app-skeleton shape="form" [items]="4" label="Loading the fields" />
          } @else {
            @if (has('columns')) {
              <app-section-card title="Columns">
                <p class="mb-2 text-xs text-slate-600">The fields listed, in this order.</p>
                <app-report-field-list inputId="rd-columns" [options]="fieldOptions()" [values]="def.columns" placeholder="Add a column"
                  (valuesChange)="def.columns = $event" />
              </app-section-card>
            }

            @if (has('groupBy')) {
              <app-section-card [title]="type === 'Transactional' ? 'Subtotal Groups' : 'Group By'">
                <p class="mb-2 text-xs text-slate-600">
                  {{ type === 'Transactional' ? 'Optional: subtotals are worked out for each group.' : 'One row per combination of these fields.' }}
                </p>
                <app-report-field-list inputId="rd-group" [options]="groupOptions()" [values]="def.groupBy" [max]="maxGroup()" placeholder="Add a group field"
                  (valuesChange)="def.groupBy = $event" />
              </app-section-card>
            }

            @if (has('measures')) {
              <app-section-card title="Totals">
                <ng-container [ngTemplateOutlet]="measuresTpl" [ngTemplateOutletContext]="{ $implicit: def.measures, owner: def }" />
              </app-section-card>
            }

            @if (has('levels')) {
              @for (lvl of levels; track lvl.level) {
                <app-section-card [title]="levelTitle(lvl.level)">
                  <div class="grid grid-cols-12 gap-x-5 gap-y-4">
                    <div class="col-span-12 md:col-span-6">
                      <label class="block mb-1 text-xs font-semibold text-slate-700" [attr.for]="'rd-lh-' + lvl.level">Level heading</label>
                      <input appInput size="sm" class="w-full" maxlength="200" [id]="'rd-lh-' + lvl.level" [ngModel]="lvl.heading?.en ?? ''"
                        (ngModelChange)="lvl.heading = $event ? { en: $event } : null" />
                    </div>
                    @if (lvl.level < 2) {
                      <div class="col-span-12">
                        <span class="block mb-1 text-xs font-semibold text-slate-700">Group by</span>
                        <app-report-field-list [inputId]="'rd-lg-' + lvl.level" [options]="groupOptions()" [values]="lvl.groupBy" [max]="maxGroup()"
                          (valuesChange)="lvl.groupBy = $event" />
                      </div>
                      <div class="col-span-12">
                        @if (lvl.level === 1) {
                          <div class="mb-2 flex items-center gap-3">
                            <app-switch color="navy" [checked]="lvl.measures === null || lvl.measures === undefined" label="Same totals as Level 0"
                              (toggled)="lvl.measures = $event ? null : []" />
                            <span class="text-[13px] text-slate-700">Same totals as Level 0</span>
                          </div>
                        }
                        @if (lvl.measures) {
                          <ng-container [ngTemplateOutlet]="measuresTpl" [ngTemplateOutletContext]="{ $implicit: lvl.measures, owner: lvl }" />
                        }
                      </div>
                    } @else {
                      <div class="col-span-12">
                        <span class="block mb-1 text-xs font-semibold text-slate-700">Record columns</span>
                        <app-report-field-list inputId="rd-l2" [options]="fieldOptions()" [values]="lvl.columns" (valuesChange)="lvl.columns = $event" />
                      </div>
                    }
                    <div class="col-span-12">
                      <span class="block mb-1 text-xs font-semibold text-slate-700">Sort</span>
                      <ng-container [ngTemplateOutlet]="sortTpl" [ngTemplateOutletContext]="{ $implicit: lvl.sort, measures: lvl.level === 2 ? [] : (lvl.measures ?? levels[0].measures ?? []) }" />
                    </div>
                  </div>
                </app-section-card>
              }
            }

            @if (has('filters')) {
              <app-section-card title="Filters">
                <p class="mb-3 text-xs text-slate-600">Fixed filters always apply. Prompted filters are asked when the report is opened (the value here is the default).</p>
                <div class="space-y-3">
                  @for (f of def.filters; track $index; let i = $index) {
                    <div class="grid grid-cols-12 gap-3 items-start rounded-lg border border-slate-200 p-3">
                      <div class="col-span-12 md:col-span-3">
                        <label class="block mb-1 text-[11px] font-semibold text-slate-600" [attr.for]="'rd-ff-' + i">Field</label>
                        <app-dropdown size="sm" [inputId]="'rd-ff-' + i" [options]="filterOptions()" [value]="f.field" [searchable]="true"
                          (valueChange)="setFilterField(f, $event)" />
                      </div>
                      <div class="col-span-12 md:col-span-2">
                        <label class="block mb-1 text-[11px] font-semibold text-slate-600" [attr.for]="'rd-fo-' + i">Condition</label>
                        <app-dropdown size="sm" [inputId]="'rd-fo-' + i" [options]="opOptions(f.field)" [value]="f.op" (valueChange)="f.op = $event; f.value = null" />
                      </div>
                      <div class="col-span-12 md:col-span-3">
                        <span class="block mb-1 text-[11px] font-semibold text-slate-600">Value</span>
                        <app-report-value-input [type]="field(f.field)?.type ?? 'Text'" [op]="f.op" [value]="f.value" [relativePeriods]="meta()?.relativePeriods ?? []"
                          [valueLabels]="field(f.field)?.valueLabels" (valueChange)="f.value = $event" />
                      </div>
                      <div class="col-span-12 md:col-span-3 space-y-2 pt-5">
                        <div class="flex items-center gap-2">
                          <app-switch color="navy" [checked]="f.mode === 'Prompt'" label="Ask when opened" (toggled)="f.mode = $event ? 'Prompt' : 'Fixed'" />
                          <span class="text-[12px] text-slate-700">Ask when opened</span>
                        </div>
                        @if (f.mode === 'Prompt') {
                          <div class="flex items-center gap-2">
                            <app-switch color="navy" [checked]="f.required" label="Required" (toggled)="f.required = $event" />
                            <span class="text-[12px] text-slate-700">Required</span>
                          </div>
                        }
                      </div>
                      <div class="col-span-12 md:col-span-1 flex md:justify-end pt-5">
                        <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove filter" (click)="def.filters.splice(i, 1)">
                          <app-icon name="trash" size="sm" />
                        </button>
                      </div>
                    </div>
                  }
                </div>
                <button appButton variant="outline" size="sm" type="button" class="mt-3" (click)="def.filters.push(newFilter())">
                  <app-icon name="plus" size="sm" /><span>Add Filter</span>
                </button>
              </app-section-card>
            }

            @if (has('sort')) {
              <app-section-card title="Sort">
                <ng-container [ngTemplateOutlet]="sortTpl" [ngTemplateOutletContext]="{ $implicit: def.sort, measures: def.measures }" />
              </app-section-card>
            }

            @if (has('compare')) {
              <app-section-card title="Compare with an Earlier Period">
                <div class="grid grid-cols-12 gap-x-5 gap-y-3">
                  <div class="col-span-12 md:col-span-6">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-cmp-field">Date field</label>
                    <app-dropdown inputId="rd-cmp-field" size="sm" [options]="dateOptions()" [value]="def.compare?.dateField ?? ''" [clearable]="true"
                      placeholder="No comparison" (valueChange)="setCompareField($event)" />
                  </div>
                  @if (def.compare) {
                    <div class="col-span-12 md:col-span-6">
                      <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-cmp-with">Compare with</label>
                      <app-dropdown inputId="rd-cmp-with" size="sm" [options]="compareOptions" [value]="def.compare.with" (valueChange)="def.compare.with = $any($event)" />
                    </div>
                    <p class="col-span-12 text-[11px] text-slate-500">The date field needs a period filter. Each total gets its earlier value and the change %.</p>
                  }
                </div>
              </app-section-card>
            }

            @if (has('chart')) {
              <app-section-card title="Chart">
                <div class="grid grid-cols-12 gap-x-5 gap-y-3">
                  <div class="col-span-12 md:col-span-3">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-ch-type">Chart type</label>
                    <app-dropdown inputId="rd-ch-type" size="sm" [options]="chartTypeOptions()" [value]="chart().type" (valueChange)="chart().type = $event" />
                  </div>
                  <div class="col-span-12 md:col-span-3">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-ch-cat">Categories</label>
                    <app-dropdown inputId="rd-ch-cat" size="sm" [options]="chosenGroupOptions()" [value]="chart().category" placeholder="A group field"
                      (valueChange)="chart().category = $event" />
                  </div>
                  <div class="col-span-12 md:col-span-3">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-ch-series">Series</label>
                    <app-dropdown inputId="rd-ch-series" size="sm" [options]="chosenGroupOptions()" [value]="chart().series ?? ''" [clearable]="true"
                      placeholder="None" (valueChange)="chart().series = $event || null" />
                  </div>
                  <div class="col-span-12 md:col-span-3">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="rd-ch-m">Values</label>
                    <app-dropdown multiple inputId="rd-ch-m" size="sm" [options]="measureOptions(def.measures)" [values]="chartMeasureKeys()"
                      (valuesChange)="chart().measures = $event.map(toNumber)" />
                  </div>
                  <div class="col-span-12 flex items-center gap-3">
                    <app-switch color="navy" [checked]="chart().dataLabels" label="Show values" (toggled)="chart().dataLabels = $event" />
                    <span class="text-[13px] text-slate-700">Show the values on the chart</span>
                  </div>
                </div>
              </app-section-card>
            }
          }

          @if (message()) { <p class="text-sm font-medium text-rose-700" role="alert">{{ message() }}</p> }

          @if (previewResult() || previewing()) {
            <app-section-card [title]="'Preview · ' + (previewResult()?.heading || 'Report')">
              <app-report-result [result]="previewResult()" [loading]="previewing()" (drill)="previewDrill($event)" (crumb)="preview($event.level)"
                (pageChange)="preview(previewLevel)" />
              <p class="mt-2 text-[11px] text-slate-500">The preview shows the first page only.</p>
            </app-section-card>
          }
        </div>
      }
    </app-page-shell>

    <!-- Totals (measures) of the report or of a drill-down level -->
    <ng-template #measuresTpl let-list let-owner="owner">
      <div class="space-y-2">
        @for (m of asMeasures(list); track $index; let i = $index) {
          <div class="grid grid-cols-12 gap-3 items-end">
            <div class="col-span-12 md:col-span-3">
              <label class="block mb-1 text-[11px] font-semibold text-slate-600" [attr.for]="'rd-mfn-' + i">Total</label>
              <app-dropdown size="sm" [inputId]="'rd-mfn-' + i" [options]="aggregateOptions()" [value]="m.fn" (valueChange)="m.fn = $event" />
            </div>
            <div class="col-span-12 md:col-span-4">
              <label class="block mb-1 text-[11px] font-semibold text-slate-600" [attr.for]="'rd-mf-' + i">Of field</label>
              <app-dropdown size="sm" [inputId]="'rd-mf-' + i" [options]="measureFieldOptions(m.fn)" [value]="m.field ?? ''" [searchable]="true"
                [clearable]="m.fn === 'Count'" [placeholder]="m.fn === 'Count' ? 'Records' : 'Choose a field'" (valueChange)="m.field = $event || null" />
            </div>
            <div class="col-span-12 md:col-span-4">
              <label class="block mb-1 text-[11px] font-semibold text-slate-600" [attr.for]="'rd-ml-' + i">Label</label>
              <input appInput size="sm" class="w-full" maxlength="100" [id]="'rd-ml-' + i" [placeholder]="defaultLabel(m)" [ngModel]="m.label?.en ?? ''"
                (ngModelChange)="m.label = $event ? { en: $event } : null" />
            </div>
            <div class="col-span-12 md:col-span-1 flex md:justify-end">
              <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove total" (click)="asMeasures(list).splice(i, 1)">
                <app-icon name="trash" size="sm" />
              </button>
            </div>
          </div>
        }
      </div>
      <button appButton variant="outline" size="sm" type="button" class="mt-3" (click)="asMeasures(list).push({ fn: 'Count', field: null })">
        <app-icon name="plus" size="sm" /><span>Add Total</span>
      </button>
    </ng-template>

    <!-- Sort keys -->
    <ng-template #sortTpl let-list let-measures="measures">
      <div class="space-y-2">
        @for (s of asSorts(list); track $index; let i = $index) {
          <div class="grid grid-cols-12 gap-3 items-end">
            <div class="col-span-12 md:col-span-6">
              <app-dropdown size="sm" [options]="sortOptions(measures)" [value]="s.key" [searchable]="true" placeholder="Sort by" (valueChange)="s.key = $event" />
            </div>
            <div class="col-span-8 md:col-span-4">
              <app-dropdown size="sm" [options]="dirOptions" [value]="s.dir" (valueChange)="s.dir = $any($event)" />
            </div>
            <div class="col-span-4 md:col-span-2 flex justify-end">
              <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove sort" (click)="asSorts(list).splice(i, 1)">
                <app-icon name="trash" size="sm" />
              </button>
            </div>
          </div>
        }
      </div>
      <button appButton variant="outline" size="sm" type="button" class="mt-3" (click)="asSorts(list).push({ key: '', dir: 'asc' })">
        <app-icon name="plus" size="sm" /><span>Add Sort</span>
      </button>
    </ng-template>
  `
})
export class ReportDesignerComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly e = API_ENDPOINTS.REPORTS;

  readonly meta = signal<ReportMeta | null>(null);
  readonly sources = signal<ReportSourceSummary[]>([]);
  readonly fields = signal<ReportField[]>([]);
  readonly fieldsLoading = signal(false);
  readonly ready = signal(false);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly message = signal('');
  readonly previewResult = signal<ReportResult | null>(null);
  readonly previewing = signal(false);
  previewLevel = 0;
  private previewK0: string | undefined;
  private previewK1: string | undefined;

  readonly reportId = this.route.snapshot.paramMap.get('id');
  private stamp: string | null = null;
  name = '';
  nameHi = '';
  category = '';
  sourceCode = '';
  type: ReportType = 'Transactional';
  def: ReportDefinition = emptyDefinition();
  levels: ReportLevel[] = drillLevels(this.def);

  readonly dirOptions: DropdownItem[] = [
    { value: 'asc', label: 'Ascending (A-Z, small first)' },
    { value: 'desc', label: 'Descending (Z-A, large first)' }
  ];
  readonly compareOptions: DropdownItem[] = [
    { value: 'previousPeriod', label: 'The period before' },
    { value: 'lastYear', label: 'The same period last year' }
  ];
  readonly newFilter = () => newFilter(this.fields().find(f => f.canFilter));
  readonly toNumber = (v: string) => Number(v);

  constructor() {
    this.api
      .call<unknown>(this.e.META)
      .pipe(map(r => unwrap<ReportMeta>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: m => {
          this.meta.set(m);
          this.loadSources();
        },
        error: (err: unknown) => this.loadError.set(err instanceof ApiError ? err.message : 'The report designer could not be loaded.')
      });
  }

  private loadSources(): void {
    this.api.call<unknown>(this.e.SOURCES).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.sources.set(itemsOf<ReportSourceSummary>(r));
        if (this.reportId) this.loadReport();
        else this.ready.set(true);
      },
      error: (err: unknown) => this.loadError.set(err instanceof ApiError ? err.message : 'The data sources could not be loaded.')
    });
  }

  private loadReport(): void {
    this.api
      .call<unknown>(this.e.GET, { id: this.reportId! })
      .pipe(map(r => unwrap<ReportDetail>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: d => {
          if (!d.definition || !d.actions?.['edit']) {
            this.loadError.set('You may use this report but not change it. Copy it to make your own.');
            return;
          }
          this.stamp = d.concurrencyStamp;
          this.name = d.name;
          this.nameHi = d.nameHi ?? '';
          this.category = d.category ?? '';
          this.type = d.type;
          this.def = { ...emptyDefinition(), ...d.definition, heading: d.definition.heading ?? { en: d.name } };
          this.levels = drillLevels(this.def);
          this.sourceCode = d.sourceCode;
          this.ready.set(true);
          this.loadFields();
        },
        error: (err: unknown) => this.loadError.set(err instanceof ApiError ? err.message : 'The report could not be loaded.')
      });
  }

  private loadFields(): void {
    if (!this.sourceCode) return;
    this.fieldsLoading.set(true);
    this.api
      .call<unknown>(this.e.SOURCE_FIELDS, { id: this.sourceCode })
      .pipe(map(r => unwrap<ReportSourceFields>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: s => {
          this.fields.set(s?.fields ?? []);
          this.fieldsLoading.set(false);
        },
        error: (err: unknown) => {
          this.fieldsLoading.set(false);
          this.message.set(err instanceof ApiError ? err.message : 'The fields could not be loaded.');
        }
      });
  }

  back(): void {
    void this.router.navigate(this.reportId ? ['/reports', this.reportId] : ['/reports']);
  }

  // ------------------------------------------------------------------ options

  typeTabs() {
    return (this.meta()?.types ?? []).map(t => ({ id: t.type, label: REPORT_TYPE_LABEL[t.type] ?? t.type }));
  }

  private typeMeta() {
    return this.meta()?.types.find(t => t.type === this.type);
  }

  has(section: string): boolean {
    return this.typeMeta()?.sections.includes(section) ?? false;
  }

  maxGroup(): number {
    return this.typeMeta()?.maxGroupBy ?? 4;
  }

  sourceOptions(): DropdownItem[] {
    return this.sources().map(s => ({ value: s.code, label: `${s.module} · ${s.name}` }));
  }

  field(key: string): ReportField | undefined {
    return this.fields().find(f => f.key === key);
  }

  private label(f: ReportField): string {
    return `${f.table} · ${replaceEmdLabel(f.label)}${f.isSensitive ? ' (sensitive)' : ''}`;
  }

  fieldOptions(): DropdownItem[] {
    return this.fields().map(f => ({ value: f.key, label: this.label(f) }));
  }

  groupOptions(): DropdownItem[] {
    return this.fields().filter(f => f.canGroup).map(f => ({ value: f.key, label: this.label(f) }));
  }

  filterOptions(): DropdownItem[] {
    return this.fields().filter(f => f.canFilter).map(f => ({ value: f.key, label: this.label(f) }));
  }

  dateOptions(): DropdownItem[] {
    return this.fields().filter(f => f.type === 'Date' || f.type === 'DateTime').map(f => ({ value: f.key, label: this.label(f) }));
  }

  opOptions(key: string): DropdownItem[] {
    const f = this.field(key);
    const ops = f?.operators ?? this.meta()?.operators[f?.type ?? 'Text'] ?? ['eq'];
    return ops.map(o => ({ value: o, label: OPERATOR_LABEL[o] ?? o }));
  }

  aggregateOptions(): DropdownItem[] {
    return (this.meta()?.aggregates ?? ['Count', 'Sum']).map(a => ({ value: a, label: AGGREGATE_LABEL[a] ?? a }));
  }

  measureFieldOptions(fn: string): DropdownItem[] {
    return this.fields()
      .filter(f => f.aggregates.includes(fn as never))
      .map(f => ({ value: f.key, label: this.label(f) }));
  }

  measureOptions(list: ReportMeasure[] | null | undefined): DropdownItem[] {
    return (list ?? []).map((m, i) => ({ value: String(i), label: measureLabel(m, this.fields()) }));
  }

  sortOptions(measures: ReportMeasure[] | null | undefined): DropdownItem[] {
    return [
      ...this.fields().filter(f => f.canSort).map(f => ({ value: f.key, label: this.label(f) })),
      ...(measures ?? []).map((m, i) => ({ value: `measure:${i}`, label: `Total: ${measureLabel(m, this.fields())}` }))
    ];
  }

  chartTypeOptions(): DropdownItem[] {
    return (this.meta()?.chartTypes ?? ['column']).map(c => ({ value: c, label: CHART_LABEL[c] ?? c }));
  }

  chosenGroupOptions(): DropdownItem[] {
    return this.def.groupBy.map(k => ({ value: k, label: this.field(k) ? this.label(this.field(k)!) : k }));
  }

  chart() {
    if (!this.def.chart) this.def.chart = { type: 'column', category: this.def.groupBy[0] ?? '', series: null, measures: [0], dataLabels: false };
    return this.def.chart;
  }

  chartMeasureKeys(): string[] {
    return (this.def.chart?.measures ?? []).map(String);
  }

  levelTitle(level: number): string {
    return level === 0 ? 'Level 0 · Summary' : level === 1 ? 'Level 1 · Sub-summary' : 'Level 2 · Records';
  }

  defaultLabel(m: ReportMeasure): string {
    return measureLabel({ ...m, label: null }, this.fields());
  }

  asMeasures(list: unknown): ReportMeasure[] {
    return list as ReportMeasure[];
  }

  asSorts(list: unknown): ReportSort[] {
    return list as ReportSort[];
  }

  // ------------------------------------------------------------------ edits

  chooseSource(code: string): void {
    if (code === this.sourceCode) return;
    this.sourceCode = code;
    // Fields of another source mean nothing here.
    this.def = { ...emptyDefinition(), heading: this.def.heading };
    this.levels = drillLevels(this.def);
    this.previewResult.set(null);
    this.loadFields();
  }

  setType(type: ReportType): void {
    this.type = type;
    this.previewResult.set(null);
    if (type === 'DrillDown' && !this.levels[0].measures?.length) this.levels[0].measures = [{ fn: 'Count', field: null }];
    if ((type === 'Summary' || type === 'Graphical') && !this.def.measures.length) this.def.measures = [{ fn: 'Count', field: null }];
  }

  setFilterField(f: ReportFilter, key: string): void {
    f.field = key;
    f.op = this.field(key)?.operators[0] ?? 'eq';
    f.value = null;
  }

  setCompareField(key: string): void {
    this.def.compare = key ? { dateField: key, with: this.def.compare?.with ?? 'previousPeriod' } : null;
  }

  /** The definition to send: only the parts the type uses. */
  private definition(): ReportDefinition {
    this.def.levels = this.levels;
    if (this.def.chart && !this.def.chart.category) this.def.chart.category = this.def.groupBy[0] ?? '';
    return definitionFor(this.type, this.typeMeta(), this.def);
  }

  preview(level: number): void {
    if (!this.sourceCode || this.previewing()) return;
    if (level === 0) {
      this.previewK0 = undefined;
      this.previewK1 = undefined;
    } else if (level === 1) {
      this.previewK1 = undefined;
    }
    this.previewLevel = level;
    this.previewing.set(true);
    this.message.set('');
    this.api
      .call<unknown>(this.e.PREVIEW, {
        body: { sourceCode: this.sourceCode, type: this.type, definition: this.definition(), level, k0: this.previewK0 ?? null, k1: this.previewK1 ?? null }
      })
      .pipe(map(r => unwrap<ReportResult>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.previewing.set(false);
          this.previewResult.set(r);
        },
        error: (err: unknown) => {
          this.previewing.set(false);
          this.message.set(err instanceof ApiError ? err.message : 'The preview could not be made.');
        }
      });
  }

  previewDrill(row: unknown[]): void {
    const drill = this.previewResult()?.drill;
    if (!drill) return;
    const keys = drillKeys(row, drill);
    if (drill.keyParam === 'k0') {
      this.previewK0 = keys;
      this.previewK1 = undefined;
    } else this.previewK1 = keys;
    this.previewLevel = drill.nextLevel;
    // Not through preview(): that clears the keys of the level it is asked for.
    this.previewLevelRun(drill.nextLevel);
  }

  private previewLevelRun(level: number): void {
    this.previewing.set(true);
    this.api
      .call<unknown>(this.e.PREVIEW, {
        body: { sourceCode: this.sourceCode, type: this.type, definition: this.definition(), level, k0: this.previewK0 ?? null, k1: this.previewK1 ?? null }
      })
      .pipe(map(r => unwrap<ReportResult>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.previewing.set(false);
          this.previewResult.set(r);
        },
        error: (err: unknown) => {
          this.previewing.set(false);
          this.message.set(err instanceof ApiError ? err.message : 'The preview could not be made.');
        }
      });
  }

  save(status: ReportStatus): void {
    if (this.busy()) return;
    if (!this.name.trim()) return this.message.set('Enter the report name.');
    if (!this.sourceCode) return this.message.set('Choose the data source.');
    this.busy.set(true);
    this.message.set('');
    const body = {
      name: this.name.trim(),
      nameHi: this.nameHi.trim() || null,
      sourceCode: this.sourceCode,
      type: this.type,
      category: this.category.trim() || null,
      definition: this.definition(),
      status
    };
    const request = this.reportId
      ? this.api.call<unknown>(this.e.UPDATE, { id: this.reportId, body, ifMatch: this.stamp })
      : this.api.call<unknown>(this.e.CREATE, { body });
    request.pipe(map(r => unwrap<ReportDetail>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: d => {
        this.busy.set(false);
        this.stamp = d?.concurrencyStamp ?? this.stamp;
        this.notifications.success(status === 'Draft' ? 'Report saved as a draft.' : 'Report saved.');
        if (status === 'Saved' && d?.id) void this.router.navigate(['/reports', d.id]);
        else if (!this.reportId && d?.id) void this.router.navigate(['/reports', d.id, 'edit'], { replaceUrl: true });
        this.cdr.markForCheck();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.message.set(err instanceof ApiError ? err.message : 'The report could not be saved.');
      }
    });
  }
}
