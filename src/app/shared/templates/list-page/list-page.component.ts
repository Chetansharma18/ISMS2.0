import { ChangeDetectionStrategy, Component, TemplateRef, computed, inject, input, model, output, signal } from '@angular/core';
import { TableAccessService } from '../../../core/permissions/table-access.service';
import { BreadcrumbItem, PageHeaderComponent } from '../../components/page-header/page-header.component';
import { TableComponent } from '../../components/table/table.component';
import { TableColumn } from '../../components/table/table.types';
import { PageShellComponent } from '../page-shell/page-shell.component';
import { MasterFilterBarComponent, StatusFilterOption } from '../../components/master-filter-bar/master-filter-bar.component';
import { FilterTab } from '../../components/filter-tabs/filter-tabs.component';
import { MasterFilterConfig } from '../../components/master-crud/master-crud.types';
import { FilterSnapshot, FilterState } from '../../services/filter-engine.service';
import { ListViewToolsComponent } from '../../components/list-view-tools/list-view-tools.component';
import {
  AUDIT_ACTOR_SEARCH,
  AUDIT_LOG_TABLE,
  DateRange,
  EMPTY_DATE_RANGE,
  filterByDateRange,
  rowsHaveDate,
  visibleColumns,
  withAuditColumns,
  withAvailableAuditColumns
} from '../../utils/list-view.util';

/**
 * A complete list screen: page header, a filter bar with search, a table with pagination, and an empty message.
 * A new list page is only its columns, its rows and the templates of its custom cells:
 *
 *   <app-list-page
 *     title="Sanction Order"
 *     searchPlaceholder="Search Scheme, Ref No..."
 *     [columns]="columns"
 *     [data]="rows()"
 *     [customTemplates]="{ action: actionTemplate }"
 *     [(searchQuery)]="searchQuery"
 *   />
 *   <ng-template #actionTemplate let-row><button appButton size="sm">View</button></ng-template>
 *
 * Rows that carry `createdAt` / `updatedAt` get Created At / Updated At columns (hidden until ticked in the
 * filter bar's "Columns") and a Created / Updated date range filter. `[auditColumns]="false"` turns them off;
 * `columnsKey` remembers the ticked columns per screen.
 *
 * Content projected into the page (`beforeTable`, `afterTable`, `headerActions`) lands in the
 * matching place, so the usual extras do not need their own layout.
 */
@Component({
  selector: 'app-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShellComponent, PageHeaderComponent, TableComponent, MasterFilterBarComponent, ListViewToolsComponent],
  host: {
    '[attr.title]': 'null'
  },
  template: `
    <app-page-shell>
      <div class="sticky top-0 z-30 bg-white -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 pt-4 sm:pt-5 pb-1 space-y-3">
        <app-page-header
          [title]="title()"
          [breadcrumbs]="breadcrumbs()"
        >
          <ng-content select="[headerActions]" />
        </app-page-header>

        <ng-content select="[beforeTable]" />

        @if (searchable() || showStatusFilter() || filters().length > 0 || tabs().length > 0 || hasViewTools()) {
          <app-master-filter-bar
            [state]="filterState()"
            [showSearch]="searchable()"
            [(searchQuery)]="searchQuery"
            [searchFieldOptions]="searchByOptions()"
            [(searchField)]="searchField"
            [searchPlaceholder]="searchPlaceholder()"
            [showStatusFilter]="showStatusFilter()"
            [(status)]="status"
            [statusOptions]="statusOptions()"
            [tabs]="tabs()"
            [(tab)]="tab"
            [tabStretch]="tabStretch()"
            [tabAriaLabel]="tabAriaLabel()"
            [filters]="filters()"
            [(filterValues)]="filterValues"
            [totalCount]="data().length"
            [filteredCount]="rows().length"
            [itemUnit]="itemUnit()"
            [showCount]="false"
            (filterChange)="filterChange.emit($event)"
            (resetFilters)="onReset()"
          >
            @if (hasViewTools()) {
              <app-list-view-tools
                [columns]="availableColumns()"
                [(shown)]="shownColumns"
                [dateRange]="dateRange()"
                (dateRangeChange)="onDateRange($event)"
                [showDateFilter]="hasDates()"
                [storageKey]="columnsKey() || title()"
              />
            }
          </app-master-filter-bar>
        }
      </div>

      <app-table
        [columns]="shownTableColumns()"
        [data]="rows()"
        [loading]="loading()"
        [pagination]="pagination()"
        [pageSize]="pageSize()"
        [itemUnit]="itemUnit()"
        [emptyMessage]="emptyMessage()"
        [rowClass]="rowClass()"
        [customTemplates]="customTemplates()"
        [totalItems]="totalItems()"
        [page]="page()"
        (pageChange)="pageChange.emit($event)"
        (rowClick)="rowClick($event)"
      />

      <ng-content select="[afterTable]" />
      <ng-content />
    </app-page-shell>
  `
})
export class ListPageComponent {
  readonly title = input.required<string>();
  readonly breadcrumbs = input<BreadcrumbItem[]>([]);
  readonly searchable = input(true);
  readonly searchPlaceholder = input('Search...');
  readonly searchQuery = model('');
  /**
   * "Search by": the fields the screen's search can be limited to (`{ value: row key, label }`). The screen does
   * the search itself and reads the choice from `searchField` ('' = all fields). Created By / Updated By (SSO ID)
   * are added for roles that may read the Audit Log, once the rows carry them.
   */
  readonly searchFields = input<readonly { value: string; label: string }[]>([]);
  readonly searchField = model('');
  readonly filterState = input<FilterState<any> | null>(null);
  readonly showStatusFilter = input(false);
  readonly status = model('ALL');
  readonly statusOptions = input<StatusFilterOption[]>([]);
  readonly tabs = input<readonly FilterTab[]>([]);
  readonly tab = model('all');
  readonly tabStretch = input(false);
  readonly tabAriaLabel = input('');
  readonly filters = input<MasterFilterConfig[]>([]);
  readonly filterValues = model<Record<string, string>>({});
  readonly filterChange = output<FilterSnapshot>();
  readonly resetFilters = output<void>();

