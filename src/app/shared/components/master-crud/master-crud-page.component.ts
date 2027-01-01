import { PopupService } from '../../ui/popup/services/popup.service';
import {
  Component,
  Input,
  OnChanges,
  OnInit,
  SimpleChanges,
  AfterViewInit,
  ViewChild,
  TemplateRef,
  ChangeDetectorRef,
  DestroyRef,
  signal,
  computed,
  effect,
  untracked,
  inject,
  ChangeDetectionStrategy
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { setQueryParam, watchQueryParam } from '../../utils/query-param-sync.util';
import { Observable, catchError, combineLatest, debounceTime, distinctUntilChanged, filter, finalize, map, of, skip, switchMap } from 'rxjs';

import { PageHeaderComponent } from '../page-header/page-header.component';
import { TableComponent } from '../table/table.component';
import { TableColumn } from '../table/table.types';
import { ActionModalComponent } from '../action-modal/action-modal.component';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { DropdownComponent, DropdownOption } from '../dropdown/dropdown.component';
import { InputDirective } from '../form-controls/input/input.directive';
import { DateInputComponent } from '../form-controls/date-input/date-input.component';
import { SwitchComponent } from '../switch/switch.component';
import { PageShellComponent } from '../../templates/page-shell/page-shell.component';
import { MasterFilterBarComponent, StatusFilterOption } from '../master-filter-bar/master-filter-bar.component';
import { ListViewToolsComponent } from '../list-view-tools/list-view-tools.component';
import { AUDIT_ACTOR_SEARCH, AUDIT_LOG_TABLE, AuditField, DateRange, EMPTY_DATE_RANGE, auditAwareColumns, auditFieldsIn, dateRangeQuery, filterByDateRange, isDateRangeActive, visibleColumns, withAuditColumns } from '../../utils/list-view.util';
import { DataEngineService, ResourceRepository } from '../../../core/services/data-engine.service';
import { TableAccessService } from '../../../core/permissions/table-access.service';
import { HttpService } from '../../../core/http/http.service';
import { ApiActionName, actionEndpoint, actionOf, actionsOf, recordActionsOf } from '../../../core/http/api-actions';
import { MasterAddForm, MasterCrudConfig, MasterFieldConfig, MasterFilterConfig, ServerListPage } from './master-crud.types';
import { masterFieldError } from './master-field-validation.util';
import { formatExtensionList, isExtensionListField } from '../../utils/field-validation.util';
import { detailBulletList, fileNameOf, formatDetailValue, humanizeKey, isMasterFieldEdited, recordFileUrls, recordFormValues, snapshotFormValues } from './master-view.util';
import { FormFileUploadComponent } from '../form-controls/form-file-upload/form-file-upload.component';
import type { FileDoc } from '../../../features/registration/models/otr-form.model';
import { LoaderComponent } from '../loader/loader.component';
import { SubPageComponent, shouldOpenAsPage } from '../sub-page/sub-page.component';
import { DetailFieldComponent } from '../sub-page/detail-field.component';

/** `formLoadingFor` value while the Add form is being read (record ids are never this). */
const ADD_FORM = '\u0000add';

/**
 * Generic master data CRUD page.
 *
 * Every "<Something> Master" admin screen (sector, designation, permission,
 * scheme, course, district/block, EOI category, user role...) is 90% identical:
 * a searchable table backed by DataEngineService, an Active/Inactive toggle,
 * and an add/edit modal with a handful of fields.
 *
 * Instead of duplicating that scaffolding per screen, each screen now supplies
 * a `MasterCrudConfig<T>` describing its columns/fields/validation, and this
 * component renders the whole page from that config.
 */
@Component({
  selector: 'app-master-crud-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    PageHeaderComponent,
    TableComponent,
    ListViewToolsComponent,
    ActionModalComponent,
    ButtonComponent,
    IconComponent,
    DropdownComponent,
    InputDirective,
    DateInputComponent,
    PageShellComponent,
    SwitchComponent,
    MasterFilterBarComponent,
    FormFileUploadComponent,
    LoaderComponent,
    SubPageComponent,
    DetailFieldComponent
  ],
  template: `
    <app-page-shell>

      @if (useScreenForView() && showViewModal() && selectedViewItem(); as viewItem) {
        <!-- In-Screen View Details View -->
        <app-sub-page
          [wrapped]="false"
          [title]="config.entityLabel + ' Details'"
          [backLabel]="'Back to ' + config.title"
          (back)="closeViewModal()"
        >
          @if (!viewLoading() && viewHeaderActionsTemplate(); as headerActions) {
            <ng-container headerActions *ngTemplateOutlet="headerActions; context: { $implicit: viewItem }" />
          }
          @if (!viewLoading() && canEditItem(viewItem)) {
            <button
              headerActions
              appButton
              size="sm"
              type="button"
              [loading]="isFormLoading(viewItem.id)"
              (click)="openEditFromView()"
              class="inline-flex items-center gap-1.5"
            >
              <app-icon name="edit" size="sm" />
              <span>Edit {{ config.entityLabel }}</span>
            </button>
          }

          @if (viewLoading()) {
            <app-loader variant="content" [text]="'Loading ' + config.entityLabel.toLowerCase() + ' details'" />
          } @else {
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-5">
              <!-- 1. Compact scalar / tag / URL fields first so 3-column rows fill evenly -->
              @for (col of viewableColumns(); track col.key) {
                @if (!bulletItems(col.key, viewItem) && !isLongText(col, viewItem)) {
                  @if (isTagArray(col.key, viewItem)) {
                    <app-detail-field [label]="col.label">
                      <div class="flex flex-wrap gap-1.5 mt-0.5">
                        @for (tag of viewItem[col.key]; track tag) {
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-normal bg-[#FCF8FA] text-[#7C0E44] border border-[#EADCE2]">
                            {{ tag }}
                          </span>
                        }
                      </div>
                    </app-detail-field>
                  } @else if (isUrlValue(col, viewItem)) {
                    <app-detail-field [label]="col.label">
                      <a
                        [href]="resolveUrlValue(col, viewItem)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-sm font-normal text-brand underline hover:opacity-80 break-all leading-relaxed cursor-pointer"
                      >
                        {{ formatViewValue(col, viewItem) }}
                      </a>
                    </app-detail-field>
                  } @else {
                    <app-detail-field [label]="col.label" [value]="formatViewValue(col, viewItem)" [span]="1" />
                  }
                }
              }

              <!-- 2. Status sits alongside the compact top fields before full-width sections -->
              @if (config.hasStatus) {
                <app-detail-field label="Status">
                  <span
                    class="inline-flex items-center justify-center w-fit px-3 py-0.5 rounded-full text-xs font-semibold border select-none mt-0.5"
                    [ngClass]="viewItem.status === 'Inactive' ? 'bg-[#DC2626] text-white border-[#B91C1C]' : 'bg-[#16A34A] text-white border-[#15803D]'"
                  >
                    {{ viewItem.status === 'Inactive' ? 'Inactive' : 'Active' }}
                  </span>
                </app-detail-field>
              }

              <!-- 3. Full-width long text fields (e.g. Description) -->
              @for (col of viewableColumns(); track col.key) {
                @if (!bulletItems(col.key, viewItem) && isLongText(col, viewItem)) {
                  @if (isUrlValue(col, viewItem)) {
                    <app-detail-field [label]="col.label" [span]="3">
                      <a
                        [href]="resolveUrlValue(col, viewItem)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-sm font-normal text-brand underline hover:opacity-80 break-all leading-relaxed cursor-pointer"
                      >
                        {{ formatViewValue(col, viewItem) }}
                      </a>
                    </app-detail-field>
                  } @else {
                    <app-detail-field [label]="col.label" [value]="formatViewValue(col, viewItem)" [span]="3" />
                  }
                }
              }

              <!-- 4. Full-width collapsible list fields (e.g. Permissions) -->
              @for (col of viewableColumns(); track col.key) {
                @if (bulletItems(col.key, viewItem); as bullets) {
                  @let isOpen = isBulletListOpen(col.key);
                  <app-detail-field [label]="col.label" [span]="3">
                    <div class="mt-1 rounded-[10px] border border-[#EADCE2] bg-white overflow-hidden">
                      <!-- ui-guard-allow: raw-button - collapsible detail list header -->
                      <button
                        type="button"
                        (click)="toggleBulletList(col.key)"
                        class="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#FCF8FA] hover:bg-[#F8EDF1] text-left transition-colors border-0 cursor-pointer"
                        [attr.aria-expanded]="isOpen"
                      >
                        <div class="flex items-center gap-2">
                          <span class="text-xs font-semibold text-[#7C0E44]">
                            {{ isOpen ? 'Hide ' + col.label : 'View ' + col.label }}
                          </span>
                          <span class="inline-flex items-center rounded-full border border-[#EADCE2] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#7C0E44] tabular-nums">
                            {{ bullets.length }}
                          </span>
                        </div>
                        <app-icon [name]="isOpen ? 'chevron-up' : 'chevron-down'" size="sm" class="text-[#7C0E44] shrink-0" />
                      </button>
                      @if (isOpen) {
                        <div class="p-3.5 border-t border-[#EADCE2] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          @for (entry of bullets; track $index) {
                            <div class="flex items-center gap-2 rounded-md border border-[#EADCE2] bg-[#FCF8FA] px-2.5 py-1.5 text-xs text-[#25212A]">
                              <span class="w-1.5 h-1.5 rounded-full bg-[#7C0E44] shrink-0"></span>
                              <span class="truncate" [title]="entry">{{ entry }}</span>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  </app-detail-field>
                }
              }
            </div>
            @if (viewExtraTemplate(); as extra) {
              <div class="mt-6">
                <ng-container *ngTemplateOutlet="extra; context: { $implicit: viewItem }" />
              </div>
            }
          }
        </app-sub-page>
      } @else if (useScreenForForm() && showModal()) {
        <!-- In-Screen Add / Edit Form View -->
        <app-sub-page
          [wrapped]="false"
          [title]="formTitle()"
          [backLabel]="'Back to ' + config.title"
          (back)="closeModal()"
        >
          <ng-container *ngTemplateOutlet="formFieldsTemplate" />

          <button
            pageFooter
            appButton
            variant="outline"
            size="md"
            type="button"
            (click)="closeModal()"
          >
            {{ modalSecondaryLabel() || 'Cancel' }}
          </button>
          <span
            pageFooter
            class="inline-flex"
            [class.cursor-not-allowed]="!hasFormChanges() || saving()"
            [attr.title]="!hasFormChanges() ? 'Make changes first' : null"
          >
            <button
              appButton
              size="md"
              type="button"
              [disabled]="!hasFormChanges()"
              [loading]="saving()"
              (click)="submit()"
            >
              <span>{{ editingId() ? modalPrimaryLabel() : (config.primaryActionLabel || 'Save ' + config.entityLabel) }}</span>
            </button>
          </span>
          @if (saveAndViewLabel()) {
            <span
              pageFooter
              class="inline-flex"
              [class.cursor-not-allowed]="!hasFormChanges() || saving()"
              [attr.title]="!hasFormChanges() ? 'Make changes first' : null"
            >
              <button
                appButton
                variant="outline"
                size="md"
                type="button"
                [disabled]="!hasFormChanges() || saving()"
                [loading]="saving() && savingThenView()"
                (click)="submit(true)"
              >
                <span>{{ saveAndViewLabel() }}</span>
              </button>
            </span>
          }
        </app-sub-page>
      } @else {
        <!-- Table List View -->
        <!-- Page Header -->
        <app-page-header
          [title]="config.title"
          [subtitle]="config.subtitle"
          [breadcrumbs]="config.breadcrumbs || [{ label: 'Home', url: '/' }, { label: config.title }]"
        >
          <!-- Add Button: only with a POST permission on the table (GET /auth/permissions) -->
          @if (canAdd()) {
            <button
              appButton
              size="sm"
              type="button"
              (click)="openAddModal()"
              [loading]="isFormLoading(addFormId)"
              [disabled]="addFormLoading()"
              class="shrink-0"
            >
              <app-icon name="plus" size="sm" />
              <span>Add {{ config.entityLabel }}</span>
            </button>
          }
        </app-page-header>

        <!-- Optional row between the header and the filters, e.g. tabs of a screen with two masters -->
        <ng-content select="[masterCrudTabs]" />

        <!-- Unified Master Filter & Search Bar -->
        <!-- Server-side list (config.serverList): only the filters the backend returned, no search / status of its own -->
        @if (!isServer() || serverFilters().length > 0) {
          <app-master-filter-bar
            [(searchQuery)]="searchQuery"
            [searchFieldOptions]="searchFieldOptions()"
            [searchField]="searchField()"
            (searchFieldChange)="onSearchFieldChange($event)"
            [showSearch]="!isServer()"
            [searchPlaceholder]="config.searchPlaceholder || 'Search ' + config.entityLabel.toLowerCase() + '...'"
            [(status)]="statusFilter"
            [showStatusFilter]="!isServer() && !!(config.hasStatus && !config.hideStatusFilter)"
            [statusOptions]="statusFilterOptions()"
            [filters]="isServer() ? serverFilters() : (config.filters || [])"
            [(filterValues)]="filterValues"
            [totalCount]="isServer() ? serverTotal() : items().length"
            [filteredCount]="isServer() ? serverTotal() : filteredItems().length"
            [itemUnit]="config.itemUnit"
            (resetFilters)="resetFilters()"
          >
            <!-- Created / Updated date range (client-side lists) and the optional-columns picker -->
            <app-list-view-tools
              [columns]="availableColumns()"
              [(shown)]="shownColumns"
              [(dateRange)]="dateRange"
              [showDateFilter]="showDateFilter()"
              [storageKey]="'master:' + config.dataKey"
            />
          </app-master-filter-bar>
        }

        <!-- Master Table -->
        <app-table
          [rowClass]="getRowClass"
          [columns]="displayColumns()"
          [data]="isServer() ? items() : filteredItems()"
          [loading]="loading()"
          [pagination]="true"
          [pageSize]="isServer() ? serverPageSize() : 10"
          [totalItems]="isServer() ? serverTotal() : null"
          [page]="isServer() ? serverPage() : null"
          (pageChange)="onServerPage($event)"
          [itemUnit]="config.itemUnit"
          [customTemplates]="customTemplates()"
        >
        </app-table>

        @if (!useScreenForView()) {
          <!-- View Details Modal (wait until detail load completes so it never flashes before switching to full-screen) -->
          <app-action-modal
            [isOpen]="showViewModal() && !viewLoading()"
            [showCloseButton]="true"
            [closeOnBackdrop]="true"
            [showAccentBar]="false"
            [primaryLabel]="viewEditLabel()"
            [primaryLoading]="!!selectedViewItem() && isFormLoading(selectedViewItem().id)"
            secondaryLabel=""
            [maxWidthClass]="config.viewModalWidthClass || (config.modalWidthClass ? 'max-w-[620px]' : 'max-w-[540px]')"
            (primaryAction)="openEditFromView()"
            (secondaryAction)="closeViewModal()"
            (close)="closeViewModal()"
          >
            <h2 class="text-brand-dark pb-2.5 border-b border-slate-100" style="font-size: 18px; font-weight: 800; line-height: 24px; letter-spacing: -0.01em;">
              {{ config.entityLabel }} Details
            </h2>

            @if (viewLoading()) {
              <div class="mt-3">
                <app-loader variant="content" skeleton="text" [items]="viewableColumns().length || 6" [text]="'Loading ' + config.entityLabel.toLowerCase() + ' details'" />
              </div>
            } @else if (selectedViewItem(); as viewItem) {
              <div class="mt-2.5 font-sans text-xs divide-y divide-slate-100">
                @for (col of viewableColumns(); track col.key) {
                  @if (!isTagArray(col.key, viewItem) && bulletItems(col.key, viewItem); as bullets) {
                    <div class="py-1.5 flex flex-col gap-1 text-xs first:pt-0">
                      <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        {{ col.label }}
                      </span>
                      <ul class="pl-4 list-disc space-y-0.5 text-xs font-semibold text-slate-800 leading-relaxed">
                        @for (entry of bullets; track $index) {
                          <li>{{ entry }}</li>
                        }
                      </ul>
                    </div>
                  } @else if (isLongText(col, viewItem)) {
                    <div class="py-1.5 flex flex-col gap-0.5 text-xs first:pt-0">
                      <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        {{ col.label }}
                      </span>
                      @if (isUrlValue(col, viewItem)) {
                        <a
                          [href]="resolveUrlValue(col, viewItem)"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="text-xs font-semibold text-brand underline hover:opacity-80 break-all leading-relaxed cursor-pointer"
                        >
                          {{ formatViewValue(col, viewItem) }}
                        </a>
                      } @else {
                        <span class="text-xs font-semibold text-slate-800 break-words leading-relaxed">
                          {{ formatViewValue(col, viewItem) }}
                        </span>
                      }
                    </div>
                  } @else {
                    <div class="py-1.5 flex items-center justify-between gap-4 text-xs first:pt-0">
                      <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider shrink-0 max-w-[55%]">
                        {{ col.label }}
                      </span>
                      @if (isTagArray(col.key, viewItem)) {
                        <div class="flex flex-wrap justify-end gap-1.5 max-w-[45%]">
                          @for (tag of viewItem[col.key]; track tag) {
                            <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-sky-50 text-brand border border-sky-200">
                              {{ tag }}
                            </span>
                          }
                        </div>
                      } @else {
                        <span class="text-xs sm:text-[13px] font-semibold text-slate-800 text-right break-words max-w-[45%]">
                          {{ formatViewValue(col, viewItem) }}
                        </span>
                      }
                    </div>
                  }
                }

                <div class="py-1.5 flex items-center justify-between gap-4 text-xs last:pb-0">
                  <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</span>
                  <span
                    class="inline-flex items-center justify-center px-3 py-0.5 rounded-full text-xs font-semibold border select-none"
                    [ngClass]="viewItem.status === 'Inactive' ? 'bg-[#DC2626] text-white border-[#B91C1C]' : 'bg-[#16A34A] text-white border-[#15803D]'"
                  >
                    {{ viewItem.status === 'Inactive' ? 'Inactive' : 'Active' }}
                  </span>
                </div>
              </div>
              @if (viewExtraTemplate(); as extra) {
                <div class="mt-4">
                  <ng-container *ngTemplateOutlet="extra; context: { $implicit: viewItem }" />
                </div>
              }
            }
          </app-action-modal>
        }
      }

      @if (!useScreenForForm()) {
        <!-- Add / Edit Modal (kept outside View/List branches so Edit from in-screen Details opens on top of Details) -->
        <app-action-modal
          [isOpen]="showModal()"
          [showCloseButton]="true"
          [closeOnBackdrop]="false"
          [reverseButtons]="true"
          [showAccentBar]="false"
          [primaryLabel]="modalPrimaryLabel()"
          [secondaryLabel]="modalSecondaryLabel()"
          [maxWidthClass]="config.modalWidthClass || 'max-w-[520px]'"
          [disablePrimary]="!hasFormChanges()"
          [primaryTitle]="!hasFormChanges() ? 'Make changes first' : ''"
          [primaryLoading]="saving() && !savingThenView()"
          [extraLabel]="saveAndViewLabel()"
          [extraLoading]="saving() && savingThenView()"
          (primaryAction)="submit()"
          (extraAction)="submit(true)"
          (secondaryAction)="closeModal()"
          (close)="closeModal()"
        >
          <h2 class="text-brand-dark" style="font-size: 18px; font-weight: 800; line-height: 24px; letter-spacing: -0.01em;">
            {{ formTitle() }}
          </h2>

          <div class="mt-4 font-sans text-[13px] space-y-4">
            <ng-container *ngTemplateOutlet="formFieldsTemplate" />
          </div>
        </app-action-modal>
      }

      <!-- Reusable templates at root level of page-shell so @ViewChild(..., { static: true }) always resolves -->
      <!-- Tag-list cell template (reused for any array-valued column, e.g. permissions) -->
      <ng-template #tagsTemplate let-item let-column="column">
        <div class="flex flex-wrap gap-1.5 py-1">
          @for (tag of item[column.key]; track tag) {
            <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-normal bg-sky-50 text-brand border border-sky-200">
              {{ tag }}
            </span>
          }
        </div>
      </ng-template>

      <!-- Status badge cell template -->
      <ng-template #statusTemplate let-item>
        <span
          class="inline-flex items-center justify-center px-3 py-0.5 rounded-full text-xs font-semibold border select-none whitespace-nowrap"
          [ngClass]="item.status === 'Inactive'
            ? 'bg-[#DC2626] text-white border-[#B91C1C]'
            : 'bg-[#16A34A] text-white border-[#15803D]'"
        >
          {{ item.status || 'Active' }}
        </span>
      </ng-template>

      <!-- Action cell template: View + Edit + Active/Inactive toggle -->
      <ng-template #actionTemplate let-item>
        <div class="flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap">
          @if (!config.hideViewAction && canViewItem(item)) {
            <!-- View Button -->
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              (click)="$event.stopPropagation(); openViewModal(item)"
              title="View Details"
              aria-label="View Details"
            >
              <app-icon name="eye" size="sm" />
            </button>

            @if (canEditItem(item) || canToggleStatusItem(item) || canDeleteItem(item)) {
              <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>
            }
          }

          <!-- Edit: driven by item.actions from API when present, else TableAccessService. -->
          @if (canEditItem(item)) {
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              [loading]="isFormLoading(item.id)"
              (click)="$event.stopPropagation(); openEditModal(item)"
              title="Edit"
              aria-label="Edit"
            >
              @if (!isFormLoading(item.id)) {
                <app-icon name="edit" size="sm" />
              }
            </button>
            @if (canToggleStatusItem(item) || canDeleteItem(item)) {
              <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>
            }
          }

          <!-- Active / Inactive switch: only when the record offers it (actions.status, else Edit permission) -->
          @if (canToggleStatusItem(item)) {
            <div
              class="inline-flex items-center"
              [title]="item.status === 'Inactive' ? 'Status: Inactive (Click to activate)' : 'Status: Active (Click to deactivate)'"
              (click)="$event.stopPropagation()"
            >
              <app-switch
                color="status"
                [checked]="item.status !== 'Inactive'"
                [label]="item.status === 'Inactive' ? 'Inactive' : 'Active'"
                [disabled]="isStatusSaving(item)"
                (toggled)="toggleStatus(item)"
              />
            </div>
          }

          <!-- Delete: driven by item.actions from API when present, else TableAccessService -->
          @if (canDeleteItem(item)) {
            @if (canToggleStatusItem(item)) {
              <div class="h-3.5 w-px bg-slate-200 shrink-0"></div>
            }
            <button
              appButton
              variant="ghost"
              size="sm"
              iconOnly
              type="button"
              [loading]="isDeleting(item)"
              (click)="$event.stopPropagation(); deleteItem(item)"
              title="Delete"
              aria-label="Delete"
            >
              @if (!isDeleting(item)) {
                <app-icon name="trash" size="sm" />
              }
            </button>
          }
        </div>
      </ng-template>

      <!-- Shared Form Fields Template -->
      <ng-template #formFieldsTemplate>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          @for (field of formFields(); track field.key) {
            <div [ngClass]="colSpanClass(field)" class="relative">
              <!-- File upload and boolean rows draw their own inline labels -->
              @if (field.type !== 'file' && field.type !== 'boolean') {
                <label class="block font-medium mb-1" [class.text-slate-700]="!isFieldEdited(field)" [class.text-[#2459B3]]="isFieldEdited(field)">
                  {{ field.label }}@if (field.required) {<span class="text-rose-600 font-bold ml-0.5">*</span>}
                </label>
              }

              @switch (field.type) {
                @case ('boolean') {
                  <div class="flex items-center justify-between gap-3 rounded-lg border border-[#E2E4E8] bg-[#F8F9FA]/70 px-3.5 py-2.5">
                    <span class="text-[13px] font-medium" [class.text-[#25212A]]="!isFieldEdited(field)" [class.text-[#2459B3]]="isFieldEdited(field)">
                      {{ field.label }}@if (field.required) {<span class="text-rose-600 font-bold ml-0.5">*</span>}
                    </span>
                    <div class="flex items-center gap-2.5 shrink-0">
                      <span
                        class="text-xs font-semibold min-w-[24px] text-right"
                        [class.text-[#16803D]]="!!formData[field.key]"
                        [class.text-[#DC2626]]="!formData[field.key]"
                      >
                        {{ booleanLabel(field) }}
                      </span>
                      <app-switch
                        color="status"
                        [checked]="!!formData[field.key]"
                        [disabled]="isLocked(field)"
                        [label]="field.label"
                        (toggled)="formData[field.key] = $event"
                      />
                    </div>
                  </div>
                }
                @case ('date') {
                  <app-date-input
                    [disabled]="isLocked(field)"
                    [min]="field.minDate || null"
                    [max]="field.maxDate || null"
                    [(ngModel)]="formData[field.key]"
                    [invalid]="fieldInvalid(field)"
                    [ariaLabel]="field.label"
                    [edited]="isFieldEdited(field)"
                  />
                }
                @case ('url') {
                  <input
                    appInput
                    type="url"
                    inputmode="url"
                    [disabled]="isLocked(field)"
                    [attr.maxlength]="field.maxLength || null"
                    [placeholder]="field.placeholder || ''"
                    [(ngModel)]="formData[field.key]"
                    [invalid]="fieldInvalid(field)"
                    [class.is-edited]="isFieldEdited(field)"
                    class="w-full"
                  />
                }
                @case ('file') {
                  <app-form-file-upload
                    [label]="field.label"
                    [required]="!!field.required"
                    [accept]="(field.allowedExtensions || []).join(',')"
                    [maxSizeMb]="field.maxFileSizeMb || 25"
                    [fileDoc]="fileDocs[field.key] || null"
                    [serverUpload]="true"
                    [dropzoneStyle]="true"
                    [disabled]="isLocked(field)"
                    [error]="fieldInvalid(field) ? fieldErrorMessage(field) : undefined"
                    (fileSelected)="selectFile(field, $event)"
                    (removeRequested)="clearFile(field)"
                    (viewRequested)="viewFile(field)"
                  />
                }
                @case ('textarea') {
                  <textarea
                    appInput
                    [rows]="field.rows || 3"
                    [disabled]="isLocked(field)"
                    [attr.maxlength]="field.maxLength || null"
                    [placeholder]="field.placeholder || ''"
                    [(ngModel)]="formData[field.key]"
                    [invalid]="fieldInvalid(field)"
                    [class.is-edited]="isFieldEdited(field)"
                    class="w-full"
                  ></textarea>
                  @if (field.maxLength) {
                    <div class="text-xs text-slate-500 mt-1 text-right tabular-nums">
                      {{ (formData[field.key] || '').length }} / {{ field.maxLength }}
                    </div>
                  }
                }
                @case ('select') {
                  <app-dropdown
                    [overlay]="true"
                    [options]="resolveSelectOptions(field)"
                    [searchable]="true"
                    [(value)]="formData[field.key]"
                    [disabled]="isLocked(field)"
                    [placeholder]="field.placeholder || ('Select ' + field.label)"
                    [invalid]="fieldInvalid(field)"
                    [edited]="isFieldEdited(field)"
                  />
                }
                @case ('multiselect') {
                  <app-dropdown
                    multiple
                    [overlay]="true"
                    [options]="resolveSelectOptions(field)"
                    [searchable]="true"
                    [values]="valuesOf(field)"
                    [disabled]="isLocked(field)"
                    [placeholder]="field.placeholder || ('Select ' + field.label)"
                    [summary]="getMultiselectLabel(field)"
                    [invalid]="fieldInvalid(field)"
                    [edited]="isFieldEdited(field)"
                    [selectAllLabel]="field.key === 'schemes' ? 'All Schemes' : 'Select All'"
                    (optionToggled)="toggleMultiselectOption(field, $event)"
                    (selectAllToggled)="toggleAllMultiselect(field)"
                  />
                }
                @case ('number') {
                  <input
                    appInput
                    type="number"
                    [disabled]="isLocked(field)"
                    [min]="field.min ?? 0"
                    [max]="field.max ?? 9999999999"
                    [placeholder]="field.placeholder || ''"
                    [(ngModel)]="formData[field.key]"
                    (keydown)="onNumberKeyDown($event, field)"
                    (input)="onNumberInput($event, field)"
                    [invalid]="fieldInvalid(field)"
                    [class.is-edited]="isFieldEdited(field)"
                    class="w-full"
                  />
                }
                @case ('permissions') {
                  <div class="flex items-center gap-2">
                    <app-dropdown
                      class="flex-1"
                      [searchable]="true"
                      [options]="unselectedPermissions(field)"
                      [(value)]="pendingPermission"
                      placeholder="Select permission to add..."
                    />
                    <button
                      appButton
                      iconOnly
                      type="button"
                      (click)="addPermission(field)"
                      [disabled]="!pendingPermission"
                      class="shrink-0"
                      title="Add Permission"
                      aria-label="Add Permission"
                    >
                      <app-icon name="plus" />
                    </button>
                  </div>

                  @if ((formData[field.key] || []).length > 0) {
                    <div class="mt-3 flex flex-wrap gap-2 border border-slate-200 rounded-lg p-3 bg-slate-50 min-h-[50px] items-center">
                      @for (perm of formData[field.key]; track perm) {
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-field-border text-brand shadow-2xs select-none">
                          <span>{{ perm }}</span>
                          <button appButton variant="ghost" size="xs" iconOnly type="button" (click)="removePermission(field, perm)" aria-label="Remove" title="Remove">
                            <app-icon name="close" size="xs" />
                          </button>
                        </span>
                      }
                    </div>
                  }
                }
                @default {
                  <input
                    appInput
                    type="text"
                    [attr.maxlength]="field.maxLength || null"
                    [placeholder]="field.placeholder || ''"
                    [(ngModel)]="formData[field.key]"
                    (blur)="tidyTextField(field)"
                    [disabled]="isLocked(field)"
                    [invalid]="fieldInvalid(field)"
                    [class.is-edited]="isFieldEdited(field)"
                    [ngClass]="field.uppercase ? 'tabular-nums text-xs' : ''"
                    class="w-full"
                  />
                }
              }

              @if (field.type !== 'file' && fieldInvalid(field)) {
                <div class="text-xs text-red-500 mt-1 font-medium">{{ fieldErrorMessage(field) }}</div>
              } @else if (field.hint) {
                <div class="text-[11px] text-slate-500 mt-1">{{ field.hint }}</div>
              }
            </div>
          }
        </div>
      </ng-template>

    </app-page-shell>
  `
})
export class MasterCrudPageComponent<T extends { id: string; status?: string } = any> implements OnInit, OnChanges, AfterViewInit {
  @Input({ required: true }) config!: MasterCrudConfig<T>;

