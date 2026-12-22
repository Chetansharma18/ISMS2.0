import { ChangeDetectionStrategy, Component, TemplateRef, input, model, output } from '@angular/core';
import { BreadcrumbItem, PageHeaderComponent } from '../../components/page-header/page-header.component';
import { TableComponent } from '../../components/table/table.component';
import { TableColumn } from '../../components/table/table.types';
import { PageShellComponent } from '../page-shell/page-shell.component';
import { MasterFilterBarComponent, StatusFilterOption } from '../../components/master-filter-bar/master-filter-bar.component';
import { FilterTab } from '../../components/filter-tabs/filter-tabs.component';
import { MasterFilterConfig } from '../../components/master-crud/master-crud.types';
import { FilterSnapshot, FilterState } from '../../services/filter-engine.service';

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
 * Content projected into the page (`beforeTable`, `afterTable`, `headerActions`) lands in the
 * matching place, so the usual extras do not need their own layout.
 */
@Component({
  selector: 'app-list-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShellComponent, PageHeaderComponent, TableComponent, MasterFilterBarComponent],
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

        @if (searchable() || showStatusFilter() || filters().length > 0 || tabs().length > 0) {
          <app-master-filter-bar
            [state]="filterState()"
            [showSearch]="searchable()"
            [(searchQuery)]="searchQuery"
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
            [filteredCount]="data().length"
            [itemUnit]="itemUnit()"
            [showCount]="false"
            (filterChange)="filterChange.emit($event)"
            (resetFilters)="resetFilters.emit()"
          />
        }
      </div>

      <app-table
        [columns]="columns()"
        [data]="data()"
        [loading]="loading()"
        [pagination]="pagination()"
        [pageSize]="pageSize()"
        [itemUnit]="itemUnit()"
        [emptyMessage]="emptyMessage()"
        [rowClass]="rowClass()"
        [customTemplates]="customTemplates()"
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

  readonly rowClicked = output<unknown>();

  protected rowClick(row: unknown): void {
    this.rowClicked.emit(row);
  }
}