  // The row type is the caller's own, like on app-table, so it is left open here.
  readonly columns = input.required<TableColumn<any>[]>();
  readonly data = input.required<unknown[]>();
  readonly loading = input(false);
  readonly pagination = input(true);
  readonly pageSize = input(10);
  readonly itemUnit = input('entries');
  readonly emptyMessage = input('No records found');
  readonly rowClass = input<((row: any, index: number) => string) | undefined>(undefined);
  readonly customTemplates = input<Record<string, TemplateRef<any>>>({});

  /** Created At / Updated At columns and the date range filter, when the rows carry those dates. */
  readonly auditColumns = input(true);
  /** Remembers the columns ticked in "Columns" under this key (defaults to the title). */
  readonly columnsKey = input('');

  /**
   * Backend paging: the number of records on the backend and the page `data` holds. Set, `data` is that page only,
   * changing page emits `pageChange`, and the date range is not applied here but emitted (`dateRangeChange`) for the
   * screen to send (`dateRangeQuery`). Null (default): the screen hands over every row.
   */
  readonly totalItems = input<number | null>(null);
  readonly page = input<number | null>(null);
  readonly pageChange = output<number>();
  readonly dateRangeChange = output<DateRange>();
  /** Backend paging: the rows carry Created At, so the date range filter shows even on an empty page. */
  readonly serverDateFilter = input(false);

  readonly rowClicked = output<unknown>();

  private readonly tableAccess = inject(TableAccessService);
  /** Created By / Updated By: only for a role that may read the Audit Log. */
  protected readonly canSeeAuditActors = computed(() => this.tableAccess.loaded() && this.tableAccess.can(AUDIT_LOG_TABLE, 'GET'));
  protected readonly dateRange = signal<DateRange>(EMPTY_DATE_RANGE);
  protected readonly shownColumns = signal<string[]>([]);
  protected readonly searchByOptions = computed(() => {
    const own = this.searchFields();
    const data = this.data();
    const actors = this.auditColumns() && this.canSeeAuditActors()
      ? AUDIT_ACTOR_SEARCH.filter(a => data.some(r => !!r && typeof r === 'object' && !!(r as Record<string, unknown>)[a.value]))
      : [];
    const all = [...own, ...actors];
    // One choice is no choice: Search by shows from two on.
    return all.length >= 2 ? all : [];
  });
  protected readonly hasDates = computed(
    () => this.auditColumns() && (this.serverDateFilter() || rowsHaveDate(this.data(), 'createdAt'))
  );
  private readonly serverPaged = computed(() => this.totalItems() !== null);
  protected readonly availableColumns = computed(() =>
    this.auditColumns()
      ? withAvailableAuditColumns(withAuditColumns(this.columns()), this.data(), this.canSeeAuditActors())
      : this.columns()
  );
  protected readonly hasViewTools = computed(() => this.hasDates() || this.availableColumns().some(c => c.hideable));
  protected readonly shownTableColumns = computed(() => visibleColumns(this.availableColumns(), this.shownColumns()));
  /** The rows in the chosen date range. */
  protected readonly rows = computed(() =>
    this.hasDates() && !this.serverPaged() ? filterByDateRange(this.data(), this.dateRange()) : this.data()
  );

  protected onDateRange(range: DateRange): void {
    this.dateRange.set(range);
    this.dateRangeChange.emit(range);
  }

  protected onReset(): void {
    this.dateRange.set(EMPTY_DATE_RANGE);
    this.dateRangeChange.emit(EMPTY_DATE_RANGE);
    this.resetFilters.emit();
  }

  protected rowClick(row: unknown): void {
    this.rowClicked.emit(row);
  }
}