  // Table permissions from GET /auth/permissions (always true with mock sign-in).
  private readonly tableAccess = inject(TableAccessService);
  private readonly http = inject(HttpService, { optional: true });
  private readonly popup = inject(PopupService, { optional: true });
  /** Add: the POST permission, and (when the list response carries actions) its create action. */
  protected canAdd(): boolean {
    return this.can('POST') && this.config?.createAction !== null;
  }
  protected canEdit(): boolean {
    return this.can('PUT');
  }
  protected canDelete(): boolean {
    return !!this.config?.showDeleteAction && this.can('DELETE');
  }
  // A record that carries `actions` (core/http/api-actions) shows exactly the buttons the backend offers for it;
  // without them the table permissions decide, as before.
  protected canViewItem(item: unknown): boolean {
    const actions = actionsOf(item);
    return actions ? !!actions.view : true;
  }
  protected canEditItem(item: unknown): boolean {
    const actions = actionsOf(item);
    return actions ? !!actions.edit : this.canEdit();
  }
  /**
   * The Active / Inactive switch (shown inside Edit). With `actions`: only when the backend sends `status`.
   * Without: the screen's `hideStatusToggle` and the Edit permission, as before.
   */
  protected canToggleStatusItem(item: unknown): boolean {
    const actions = actionsOf(item);
    return actions ? !!actions.status : !this.config?.hideStatusToggle && this.canEdit();
  }
  protected canDeleteItem(item: unknown): boolean {
    const actions = actionsOf(item);
    return actions ? !!(this.config?.showDeleteAction && actions.delete) : this.canDelete();
  }
  /** Calls the record's own action (method and URL from the backend), or null when the record has no such action. */
  private callAction(item: unknown, name: ApiActionName, body?: unknown): Observable<unknown> | null {
    const action = actionOf(item, name);
    if (!action || !this.http) return null;
    const itemId = item && typeof item === 'object' ? (item as Record<string, unknown>)['id'] : undefined;
    const resolved = itemId !== undefined && itemId !== null
      ? { ...action, url: action.url.replace('{id}', encodeURIComponent(String(itemId))) }
      : action;
    return this.http.call<unknown>(actionEndpoint(resolved), body === undefined ? {} : { body });
  }
  private can(method: 'GET' | 'POST' | 'PUT' | 'DELETE'): boolean {
    const table = this.config?.permissionTable;
    return table ? this.tableAccess.can(table, method) : this.tableAccess.canDataKey(this.config?.dataKey, method);
  }

