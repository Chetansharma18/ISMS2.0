import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { MasterCrudConfig, MasterCrudPageComponent, TableColumn } from '../../shared';
import type { MasterFilterConfig, ServerListPage } from '../../shared/components/master-crud/master-crud.types';
import type { ResourceRepository } from '../../core/services/data-engine.service';
import type { PaginatedResponse } from '../../core/models/common.model';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { toModuleFilters } from '../modules/table-module.util';
import { pageInfo, pagedItems } from './role-permissions.util';
import { HOLIDAY_KIND_CHOICES, HolidayItem, holidayListParams, toHolidayItem, toHolidayRequest } from './holiday-master.util';

const TABLE = 'Holidays';
const PAGE_SIZE = 20;

const COLUMNS: TableColumn<HolidayItem>[] = [
  { key: 'sNo', label: 'S. No.', type: 'number', align: 'center', width: 'w-16 min-w-[65px]' },
  { key: 'dateText', label: 'Date', cellClass: 'whitespace-nowrap tabular-nums font-semibold text-slate-800' },
  { key: 'day', label: 'Day', cellClass: 'whitespace-nowrap text-slate-700' },
  { key: 'name', label: 'Holiday', cellClass: 'font-medium text-slate-800 min-w-[180px]' },
  { key: 'kindLabel', label: 'Kind', cellClass: 'whitespace-nowrap text-slate-700' },
  { key: 'updatedText', label: 'Last Updated', cellClass: 'whitespace-nowrap text-xs text-slate-500' }
];

/**
 * Holidays (backend `/api/holidays`): the dated holidays used to count working days. The list, its filters (search,
 * year, from / to date, kind, status) and paging come from the backend; Add / Edit send POST / PUT, the switch
 * PATCH {id}/status. No delete: a holiday is switched off (the day is a working day again).
 */
@Component({
  selector: 'app-holiday-master',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MasterCrudPageComponent],
  template: `<app-master-crud-page [config]="config" />`
})
export class HolidayMasterComponent {
  private readonly http = inject(HttpService);

  private readonly repository: ResourceRepository<HolidayItem> = {
    list: () => this.page(1, 100, {}, false).pipe(
      map(p => ({ items: p.items, total: p.totalCount, page: 1, pageSize: 100, totalPages: 1 }) as PaginatedResponse<HolidayItem>)
    ),
    getAll: () => this.page(1, 100, {}, false).pipe(map(p => p.items)),
    getById: id => this.http.call<unknown>(API_ENDPOINTS.HOLIDAYS.GET, { id }).pipe(map(res => toHolidayItem(res))),
    create: payload =>
      this.http.call<unknown>(API_ENDPOINTS.HOLIDAYS.ADD, { body: toHolidayRequest(payload as Record<string, unknown>, null) })
        .pipe(map(res => toHolidayItem(res))),
    update: (id, patch) =>
      this.http.call<unknown>(API_ENDPOINTS.HOLIDAYS.UPDATE, { id, body: patch }).pipe(map(res => toHolidayItem(res))),
    setStatus: (id, active) =>
      this.http.call<unknown>(API_ENDPOINTS.HOLIDAYS.SET_STATUS, { id, body: { isActive: active } }).pipe(map(res => toHolidayItem(res))),
    // A holiday is switched off, never deleted.
    delete: () => throwError(() => new Error('Holidays are switched off, not deleted.'))
  };

  readonly config: MasterCrudConfig<HolidayItem> = {
    dataKey: 'HOLIDAYS',
    permissionTable: TABLE,
    repository: this.repository,
    entityLabel: 'Holiday',
    title: 'Holidays',
    subtitle: 'Holidays used to count working days. Sundays, 26 January, 15 August and 2 October are always holidays.',
    searchPlaceholder: 'Search holiday...',
    searchFields: ['name'],
    itemUnit: 'holidays',
    columns: COLUMNS,
    hasStatus: true,
    hideViewAction: true,
    modalWidthClass: 'max-w-[520px]',
    normalizer: (raw, index) => toHolidayItem(raw, index),
    fields: [
      { key: 'date', label: 'Date', type: 'date', required: true, minDate: '2000-01-01', maxDate: '2100-12-31', colSpan: 3 },
      { key: 'name', label: 'Holiday Name', type: 'text', required: true, maxLength: 150, placeholder: 'e.g. Holi', colSpan: 3 },
      { key: 'kind', label: 'Kind', type: 'select', required: true, choices: HOLIDAY_KIND_CHOICES, options: HOLIDAY_KIND_CHOICES.map(c => c.value), colSpan: 3 }
    ],
    createDefaults: () => ({ date: '', name: '', kind: 'Other' }),
    buildPayload: formData => ({ date: formData.date, name: String(formData.name ?? '').trim(), kind: formData.kind }) as Partial<HolidayItem>,
    // PUT gets the stamp of the row being edited (the backend refuses a change made over someone else's).
    toApiPayload: (payload, current) => toHolidayRequest(payload as Record<string, unknown>, current),
    serverPageSize: PAGE_SIZE,
    serverList: query => this.page(query.page, query.pageSize, query.filters, query.includeFilters)
  };

  /** GET /holidays: one page; with includeFilters also the filter definitions (availableFilters). */
  private page(page: number, pageSize: number, filters: Record<string, string>, includeFilters: boolean): Observable<ServerListPage<HolidayItem>> {
    return this.http
      .call<unknown>(API_ENDPOINTS.HOLIDAYS.LIST, { params: holidayListParams(page, pageSize, filters, includeFilters), flags: { skipCache: true } })
      .pipe(
        map(res => {
          const info = pageInfo(res, page, pageSize);
          const offset = (info.page - 1) * info.pageSize;
          return {
            items: pagedItems(res).items.map((raw, i) => toHolidayItem(raw, offset + i)),
            totalCount: info.totalCount,
            page: info.page,
            pageSize: info.pageSize,
            ...(includeFilters ? { filters: (toModuleFilters(res) ?? []) as MasterFilterConfig[] } : {})
          };
        })
      );
  }
}