  private _extraTemplates?: Record<string, TemplateRef<unknown>>;

  @Input() set extraTemplates(val: Record<string, TemplateRef<unknown>> | undefined) {
    this._extraTemplates = val;
    this.rebuildTemplates();
  }
  get extraTemplates(): Record<string, TemplateRef<unknown>> | undefined {
    return this._extraTemplates;
  }

  @ViewChild('tagsTemplate', { static: true }) tagsTemplate!: TemplateRef<unknown>;
  @ViewChild('statusTemplate', { static: true }) statusTemplate!: TemplateRef<unknown>;
  @ViewChild('actionTemplate', { static: true }) actionTemplate!: TemplateRef<unknown>;
  @ViewChild('formFieldsTemplate', { static: true }) formFieldsTemplate!: TemplateRef<unknown>;

  private dataEngine = inject(DataEngineService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private router = inject(Router, { optional: true });
  private route = inject(ActivatedRoute, { optional: true });
  private repo!: ResourceRepository<T>;

  searchQuery = signal<string>('');
  /** "Search by": the one field the search box looks in; '' = every field in `config.searchFields`. */
  readonly searchField = signal<string>('');
  /**
   * The Search by choices: the screen's search fields, named like their columns, then Created By / Updated By
   * (SSO ID) for a role that may read the Audit Log, once the rows carry them.
   */
  readonly searchFieldOptions = computed(() => {
    const fields = (this.config?.searchFields ?? []).map(String);
    const labelOf = (key: string) =>
      [...(this.config.columns ?? []), ...(this.config.fields ?? [])].find(c => c.key === key)?.label ?? humanizeKey(key);
    const seen = this.seenAuditDates();
    const actors = this.canSeeAuditActors()
      ? AUDIT_ACTOR_SEARCH.filter(a => seen.has(a.value))
      : [];
    if (fields.length + actors.length < 2) return [];
    return [...fields.map(f => ({ value: f, label: labelOf(f) })), ...actors];
  });
  showModal = signal<boolean>(false);
  editingId = signal<string | null>(null);

  /** A field the backend marked read-only, or one set on Add only (`lockedOnEdit`) while editing: shown disabled. */
  isLocked(field: MasterFieldConfig): boolean {
    return !!field.readOnly || (!!field.lockedOnEdit && this.editingId() !== null);
  }
  submitted = signal<boolean>(false);
  loading = signal<boolean>(false);

  items = signal<T[]>([]);
  formData: Record<string, any> = {};
  pendingPermission = '';

  readonly statusFilter = signal<'ALL' | 'Active' | 'Inactive'>('ALL');
  readonly filterValues = signal<Record<string, string>>({});
  /** Created / Updated range (client-side lists), see app-list-view-tools. */
  readonly dateRange = signal<DateRange>(EMPTY_DATE_RANGE);
  /** Keys of the optional (`hideable`) columns the user chose to show. */
  readonly shownColumns = signal<string[]>([]);

  // ---- Server-side list (config.serverList) ----
  /** The filters the backend offered; null until the first response that carried them. */
  private readonly serverFilterDefs = signal<MasterFilterConfig[] | null>(null);
  readonly serverFilters = computed(() => this.serverFilterDefs() ?? []);
  readonly serverPage = signal(1);
  readonly serverTotal = signal(0);
  /** Filter or date range changes (typing in a text filter) fetch page 1 once the user pauses. */
  private readonly filterChanges$ = combineLatest([toObservable(this.filterValues), toObservable(this.dateRange)]);

  isServer(): boolean {
    return !!this.config?.serverList;
  }

  serverPageSize(): number {
    return this.config?.serverPageSize ?? 10;
  }

  onServerPage(page: number): void {
    if (this.isServer()) this.fetchServerPage(page);
  }

  /** Values to send: non-empty ones only, plus the date range when the backend filters by date. */
  private serverFilterValues(): Record<string, string> {
    const values = Object.fromEntries(Object.entries(this.filterValues()).filter(([, v]) => v !== '' && v != null));
    return this.isServer() && this.config?.serverDateFilter ? { ...values, ...dateRangeQuery(this.dateRange()) } : values;
  }

  private initialUsed = false;
  private loadSeq = 0;

  private showServerPage(result: ServerListPage<T>): void {
    if (result.filters && this.serverFilterDefs() === null) this.serverFilterDefs.set(result.filters);
    const start = (result.page - 1) * result.pageSize;
    this.items.set(result.items.map((it: any, i) => ({ ...it, sNo: start + i + 1 })));
    this.serverTotal.set(result.totalCount);
    this.serverPage.set(result.page);
    this.openPendingView();
  }

  /** `config.viewExtra`: content shown under the record's details in View. */
  protected viewExtraTemplate(): TemplateRef<{ $implicit: T }> | null {
    return this.config?.viewExtra?.() ?? null;
  }

  /** `config.viewHeaderActions`: extra action buttons shown to the left of Edit in the in-screen View header. */
  protected viewHeaderActionsTemplate(): TemplateRef<{ $implicit: T }> | null {
    return this.config?.viewHeaderActions?.() ?? null;
  }

  private fetchServerPage(page: number): void {
    const list = this.config.serverList;
    if (!list) return;
    const seq = ++this.loadSeq;
    // The first page the screen already loaded (with the filters) is shown as it is.
    const initial = this.config.serverInitial;
    if (initial && !this.initialUsed) {
      this.initialUsed = true;
      this.showServerPage(initial);
      return;
    }
    this.loading.set(true);
    list({
      page,
      pageSize: this.serverPageSize(),
      filters: this.serverFilterValues(),
      // Filter definitions only while the page has none: never on a next page or a filter change.
      includeFilters: this.serverFilterDefs() === null
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          if (seq !== this.loadSeq) return;
          this.showServerPage(result);
          this.loading.set(false);
        },
        error: () => {
          if (seq === this.loadSeq) this.loading.set(false);
        }
      });
  }

  readonly activeCount = computed(() => {
    return this.items().filter((it: any) => it.status !== 'Inactive').length;
  });

  readonly inactiveCount = computed(() => {
    return this.items().filter((it: any) => it.status === 'Inactive').length;
  });

  readonly statusFilterOptions = computed<StatusFilterOption[]>(() => [
    { value: 'ALL', label: 'All' },
    { value: 'Active', label: 'Active' },
    { value: 'Inactive', label: 'Inactive' }
  ]);

  readonly isFilterActive = computed(() => {
    if (this.statusFilter() !== 'ALL') return true;
    const fv = this.filterValues();
    return Object.values(fv).some(v => !!v);
  });

  setStatusFilter(status: 'ALL' | 'Active' | 'Inactive'): void {
    this.statusFilter.set(status);
    if (!this.isServer()) this.load();
  }

  setFilterValue(key: string, value: string): void {
    this.filterValues.update(prev => ({ ...prev, [key]: value }));
    if (!this.isServer()) this.load();
  }

  resetFilters(): void {
    this.statusFilter.set('ALL');
    this.filterValues.set({});
    this.dateRange.set(EMPTY_DATE_RANGE);
    this.searchQuery.set('');
    this.searchField.set('');
    if (!this.isServer()) this.load();
  }

  resolveFilterOptions(filter: { options: string[] | (() => string[]) }): string[] {
    if (!filter.options) return [];
    return typeof filter.options === 'function' ? filter.options() : filter.options;
  }

  readonly filteredItems = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const status = this.statusFilter();
    const fv = this.filterValues();
    let list = this.items();

    // 1. Status Filter
    if (status !== 'ALL') {
      list = list.filter((item: any) => {
        if (status === 'Inactive') return item.status === 'Inactive';
        return item.status !== 'Inactive';
      });
    }

    // 2. Custom Dropdown Filters
    const activeFilters = Object.entries(fv).filter(([_, val]) => !!val);
    if (activeFilters.length > 0) {
      list = list.filter((item: any) => {
        return activeFilters.every(([key, val]) => {
          const itemVal = item[key];
          if (Array.isArray(itemVal)) {
            return itemVal.some((v: any) => String(v).trim().toLowerCase() === val.trim().toLowerCase());
          }
          if (typeof itemVal === 'string' && itemVal.includes(',')) {
            const parts = itemVal.split(',').map((s: string) => s.trim().toLowerCase());
            return parts.includes(val.trim().toLowerCase());
          }
          return String(itemVal ?? '').trim().toLowerCase() === val.trim().toLowerCase();
        });
      });
    }

    // 3. Search query: in the chosen "Search by" field, or in every search field
    if (q) {
      const field = this.searchField();
      const chosen = !!field && (this.config.searchFields.includes(field as never) || this.searchFieldOptions().some(o => o.value === field));
      const fields: string[] = chosen ? [field] : this.config.searchFields;
      list = list.filter((item: any) => fields.some(f => String(item[f] ?? '').toLowerCase().includes(q)));
    }

    // 4. Created / Updated date range
    return filterByDateRange(list, this.dateRange());
  });

  tableColumns = signal<TableColumn<T>[]>([]);
  /**
   * The audit fields (dates, Created By / Updated By) the list has shown so far. Kept when a filter leaves no rows
   * (a date range on a server-paged list can return an empty page), so the filter, its Clear button and the
   * ticked columns stay on screen. A reload with new rows adds what they carry.
   */
  private readonly seenAuditDates = signal<ReadonlySet<AuditField>>(new Set());
  private readonly trackAuditDates = effect(() => {
    const rows = this.items();
    const seen = untracked(() => this.seenAuditDates());
    const found = auditFieldsIn(rows).filter(k => !seen.has(k));
    if (found.length) untracked(() => this.seenAuditDates.set(new Set([...seen, ...found])));
  });
  /**
   * Created By / Updated By: only for a role that may read the Audit Log (the backend sends them only then too).
   * Follows the permissions as they reload, so a granted or revoked permission shows without a page reload.
   */
  readonly canSeeAuditActors = computed(() => this.tableAccess.loaded() && this.tableAccess.can(AUDIT_LOG_TABLE, 'GET'));
  /** The columns, without an audit column the list has never had a value for. */
  readonly availableColumns = computed(() =>
    auditAwareColumns(this.tableColumns(), this.seenAuditDates(), this.canSeeAuditActors())
  );
  /** The table's columns without the optional ones the user has not ticked in "Columns". */
  readonly displayColumns = computed(() => visibleColumns(this.availableColumns(), this.shownColumns()));
  /** The date range filter: client-side lists whose rows carry a creation date. */
  readonly showDateFilter = computed(
    () =>
      (!this.isServer() || !!this.config?.serverDateFilter) &&
      this.config?.auditColumns !== false &&
      (this.seenAuditDates().has('createdAt') || isDateRangeActive(this.dateRange()))
  );
  customTemplates = signal<Record<string, TemplateRef<unknown>>>({});

  ngOnInit(): void {
    this.initFromConfig();
    // A changed filter value asks the backend for page 1 (with the filter definitions it already has).
    this.filterChanges$
      .pipe(
        skip(1),
        debounceTime(400),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        filter(() => this.isServer()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.fetchServerPage(1));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.loadSeq++;
      this.initialUsed = false;
      this.serverFilterDefs.set(null);
      this.serverPage.set(1);
      this.serverTotal.set(0);
      this.filterValues.set({});
      this.dateRange.set(EMPTY_DATE_RANGE);
      this.seenAuditDates.set(new Set());
      this.searchQuery.set('');
      this.searchField.set('');
      this.statusFilter.set('ALL');
      this.initFromConfig();
    }
  }

  private initFromConfig(): void {
    const normalize = this.config.normalizer;
    let index = 0;
    this.repo = this.config.repository ?? this.dataEngine.for<T>(this.config.dataKey, {
      idKey: 'id',
      normalizer: normalize ? (raw: unknown) => normalize(raw, index++) : undefined
    });
    this.buildColumns();
    this.rebuildTemplates();
    watchQueryParam(this.route, 'view', this.destroyRef, viewId => this.syncViewFromQuery(viewId));
    watchQueryParam(this.route, 'form', this.destroyRef, formParam => this.syncFormFromQuery(formParam));
    this.load();
  }

  ngAfterViewInit(): void {
    this.rebuildTemplates();
  }

  private rebuildTemplates(): void {
    const templates: Record<string, TemplateRef<unknown>> = {
      ...(this.statusTemplate ? { status: this.statusTemplate } : {}),
      ...(this.actionTemplate ? { action: this.actionTemplate } : {}),
      ...(this._extraTemplates || {}),
      ...(this.config?.customTemplates || {})
    };
    for (const key of this.config?.tagsColumns || []) {
      if (this.tagsTemplate) {
        templates[key] = this.tagsTemplate;
      }
    }
    this.customTemplates.set(templates);
    this.cdr.markForCheck();
  }

  private buildColumns(items?: T[]): void {
    const sample = items && items.length > 0 ? (items[0] as Record<string, unknown>) : null;
    // Created At / Updated At (hidden until ticked in "Columns") unless the screen turned them off.
    const configured = this.config.auditColumns === false ? [...this.config.columns] : withAuditColumns(this.config.columns);
    const baseCols = sample
      ? configured.filter(c => {
          if (c.key === 'sNo' || c.key === '$index' || c.key === 'status' || c.key === 'action') return true;
          const topKey = c.key.split('.')[0];
          return Object.prototype.hasOwnProperty.call(sample, c.key) || Object.prototype.hasOwnProperty.call(sample, topKey);
        })
      : configured;
    const cols = [...baseCols];
    const actionWidth = this.config.actionColumnWidth || (this.config.hideViewAction ? 'w-36 min-w-[145px]' : 'w-44 min-w-[175px]');
    cols.push({ key: 'action', label: 'Action', align: 'center', type: 'custom', width: actionWidth });
    this.tableColumns.set(cols);
  }

  /** The request body for the API: the config's converter when it has one. */
  private apiBody(payload: Partial<T>, current: T | null): Partial<T> {
    const convert = this.config.toApiPayload;
    return convert ? (convert(payload, current) as Partial<T>) : payload;
  }

  load(): void {
    if (!this.config.repository && this.tableAccess.loaded() && !this.can('GET')) {
      this.items.set([]);
      return;
    }
    // Server-side list: reload the page being shown (after a save or delete).
    if (this.isServer()) return this.fetchServerPage(this.serverPage());
    this.loading.set(true);
    const afterLoad = this.config.afterLoad;
    const params: Record<string, unknown> = {
      filter: true,
      ...this.serverFilterValues()
    };
    const q = this.searchQuery().trim();
    // The backend's search looks in its own fields; a "Search by" field is matched on the screen over the full list.
    if (q && !this.searchField()) params['search'] = q;
    if (this.statusFilter() !== 'ALL') params['status'] = this.statusFilter();

    const seq = ++this.loadSeq;
    this.repo.getAll(params).pipe(
      switchMap((list: T[]) => (afterLoad ? afterLoad(list) : of(list))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: (list: T[]) => {
        if (seq !== this.loadSeq) return;
        // Row numbers follow the list order, whatever the normalizer counted before.
        this.items.set(this.config.normalizer ? list.map((it: any, i) => ({ ...it, sNo: i + 1 })) : list);
        this.loading.set(false);
        this.openPendingView();
      },
      error: () => {
        if (seq === this.loadSeq) this.loading.set(false);
        this.openPendingView();
      }
    });
  }

  /** A new "Search by" field: reload, so a field the backend's own search skips is matched over every record. */
  onSearchFieldChange(field: string): void {
    if (field === this.searchField()) return;
    this.searchField.set(field);
    if (!this.isServer() && this.searchQuery().trim()) this.load();
  }

  onSearchChange(val: string): void {
    this.searchQuery.set(val);
    if (!this.isServer()) this.load();
  }

  onNumberKeyDown(event: KeyboardEvent, field: MasterFieldConfig): void {
    const min = field.min ?? 0;
    if (min >= 0 && (event.key === '-' || event.key === '+' || event.key === 'e' || event.key === 'E')) {
      event.preventDefault();
      return;
    }
    const maxDigits = field.maxLength ?? 10;
    if (/^\d$/.test(event.key)) {
      const input = event.target as HTMLInputElement | null;
      const currentDigits = (input?.value ?? '').replace(/\D/g, '');
      const hasSelection = input && input.selectionStart !== null && input.selectionEnd !== null && input.selectionStart !== input.selectionEnd;
      if (!hasSelection && currentDigits.length >= maxDigits) {
        event.preventDefault();
      }
    }
  }

  onNumberInput(event: Event, field: MasterFieldConfig): void {
    const input = event.target as HTMLInputElement | null;
    if (!input) return;
    const maxDigits = field.maxLength ?? 10;
    const raw = input.value;
    const digitsOnly = raw.replace(/\D/g, '');
    if (digitsOnly.length > maxDigits) {
      const trimmed = digitsOnly.slice(0, maxDigits);
      input.value = trimmed;
      this.formData[field.key] = trimmed === '' ? null : Number(trimmed);
    }
  }

  colSpanClass(field: MasterFieldConfig): string {
    switch (field.colSpan) {
      case 1: return 'sm:col-span-1';
      case 2: return 'sm:col-span-2';
      default: return 'sm:col-span-3';
    }
  }

  resolveOptions(field: MasterFieldConfig): string[] {
    if (!field.options) return [];
    return typeof field.options === 'function' ? field.options() : field.options;
  }

  resolveSelectOptions(field: MasterFieldConfig): DropdownOption[] {
    return field.choices?.length ? field.choices : this.resolveOptions(field);
  }

  unselectedPermissions(field: MasterFieldConfig): string[] {
    const all = this.resolveOptions(field);
    const selected: string[] = this.formData[field.key] || [];
    return all.filter(p => !selected.includes(p));
  }

  addPermission(field: MasterFieldConfig): void {
    if (!this.pendingPermission) return;
    const current: string[] = this.formData[field.key] || [];
    if (!current.includes(this.pendingPermission)) {
      this.formData[field.key] = [...current, this.pendingPermission];
    }
    this.pendingPermission = '';
  }

  removePermission(field: MasterFieldConfig, perm: string): void {
    const current: string[] = this.formData[field.key] || [];
    this.formData[field.key] = current.filter(p => p !== perm);
  }

  readonly serverErrors = signal<Record<string, string>>({});

  /** The form the backend described (config.addForm / config.editForm), while adding or editing with it. */
  readonly backendForm = signal<MasterAddForm | null>(null);
  /** Add was clicked and the backend's form is being read. */
  readonly addFormLoading = signal(false);
  /** Selected files of 'file' fields, as the upload control shows them. */
  fileDocs: Record<string, FileDoc | null> = {};

  /** The fields of the open form: the backend's Add form when adding with one, else `config.fields`. */
  formFields(): MasterFieldConfig[] {
    return this.backendForm()?.fields ?? this.config.fields;
  }

  /** Open Add/Edit as a full page whenever the form has more than 6 fields (or screen mode is configured). */
  protected useScreenForForm(): boolean {
    return this.config?.displayMode === 'screen' || shouldOpenAsPage(this.formFields().length);
  }

  /** Open View as a full page whenever the detail view has more than 6 fields (or screen mode is configured). */
  protected readonly useScreenForView = computed(() => {
    const detailCount = this.viewableColumns().length + (this.config?.hasStatus ? 1 : 0);
    const formCount = (this.backendForm()?.fields ?? this.config?.fields ?? []).length;
    return (
      this.config?.displayMode === 'screen' ||
      shouldOpenAsPage(detailCount) ||
      (this.viewLoading() && shouldOpenAsPage(formCount))
    );
  });

  formTitle(): string {
    if (this.editingId()) return `Edit ${this.config.entityLabel}`;
    return this.backendForm()?.title || `Add New ${this.config.entityLabel}`;
  }

  protected modalPrimaryLabel(): string {
    if (this.editingId()) return this.config.editPrimaryActionLabel || 'Update';
    return this.config.primaryActionLabel || 'Save';
  }

  protected modalSecondaryLabel(): string {
    if (this.editingId()) return this.config.editSecondaryActionLabel || 'Discard';
    return '';
  }

  protected isFieldEdited(field: MasterFieldConfig): boolean {
    if (!this.editingId()) return false;
    return isMasterFieldEdited(field, this.formData[field.key], this.initialEditValues[field.key]);
  }

  protected hasFormChanges(): boolean {
    if (!this.editingId()) return true;
    return this.formFields().some(field => this.isFieldEdited(field));
  }

  booleanLabel(field: MasterFieldConfig): string {
    const on = !!this.formData[field.key];
    return /^(status|isactive|active)$/i.test(field.key) ? (on ? 'Active' : 'Inactive') : on ? 'Yes' : 'No';
  }

  selectFile(field: MasterFieldConfig, file: File): void {
    this.formData[field.key] = file;
    this.clearServerError(field);
    this.fileDocs = {
      ...this.fileDocs,
      [field.key]: {
        fileName: file.name,
        fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
        uploadDate: new Date().toLocaleDateString('en-GB'),
        status: 'uploaded'
      }
    };
  }

  clearFile(field: MasterFieldConfig): void {
    this.formData[field.key] = null;
    this.clearServerError(field);
    this.fileDocs = { ...this.fileDocs, [field.key]: null };
  }

  /** Opens the selected (not yet sent) file, or the record's current file, in a new tab. */
  viewFile(field: MasterFieldConfig): void {
    const file = this.formData[field.key];
    if (!(file instanceof File)) {
      // The same address View links to.
      const current = this.fileDocs[field.key]?.fileUrl;
      if (current) window.open(current, '_blank', 'noopener');
      return;
    }
    const url = URL.createObjectURL(file);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  private clearServerError(field: MasterFieldConfig): void {
    if (!this.serverErrors()[field.key]) return;
    const { [field.key]: _, ...rest } = this.serverErrors();
    this.serverErrors.set(rest);
  }

  /** The field's error: the backend's message for it, else the first rule (master-field-validation) it breaks. */
  private fieldError(field: MasterFieldConfig): string | null {
    return this.serverErrors()[field.key] || masterFieldError(field, this.formData[field.key], this.submitted());
  }

  fieldInvalid(field: MasterFieldConfig): boolean {
    return !!this.fieldError(field);
  }

  fieldErrorMessage(field: MasterFieldConfig): string {
    return this.fieldError(field) ?? '';
  }

  /**
   * Ticked values handed to each multiselect dropdown. It is the stored selection plus 'ALL' while every
   * applicable option is ticked, and is rebuilt (new array) only when the selection changes.
   */
  multiselectValues: Record<string, string[]> = {};

  private readonly noValues: string[] = [];

  /** Ticked values of one multiselect; the form is empty until the modal is opened, so fall back to a stable empty list. */
  valuesOf(field: MasterFieldConfig): string[] {
    return this.multiselectValues[field.key] ?? this.noValues;
  }

  private syncMultiselectValues(field: MasterFieldConfig): void {
    const selected: string[] = this.formData[field.key] || [];
    const allApplicable = this.resolveOptions(field).filter(
      (o) => o !== 'ALL' && o.toLowerCase() !== 'na'
    );
    const allTicked = allApplicable.length > 0 && allApplicable.every((o) => selected.includes(o));
    this.multiselectValues[field.key] = allTicked ? [...selected, 'ALL'] : [...selected];
  }

  private syncAllMultiselectValues(): void {
    this.multiselectValues = {};
    for (const f of this.formFields()) {
      if (f.type === 'multiselect') this.syncMultiselectValues(f);
    }
  }

  toggleMultiselectOption(field: MasterFieldConfig, opt: string): void {
    const current: string[] = Array.isArray(this.formData[field.key])
      ? [...this.formData[field.key]]
      : [];
    const allApplicable = this.resolveOptions(field).filter(
      (o) => o !== 'ALL' && o.toLowerCase() !== 'na'
    );

    if (opt === 'ALL') {
      const allSelected = allApplicable.every((o) => current.includes(o));
      if (allSelected) {
        // Deselect all applicable options, preserve 'na' if it was selected
        this.formData[field.key] = current.filter((o) => !allApplicable.includes(o));
      } else {
        // Select all applicable options (does NOT select 'na')
        const naSelected = current.filter((o) => o.toLowerCase() === 'na');
        this.formData[field.key] = [...allApplicable, ...naSelected];
      }
    } else {
      const index = current.indexOf(opt);
      if (index >= 0) {
        current.splice(index, 1);
      } else {
        current.push(opt);
      }
      this.formData[field.key] = current;
    }
    this.syncMultiselectValues(field);
  }

  toggleAllMultiselect(field: MasterFieldConfig): void {
    const current: string[] = Array.isArray(this.formData[field.key])
      ? [...this.formData[field.key]]
      : [];
    const allApplicable = this.resolveOptions(field).filter(
      (o) => o !== 'ALL' && o.toLowerCase() !== 'na'
    );
    const allSelected = allApplicable.length > 0 && allApplicable.every((o) => current.includes(o));
    if (allSelected) {
      this.formData[field.key] = current.filter((o) => !allApplicable.includes(o));
    } else {
      const naSelected = current.filter((o) => o.toLowerCase() === 'na');
      this.formData[field.key] = [...allApplicable, ...naSelected];
    }
    this.syncMultiselectValues(field);
  }

  getMultiselectLabel(field: MasterFieldConfig): string {
    const selected: string[] = this.formData[field.key] || [];
    if (!selected || selected.length === 0) {
      return field.placeholder || `Select ${field.label}`;
    }
    const allApplicable = this.resolveOptions(field).filter(
      (o) => o !== 'ALL' && o.toLowerCase() !== 'na'
    );
    const hasAllApplicable =
      allApplicable.length > 0 && allApplicable.every((o) => selected.includes(o));

    if (hasAllApplicable) {
      const hasNa = selected.some((o) => o.toLowerCase() === 'na');
      const allLabel = field.key === 'schemes' ? 'All Schemes' : 'ALL';
      return hasNa ? `${allLabel}, na` : allLabel;
    }
    return selected.join(', ');
  }

  /** Which button waits for the backend's form: ADD_FORM for Add, else the id of the record being edited. */
  readonly formLoadingFor = signal<string | null>(null);
  protected readonly addFormId = ADD_FORM;

  isFormLoading(id: string): boolean {
    return this.formLoadingFor() === id;
  }

  /**
   * Reads the backend's form with a loader on the button that asked for it, then opens it. Add reads
   * config.addForm; Edit reads the record's own form (config.editForm, with its read-only fields) and falls back
   * to config.addForm when the backend has none.
   */
  private loadBackendForm(forId: string, open: (form: MasterAddForm | null) => void): void {
    const addForm = this.config.addForm;
    if (this.addFormLoading() || !addForm) return;
    this.addFormLoading.set(true);
    this.formLoadingFor.set(forId);
    const done = () => {
      this.addFormLoading.set(false);
      this.formLoadingFor.set(null);
    };
    const editForm = this.config.editForm;
    const source$ = forId !== ADD_FORM && editForm
      ? editForm(forId).pipe(
          catchError(() => of(null)),
          switchMap(form => (form ? of(form) : addForm()))
        )
      : addForm();
    source$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: form => {
        done();
        open(form);
      },
      error: () => {
        done();
        open(null);
      }
    });
  }

  openAddModal(): void {
    if (!this.config.addForm) return this.showAddForm(null);
    // The backend describes the Add form (fields, rules, defaults): read it first.
    this.loadBackendForm(ADD_FORM, form => this.showAddForm(form));
  }

  private showAddForm(form: MasterAddForm | null): void {
    this.editingId.set(null);
    this.selectedEditItem = null;
    this.initialEditValues = {};
    this.submitted.set(false);
    this.serverErrors.set({});
    this.pendingPermission = '';
    this.fileDocs = {};
    this.backendForm.set(form);
    this.formData = form ? { ...form.defaults } : this.config.createDefaults();
    for (const f of this.formFields()) {
      if (f.type === 'multiselect' && !Array.isArray(this.formData[f.key])) {
        this.formData[f.key] = [];
      }
    }
    this.syncAllMultiselectValues();
    this.showModal.set(true);
    if (this.useScreenForForm()) setQueryParam(this.router, this.route, 'form', 'add');
  }

  /** The record being edited (from the row or from View, whose record carries the "view" response's fields). */
  private selectedEditItem: T | null = null;
  private initialEditValues: Record<string, unknown> = {};

  openEditModal(item: T): void {
    const viewAction = actionOf(item, 'view');
    const openWith = (merged: T) => {
      if (this.config.addForm && actionOf(merged, 'edit')) {
        this.loadBackendForm(merged.id, form => this.showEditForm(merged, form));
        return;
      }
      this.showEditForm(merged, null);
    };

    if (viewAction?.url && this.http) {
      const path = viewAction.url.startsWith('/api/') ? viewAction.url.slice(4) : viewAction.url;
      this.http
        .call<Record<string, unknown>>({ method: 'GET', url: path }, { flags: { skipErrorToast: true } })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: res => {
            const body = res && typeof res === 'object' && 'data' in res ? res['data'] : res;
            if (!body || typeof body !== 'object' || Array.isArray(body)) return openWith(item);
            const detail = body as Record<string, unknown>;
            const resolved = recordActionsOf(detail, null);
            const merged = { ...item, ...detail } as T;
            if (resolved?.edit || actionsOf(item)) {
              (merged as Record<string, unknown>)['actions'] = resolved?.edit ? resolved : actionsOf(item);
            }
            openWith(merged);
          },
          error: () => openWith(item)
        });
      return;
    }

    openWith(item);
  }

  private showEditForm(item: T, form: MasterAddForm | null): void {
    // From View modal (or when Edit itself opens as a full screen): close View first.
    // From an in-screen View (e.g. Role Details): keep View open so the Edit popup opens on top of it.
    if (this.showViewModal() && (!this.useScreenForView() || this.useScreenForForm())) this.closeViewModal();
    this.editingId.set(item.id);
    this.selectedEditItem = item;
    this.submitted.set(false);
    this.serverErrors.set({});
    this.pendingPermission = '';
    this.fileDocs = {};
    this.backendForm.set(form);
    if (form) {
      // Prefilled with what View shows: the record's values, its link, and its stored file as the current file.
      const record = { ...(item as Record<string, unknown>), ...(form.values ?? {}) };
      this.formData = recordFormValues(form.fields, form.defaults, record);
      for (const [key, url] of Object.entries(recordFileUrls(form.fields, record))) {
        this.fileDocs[key] = { fileName: fileNameOf(url), fileSize: 'Current file', uploadDate: '', status: 'uploaded', fileUrl: url };
      }
      this.syncAllMultiselectValues();
      this.initialEditValues = snapshotFormValues(this.formData);
      this.showModal.set(true);
      if (this.useScreenForForm()) setQueryParam(this.router, this.route, 'form', `edit:${item.id}`);
      return;
    }
    this.formData = { ...this.config.createDefaults(), ...item };
    for (const f of this.config.fields) {
      if (f.type === 'multiselect') {
        const val = this.formData[f.key];
        if (typeof val === 'string') {
          this.formData[f.key] = val.split(',').map((s: string) => s.trim()).filter(Boolean);
        } else if (!Array.isArray(val)) {
          this.formData[f.key] = [];
        }
      }
    }
    this.syncAllMultiselectValues();
    this.initialEditValues = snapshotFormValues(this.formData);
    this.showModal.set(true);
    if (this.useScreenForForm()) setQueryParam(this.router, this.route, 'form', `edit:${item.id}`);
  }

  closeModal(updateUrl = true): void {
    this.initialEditValues = {};
    this.showModal.set(false);
    if (updateUrl && this.route?.snapshot.queryParamMap.has('form')) {
      setQueryParam(this.router, this.route, 'form', null);
    }
  }

  private syncFormFromQuery(formParam: string | null): void {
    if (!formParam && this.showModal() && this.useScreenForForm()) {
      this.closeModal(false);
    }
  }

  /** The open form is being saved. */
  readonly saving = signal(false);

  /** The Add form's second save button (`config.saveAndViewLabel`), '' when editing or not configured. */
  protected saveAndViewLabel(): string {
    return this.editingId() ? '' : this.config?.saveAndViewLabel ?? '';
  }

  /** The save in progress opens the saved record's View afterwards ("Save & Assign"). */
  readonly savingThenView = signal(false);

  /** Id of the record to open in View once the list has reloaded (after "Save & Assign"). */
  private viewAfterLoad: { id: string; fallback: T } | null = null;

  /** Opens the record saved with "Save & Assign" (or restored from `?view=id`): the reloaded row, else fallback. */
  private openPendingView(): void {
    const pending = this.viewAfterLoad;
    if (!pending) return;
    this.viewAfterLoad = null;
    const row = this.items().find(it => String(it.id) === pending.id) ?? pending.fallback;
    this.openViewModal(row, false);
  }

  private syncViewFromQuery(viewId: string | null): void {
    if (!viewId) {
      this.viewAfterLoad = null;
      if (this.showViewModal() && this.useScreenForView()) {
        this.closeViewModal(false);
      }
      return;
    }
    if (this.showViewModal() && String(this.selectedViewItem()?.id) === viewId) return;
    const row = this.items().find(it => String(it.id) === viewId);
    if (row) {
      this.openViewModal(row, false);
      return;
    }
    this.viewAfterLoad = { id: viewId, fallback: { id: viewId } as T };
  }

  /** After a successful Add with "Save & Assign": remembers the saved record so the reload opens its View. */
  private rememberForView(thenView: boolean, response: unknown): void {
    if (!thenView) return;
    this.openAfterSave(this.toRow(response, null));
  }

  /** "Save & Assign": the screen's own next step (`afterSaveAndView`), else the saved record's View after the reload. */
  private openAfterSave(saved: T | null | undefined): void {
    const id = saved && (saved as { id?: unknown }).id;
    const hasId = id !== undefined && id !== null && String(id) !== '';
    if (hasId && this.config.afterSaveAndView) {
      this.viewAfterLoad = null;
      this.config.afterSaveAndView(saved!);
      return;
    }
    this.viewAfterLoad = hasId ? { id: String(id), fallback: saved! } : null;
  }

  /** On leaving a text box: "Allowed Extensions" gets its dots (`pdf, jpg` -> `.pdf,.jpg`). */
  protected tidyTextField(field: MasterFieldConfig): void {
    if (!isExtensionListField(field.key)) return;
    const value = this.formData[field.key];
    if (typeof value === 'string') this.formData[field.key] = formatExtensionList(value);
  }
  submit(thenView = false): void {
    for (const f of this.formFields()) this.tidyTextField(f);
    if (this.saving() || !this.hasFormChanges()) return;
    this.savingThenView.set(thenView && !this.editingId());
    thenView = this.savingThenView();
    this.serverErrors.set({});
    this.submitted.set(true);
    const fields = this.formFields();
    const hasInvalid = fields.some(f => this.fieldInvalid(f));
    if (hasInvalid) return;

    const editId = this.editingId();
    const onError = (err: unknown) => {
      const apiErr = err as { fieldErrors?: { field: string; message: string }[] } | null;
      if (apiErr?.fieldErrors?.length) {
        const mapped: Record<string, string> = {};
        for (const fe of apiErr.fieldErrors) {
          const match = fields.find(f => f.key.toLowerCase() === fe.field.toLowerCase());
          if (match) mapped[match.key] = fe.message;
        }
        this.serverErrors.set(mapped);
      }
    };

    // Save shows a loader and cannot be pressed again until the backend answers.
    this.saving.set(true);
    const stopSaving = () => this.saving.set(false);

    const backendForm = this.backendForm();
    if (backendForm) {
      // The backend's own form: Add goes to its submit action, Edit to the record's "edit" action, with the entered
      // values as they are (same fields and content type).
      const currentItem = editId ? this.selectedEditItem ?? this.items().find(it => it.id === editId) ?? null : null;
      const rawEditAction = editId ? actionOf(currentItem, 'edit') ?? undefined : undefined;
      const editAction = rawEditAction && editId
        ? { ...rawEditAction, url: rawEditAction.url.replace('{id}', encodeURIComponent(String(editId))) }
        : rawEditAction;
      backendForm.submit({ ...this.formData }, editAction).pipe(finalize(stopSaving)).subscribe({
        next: res => {
          this.closeModal();
          this.rememberForView(thenView, res);
          this.load();
          this.cdr.markForCheck();
        },
        error: onError
      });
      return;
    }

    const payload = this.config.buildPayload(this.formData);
    if (editId) {
      const currentItem = this.items().find(it => it.id === editId) ?? null;
      // Only the Active switch changes the status: an edit keeps it (many payloads default it to 'Active').
      if (currentItem && 'status' in (payload as object) && currentItem.status) {
        (payload as any).status = currentItem.status;
      }
      const body = this.apiBody(payload, currentItem);
      // The record's own "edit" action when the backend sent one, else the repository's update.
      const viaAction = this.callAction(currentItem, 'edit', body)?.pipe(map(res => this.toRow(res, currentItem)));
      (viaAction ?? this.repo.update(editId, body)).pipe(finalize(stopSaving)).subscribe({
        next: (updated: T) => {
          this.closeModal();
          const wasViewing = this.showViewModal() && this.selectedViewItem()?.id === editId;
          if (wasViewing) {
            this.viewAfterLoad = { id: editId, fallback: { ...currentItem, ...updated } as T };
          }
          if (this.config.reloadAfterSave) return this.load();
          // Keep the row's place and number; fields the response leaves out keep their current value.
          const keep = currentItem ? { sNo: (currentItem as any).sNo } : {};
          this.items.update(current => current.map(it => (it.id === editId ? { ...it, ...updated, ...keep } : it)));
          if (wasViewing) this.openPendingView();
        },
        error: onError
      });
    } else {
      this.repo.create(this.apiBody(payload, null)).pipe(finalize(stopSaving)).subscribe({
        next: (created: T) => {
          this.closeModal();
          if (thenView) this.openAfterSave(created);
          if (this.config.reloadAfterSave) return this.load();
          this.items.update(current => [created, ...current].map((it: any, i) => ({ ...it, sNo: i + 1 })));
          this.openPendingView();
        },
        error: onError
      });
    }
  }

  /** Ids of the rows being deleted. */
  readonly deletingIds = signal<ReadonlySet<string>>(new Set());

  isDeleting(item: T): boolean {
    return this.deletingIds().has(item.id);
  }

  async deleteItem(item: T): Promise<void> {
    if (this.isDeleting(item)) return;
    const confirmText = this.config.deleteConfirmText
      ? this.config.deleteConfirmText(item)
      : `Are you sure you want to delete this ${this.config.entityLabel.toLowerCase()}?`;
    const confirmed = this.popup
      ? await this.popup.confirm({
          title: `Delete ${this.config.entityLabel}`,
          message: confirmText,
          confirmLabel: 'Delete',
          variant: 'danger'
        })
      : confirm(confirmText);
    if (!confirmed) return;

    // The record's own "delete" action when the backend sent one, else the repository's delete.
    const request$ = this.callAction(item, 'delete')?.pipe(map(() => true)) ?? this.repo.delete(item.id);
    // The row's Delete button shows a loader until the backend answers.
    this.deletingIds.update(ids => new Set(ids).add(item.id));
    const done = () => this.deletingIds.update(ids => {
      const next = new Set(ids);
      next.delete(item.id);
      return next;
    });
    request$.pipe(finalize(done)).subscribe((success: boolean) => {
      if (!success) return;
      // Server-side list: the page and total come from the backend again.
      if (this.isServer()) return this.load();
      this.items.update(current => current.filter(it => it.id !== item.id));
    });
  }

  /** A saved record from an action response, as a table row (keeps the row when the response has no record). */
  private toRow(response: unknown, current: T | null): T {
    const body = response && typeof response === 'object' && 'data' in (response as object)
      ? (response as Record<string, unknown>)['data']
      : response;
    if (!body || typeof body !== 'object') return (current ?? {}) as T;
    return this.config.normalizer ? this.config.normalizer(body, 0) : ({ ...(current ?? {}), ...(body as object) } as T);
  }

  showViewModal = signal<boolean>(false);
  selectedViewItem = signal<any | null>(null);
  /** The record as the "view" action returned it (GET /api/news/9): its fields decide what View shows. */
  readonly viewDetail = signal<Record<string, unknown> | null>(null);

  /** The rows of View: the "view" response's own fields when it was read, else the screen's columns. */
  readonly viewableColumns = computed(() => {
    const detail = this.viewDetail();
    return detail ? this.detailColumns(detail) : this.configViewColumns();
  });

  /** The fields of a "view" response, in its order: no id, actions or the status flag (shown as a badge below). */
  private detailColumns(detail: Record<string, unknown>): TableColumn<T>[] {
    const known = [...(this.config.viewColumns ?? []), ...this.config.columns, ...(this.config.fields ?? [])];
    const labelOf = (key: string) =>
      known.find(c => c.key.toLowerCase() === key.toLowerCase())?.label ?? humanizeKey(key);
    return Object.keys(detail)
      .filter(key => {
        const value = detail[key];
        if (/^(id|actions|snO|_raw)$/i.test(key)) return false;
        if (typeof value === 'boolean' && /^(status|isactive|active)$/i.test(key)) return false;
        return !(value && typeof value === 'object' && !Array.isArray(value));
      })
      .map(key => ({ key, label: labelOf(key), format: (_: unknown) => formatDetailValue(detail[key]) }) as TableColumn<T>);
  }

  private configViewColumns(): TableColumn<T>[] {
    const baseCols = (this.config.viewColumns || this.config.columns)
      .filter(c => c.key !== 'sNo' && c.key !== 'action' && c.key !== 'status');
    const seen = new Set(baseCols.map(c => c.key));
    const viewItem = this.selectedViewItem() as Record<string, unknown> | null;
    const extraCols = (this.config.fields ?? [])
      .filter(f => f.key !== 'status' && !seen.has(f.key) && (!viewItem || viewItem[f.key] !== undefined))
      .map(f => ({ key: f.key, label: f.label }) as TableColumn<T>);
    return [...baseCols, ...extraCols];
  }

  isTagsColumn(key: string): boolean {
    return !!this.config.tagsColumns?.includes(key);
  }

  isTagArray(key: string, item: Record<string, unknown>): boolean {
    return this.isTagsColumn(key) && Array.isArray(item[key]);
  }

  private readonly openBulletLists = signal<ReadonlySet<string>>(new Set());

  isBulletListOpen(key: string): boolean {
    return this.openBulletLists().has(key);
  }

  toggleBulletList(key: string): void {
    this.openBulletLists.update(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  bulletItems(key: string, item: Record<string, unknown>): string[] | null {
    return detailBulletList(key, this.viewDetail()?.[key] ?? item[key]);
  }

  isUrlValue(col: TableColumn<T>, item: any): boolean {
    const val = this.formatViewValue(col, item).trim();
    return /^https?:\/\//i.test(val) || val.startsWith('/api/');
  }

  resolveUrlValue(col: TableColumn<T>, item: any): string {
    return this.formatViewValue(col, item).trim();
  }

  isLongText(col: TableColumn<T>, item: any): boolean {
    const val = item[col.key];
    return typeof val === 'string' && val.length > 70;
  }

  formatViewValue(col: TableColumn<T>, item: any): string {
    const val = item[col.key];
    if (col.format) {
      return col.format(val, item, 0);
    }
    if (val === null || val === undefined || val === '') {
      return '-';
    }
    if (Array.isArray(val)) {
      return val.join(', ');
    }
    return String(val);
  }

  private syncViewQueryParam(id: string | null): void {
    setQueryParam(this.router, this.route, 'view', id);
  }

  openViewModal(item: T, updateUrl = true): void {
    this.selectedViewItem.set(item);
    this.viewDetail.set(null);
    this.showViewModal.set(true);

    if (updateUrl && this.useScreenForView() && item?.id) {
      this.syncViewQueryParam(String(item.id));
    }

    // The record's own "view" action loads the full record (fields the list leaves out) and the buttons View offers.
    const viewAction = actionOf(item, 'view');
    if (!viewAction || !this.http) {
      if (Object.keys(item as object).length <= 1 && this.repo?.getById && item?.id) {
        this.viewLoading.set(true);
        const request = ++this.viewRequest;
        this.repo
          .getById(item.id)
          .pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => {
              if (request === this.viewRequest) this.viewLoading.set(false);
            })
          )
          .subscribe({
            next: full => {
              if (this.selectedViewItem() !== item) return;
              this.selectedViewItem.set(full);
              if (updateUrl && this.useScreenForView() && full?.id) {
                this.syncViewQueryParam(String(full.id));
              }
            }
          });
        return;
      }
      this.viewLoading.set(false);
      return;
    }

    // View shows a loader instead of the list's partial record until the full one arrives.
    this.viewLoading.set(true);
    const request = ++this.viewRequest;
    this.http
      .call<unknown>(actionEndpoint(viewAction), { flags: { skipErrorToast: true } })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        // Only the latest View's request ends the loader (an older one may answer after another row was opened).
        finalize(() => {
          if (request === this.viewRequest) this.viewLoading.set(false);
        })
      )
      .subscribe({
        next: res => {
          const body = res && typeof res === 'object' && 'data' in (res as object) ? (res as Record<string, unknown>)['data'] : res;
          if (!body || typeof body !== 'object' || Array.isArray(body) || this.selectedViewItem() !== item) return;
          const detail = body as Record<string, unknown>;
          // The response's actions replace the row's: Edit in View follows them (templates filled in for the record).
          const row = this.config.normalizer
            ? this.config.normalizer(detail, 0)
            : ({ ...item, ...detail, actions: recordActionsOf(detail, null) ?? undefined } as T);
          this.viewDetail.set(detail);
          this.selectedViewItem.set({ ...item, ...row, sNo: (item as any).sNo } as T);
          if (updateUrl && this.useScreenForView() && item?.id) {
            this.syncViewQueryParam(String(item.id));
          }
        }
      });
  }

  /** The "view" response is being read. */
  readonly viewLoading = signal(false);
  private viewRequest = 0;

  closeViewModal(updateUrl = true): void {
    this.showViewModal.set(false);
    this.selectedViewItem.set(null);
    this.viewDetail.set(null);
    this.viewLoading.set(false);
    this.viewRequest++;
    if (updateUrl && this.route?.snapshot.queryParamMap.has('view')) {
      this.syncViewQueryParam(null);
    }
  }

  /**
   * A record with backend actions and a View button is edited from View (the "view" response carries the Edit
   * action), so its row shows no Edit button of its own.
   */
  protected editFromViewOnly(item: unknown): boolean {
    return !!actionsOf(item) && !this.config.hideViewAction && this.canViewItem(item);
  }

  /** The Edit button in View: shown when the record (after the "view" response, its actions) can be edited. */
  protected viewEditLabel(): string {
    const item = this.selectedViewItem();
    // Wait for the "view" response: Edit starts from its full record (fields the list leaves out) and its actions.
    if (!item || this.viewLoading()) return '';
    return this.canEditItem(item) ? `Edit ${this.config.entityLabel}` : '';
  }

  openEditFromView(): void {
    const item = this.selectedViewItem();
    if (!item) return;
    // View closes when the edit form opens (showEditForm), so its Edit button can show the form loading.
    this.openEditModal(item);
  }

  /** Ids of the rows whose Active switch is being saved (the switch is disabled meanwhile). */
  readonly statusSaving = signal<ReadonlySet<string>>(new Set());

  isStatusSaving(item: T): boolean {
    return this.statusSaving().has(item.id);
  }

  /**
   * The row's Active / Inactive switch. Uses the resource's dedicated status call (PATCH `.../{id}/status`
   * `{ isActive }`) when it has one, otherwise saves `{ status }` with the normal update. The row changes only once
   * the backend has saved it; on failure it keeps its state (the switch follows the row) and the HTTP layer shows
   * the backend's reason (e.g. the parent record is inactive).
   */
  toggleStatus(item: T): void {
    if (this.isStatusSaving(item)) return;
    const newStatus = item.status === 'Inactive' ? 'Active' : 'Inactive';
    const active = newStatus === 'Active';
    // 1. the record's own "status" action, 2. the resource's status endpoint, 3. a normal update with { status }.
    const viaAction = this.callAction(item, 'status', this.config.statusBody ? this.config.statusBody(active, item) : { isActive: active });
    const useStatusCall = !this.config.repository && !!this.repo.setStatus && this.dataEngine.hasStatusEndpoint(this.config.dataKey);
    const request$: Observable<unknown> = viaAction
      ?? (useStatusCall
        ? this.repo.setStatus!(item.id, active)
        : this.repo.update(item.id, this.apiBody({ status: newStatus } as Partial<T>, item)));

    this.setStatusSaving(item.id, true);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.setStatusSaving(item.id, false);
        this.items.update(current => current.map(it => (it.id === item.id ? { ...it, status: newStatus } : it)));
      },
      error: () => {
        this.setStatusSaving(item.id, false);
        // New row objects, so the switch is drawn again from the unchanged status.
        this.items.update(current => current.map(it => (it.id === item.id ? { ...it } : it)));
      }
    });
  }

  private setStatusSaving(id: string, saving: boolean): void {
    this.statusSaving.update(current => {
      const next = new Set(current);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  getRowClass = (item: { status?: string }): string => {
    const isInactive = item.status === 'Inactive';
    // A solid tint: the pinned columns take the row's background and must hide the columns scrolling under them.
    return isInactive ? '!bg-slate-50 transition-colors' : 'bg-white transition-colors';
  };
}
