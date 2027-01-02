import { ChangeDetectionStrategy, Component, DestroyRef, TemplateRef, computed, inject, signal, untracked, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { HttpService } from '../../core/http/http.service';
import { ApiAction, ApiActions, actionEndpoint, createActionOf } from '../../core/http/api-actions';
import { OtrLookups } from '../registration/models/otr-api.model';
import { toLookups } from '../registration/services/otr-registration.service';
import { NotificationService } from '../../core/services/notification.service';
import { PopupService } from '../../shared/ui/popup/services/popup.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { humanizeTableName, menuLabel, tableApiPath } from '../../core/permissions/permitted-tables.util';
import { formatExtensionList, localTodayIso, validateFormFieldInput } from '../../shared/utils/field-validation.util';
import type { ResourceRepository } from '../../core/services/data-engine.service';
import {
  ButtonComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  LoaderComponent,
  MasterCrudPageComponent,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  StepperComponent,
  StepperStep,
  SubPageComponent,
  TableComponent
} from '../../shared';
import { RoleUsersPanelComponent } from '../users/role-users-panel.component';
import { FormInputComponent } from '../../shared/components/form-controls/form-input/form-input.component';
import { FormSelectComponent } from '../../shared/components/form-controls/form-select/form-select.component';
import { FormTextareaComponent } from '../../shared/components/form-controls/form-textarea/form-textarea.component';
import { FormFileUploadComponent } from '../../shared/components/form-controls/form-file-upload/form-file-upload.component';
import { FormSectionComponent } from '../../shared/components/form-controls/form-section/form-section.component';
import { TableSkeletonComponent } from '../../shared/components/table-skeleton/table-skeleton.component';
import type { MasterAddForm, MasterCrudConfig, MasterFieldConfig, ServerListQuery } from '../../shared/components/master-crud/master-crud.types';
import { toModuleFormBody, toModuleFormSchema } from './module-form.util';
import { TableMetadataService } from '../../core/permissions/table-metadata.service';
import { FormManagerApiService } from '../dynamic-form-builder/form-manager-api.service';
import { FormManagerField, FormManagerSchema } from '../dynamic-form-builder/form-manager.model';
import { FIELD_TYPE_CHOICES } from '../dynamic-form-builder/form-manager.util';
import {
  ModuleData,
  ModuleItem,
  ModuleRow,
  ModuleShape,
  entityName,
  moduleColumns,
  moduleDefaults,
  moduleRecordFields,
  moduleShape,
  toModuleBody,
  toModuleData,
  toModuleItem
} from './table-module.util';


type LoadState =
  | { status: 'idle' }
  | { status: 'loading' }
  // backendFilters: the endpoint pages and filters on the backend (it accepts `filter`, see table metadata).
  | { status: 'ready'; path: string; data: ModuleData; backendFilters?: boolean; dateFilters?: boolean }
  | { status: 'error'; message: string };

/** Rows per page when the backend pages the list. */
const SERVER_PAGE_SIZE = 10;

interface StepFieldSummary {
  key: string;
  label: string;
  fieldType: string;
  type: string;
  required: boolean;
  sectionName?: string;
  placeholder?: string;
  tooltip?: string;
  defaultValue?: string;
  colSpan?: number;
  displayOrder?: number;
  optionsText?: string;
  options?: { label: string; value: string }[];
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  regexPattern?: string | null;
  customErrorMessage?: string | null;
  allowedExtensions?: string | null;
  maxFileSizeMb?: number | null;
  visibilityCondition?: string | null;
  source: 'fixed' | 'dynamic';
}

interface StepSectionGroup {
  sectionTitle: string;
  fields: StepFieldSummary[];
}

interface FormStepSummary {
  stepKey: string;
  stepTitle: string;
  stepSubtitle: string | null;
  hasDynamicForm: boolean;
  dynamicFormId: number | null;
  dynamicFormVersion: number | null;
  formLevelAttachKey?: string | null;
  fieldCount: number;
  sections: StepSectionGroup[];
  fields: StepFieldSummary[];
}

/**
 * Page for a permitted backend table that has no dedicated screen yet (`/module/:tableName`). It reads the table's
 * `apiEndpoint` (GET /auth/permissions) and, when the endpoint returns a list of records with an id, shows them in
 * the masters' table (`app-master-crud-page`): search, View, and Add / Edit / Active switch / Delete as the user's
 * permissions on the table allow. When the endpoint returns documentation/form definitions (e.g. `/api/otr/form`),
 * it renders a clean, professional documentation-style UI with PDF-guide aesthetics and allows adding dynamic fields.
 */
@Component({
  selector: 'app-table-module-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    ButtonComponent,
    LoaderComponent,
    RoleUsersPanelComponent,
    EmptyStateComponent,
    IconComponent,
    InputDirective,
    MasterCrudPageComponent,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SubPageComponent,
    TableComponent,
    StepperComponent,
    FormInputComponent,
    FormSelectComponent,
    FormTextareaComponent,
    FormFileUploadComponent,
    FormSectionComponent,
    TableSkeletonComponent
  ],
  template: `
    @if (crudConfig(); as config) {
      <!-- One master table per module: recreated whenever config changes -->
      @for (c of [config]; track c) {
        <app-master-crud-page [config]="c" />
      }
    } @else {
      <app-page-shell>
        @if (activeModalStep(); as targetStep) {
          <!-- In-Screen Add / Edit Dynamic Field Page -->
          <app-sub-page
            [wrapped]="false"
            [title]="(editingField() ? 'Edit Dynamic Field in ' : 'Add Dynamic Field to ') + targetStep.stepTitle"
            [subtitle]="modalSubtitle()"
            [backLabel]="'Back to ' + label()"
            [backDisabled]="modalSaving()"
            (back)="closeAddFieldModal()"
          >
            <div class="space-y-5 text-xs">
              @if (modalError()) {
                <div class="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 font-medium">
                  {{ modalError() }}
                </div>
              }

              <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 flex-wrap">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-slate-700">
                    {{ newFieldLabel || 'Untitled Field' }}
                  </span>
                  <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-purple-50 text-purple-700 border border-purple-200 tabular-nums" title="Target form parent attach key">
                    Parent Key: {{ targetStep.formLevelAttachKey || ('otr-' + targetStep.stepKey.toLowerCase()) }}
                  </span>
                </div>
                <span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Dynamic Schema Field
                </span>
              </div>

              <!-- Grid matching Dynamic Form Builder -->
              <div class="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
                <div class="sm:col-span-4">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Label *</label>
                  <input
                    appInput
                    size="sm"
                    type="text"
                    class="w-full"
                    [(ngModel)]="newFieldLabel"
                    (ngModelChange)="onModalLabelChange()"
                    placeholder="e.g. Center Address"
                  />
                </div>
                <div class="sm:col-span-3">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Field Key *</label>
                  <input
                    appInput
                    size="sm"
                    type="text"
                    class="w-full tabular-nums"
                    [(ngModel)]="newFieldKey"
                    (input)="onKeyManuallyEdited()"
                    [disabled]="editingField() !== null"
                    placeholder="center_address"
                  />
                </div>
                <div class="sm:col-span-3">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Field Type *</label>
                  <select appInput size="sm" class="w-full" [(ngModel)]="newFieldType">
                    @for (t of fieldTypes; track t.value) {
                      <option [value]="t.value">{{ t.label }}</option>
                    }
                  </select>
                </div>
                <div class="sm:col-span-2 sm:pt-6">
                  <label class="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-slate-700">
                    <input type="checkbox" class="w-4 h-4 accent-[#7C0E44] cursor-pointer" [(ngModel)]="newFieldRequired" />
                    <span>Required</span>
                  </label>
                </div>

                <div class="sm:col-span-4">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Placeholder</label>
                  <input appInput size="sm" type="text" class="w-full" [(ngModel)]="newFieldPlaceholder" placeholder="Hint text inside the input" />
                </div>
                <div class="sm:col-span-4">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Help Text</label>
                  <input appInput size="sm" type="text" class="w-full" [(ngModel)]="newFieldTooltip" placeholder="Explanation tooltip shown on hover" />
                </div>
                <div class="sm:col-span-2">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Default Value</label>
                  <input appInput size="sm" type="text" class="w-full" [(ngModel)]="newFieldDefaultValue" />
                </div>
                <div class="sm:col-span-2">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Width</label>
                  <select appInput size="sm" class="w-full" [(ngModel)]="newFieldColSpan">
                    <option [ngValue]="6">Half</option>
                    <option [ngValue]="12">Full</option>
                  </select>
                </div>

                <div class="sm:col-span-12">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Section Subheading</label>
                  <input
                    appInput
                    size="sm"
                    type="text"
                    class="w-full"
                    [(ngModel)]="newFieldSection"
                    placeholder="e.g. 1. Basic Organisation Details or Custom Details"
                  />
                </div>

                <!-- Options (for dropdown, multiselect, radio) -->
                @if (hasOptions(newFieldType)) {
                  <div class="sm:col-span-12">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Options (comma-separated)</label>
                    <input
                      appInput
                      size="sm"
                      type="text"
                      class="w-full"
                      [(ngModel)]="newFieldOptionsText"
                      placeholder="e.g. Yes, No or opt_1:Option 1, opt_2:Option 2"
                    />
                  </div>
                }

                <!-- Length Rules -->
                @if (hasLengthRules(newFieldType)) {
                  <div class="sm:col-span-2">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Min Length</label>
                    <input appInput size="sm" type="number" class="w-full" [(ngModel)]="newFieldMinLength" />
                  </div>
                  <div class="sm:col-span-2">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Max Length</label>
                    <input appInput size="sm" type="number" class="w-full" [(ngModel)]="newFieldMaxLength" />
                  </div>
                  <div class="sm:col-span-8">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Pattern (regular expression)</label>
                    <input
                      appInput
                      size="sm"
                      type="text"
                      class="w-full tabular-nums"
                      [(ngModel)]="newFieldRegexPattern"
                      placeholder="e.g. ^[A-Z]{5}[0-9]{4}[A-Z]$"
                    />
                  </div>
                }

                <!-- Number Range -->
                @if (isNumberType(newFieldType)) {
                  <div class="sm:col-span-3">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Min Value</label>
                    <input appInput size="sm" type="number" class="w-full" [(ngModel)]="newFieldMinValue" />
                  </div>
                  <div class="sm:col-span-3">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Max Value</label>
                    <input appInput size="sm" type="number" class="w-full" [(ngModel)]="newFieldMaxValue" />
                  </div>
                }

                <!-- File Upload Rules -->
                @if (isFileType(newFieldType)) {
                  <div class="sm:col-span-6">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Allowed File Types</label>
                    <input
                      appInput
                      size="sm"
                      type="text"
                      class="w-full tabular-nums"
                      [(ngModel)]="newFieldAllowedExtensions"
                      (blur)="newFieldAllowedExtensions = formatExtensionList(newFieldAllowedExtensions)"
                      placeholder=".pdf,.jpg,.png"
                    />
                  </div>
                  <div class="sm:col-span-3">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Max Size (MB)</label>
                    <input appInput size="sm" type="number" class="w-full" [(ngModel)]="newFieldMaxFileSizeMb" />
                  </div>
                }

                <!-- Error Message & Conditional Visibility -->
                <div class="sm:col-span-6">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Error Message</label>
                  <input
                    appInput
                    size="sm"
                    type="text"
                    class="w-full"
                    [(ngModel)]="newFieldCustomErrorMessage"
                    placeholder="Shown when the value is not accepted"
                  />
                </div>
                <div class="sm:col-span-6">
                  <label class="block text-xs font-semibold text-slate-700 mb-1">Show Only When</label>
                  <input
                    appInput
                    size="sm"
                    type="text"
                    class="w-full tabular-nums"
                    [(ngModel)]="newFieldVisibilityCondition"
                    placeholder="e.g. gst_registered == 'Yes'"
                  />
                </div>
              </div>

            </div>

            <button pageFooter appButton variant="outline" size="md" type="button" [disabled]="modalSaving()" (click)="closeAddFieldModal()">
              Cancel
            </button>
            <button
              pageFooter
              appButton
              size="md"
              type="button"
              [disabled]="modalSaving() || !newFieldLabel.trim() || !newFieldKey.trim()"
              (click)="saveDynamicField(targetStep)"
            >
              <app-icon [name]="modalSaving() ? 'spinner' : 'check'" size="xs" />
              <span>{{ modalSaving() ? 'Saving Schema...' : (editingField() ? 'Update Dynamic Field' : 'Save & Attach Field') }}</span>
            </button>
          </app-sub-page>
        } @else {
        <app-page-header [title]="label()" [subtitle]="table()?.description || ''" />

        @let s = load();
        @switch (s.status) {
          @case ('idle') {
            <app-empty-state title="Screen not available yet" [description]="idleMessage()" />
          }
          @case ('error') {
            <app-empty-state title="No data found" />
          }
          @case ('loading') {
            <!-- Placeholder in the shape of the table screen (filters, header row, rows) until the data arrives -->
            <app-table-skeleton [rows]="8" [columns]="5" [filters]="2" />
          }
          @case ('ready') {
            @if (s.data.rows) {
              <!-- Records without an id cannot be edited here: shown read-only -->
              <app-section-card title="Records" [subtitle]="s.data.rows.length + ' record(s)'">
                <app-table
                  [columns]="readOnlyColumns()"
                  [data]="s.data.rows"
                  [searchable]="true"
                  [searchFields]="searchFields()"
                  [pagination]="true"
                  emptyMessage="No data found"
                />
              </app-section-card>
            } @else if (recordFields().length > 0) {
              <div class="space-y-6">
                <!-- Documentation Guide Header Banner -->
                <div class="rounded-xl border border-slate-200/90 bg-white p-5 shadow-xs">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#7C0E44]/10 text-[#7C0E44]">
                          API Specification & Form Catalog
                        </span>
                        @if (formVersion()) {
                          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-100 text-slate-700">
                            Version {{ formVersion() }}
                          </span>
                        }
                      </div>
                      <h3 class="mt-2 text-lg font-bold text-slate-900 tracking-tight">
                        {{ formTitle() || label() }}
                      </h3>
                      <p class="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
                        {{ formDescription() || table()?.description || 'Form and schema specification' }}
                      </p>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                      <!-- View Mode Switch: Filling Time Form View vs Specification View -->
                      <div class="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold">
                        <button
                          type="button"
                          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer"
                          [class.bg-white]="activeViewMode() === 'form'"
                          [class.text-[#7C0E44]]="activeViewMode() === 'form'"
                          [class.shadow-xs]="activeViewMode() === 'form'"
                          [class.text-slate-600]="activeViewMode() !== 'form'"
                          (click)="activeViewMode.set('form')"
                        >
                          <app-icon name="document" size="xs" />
                          <span>Interactive Form Fill</span>
                        </button>
                        <button
                          type="button"
                          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md transition-all cursor-pointer"
                          [class.bg-white]="activeViewMode() === 'spec'"
                          [class.text-[#7C0E44]]="activeViewMode() === 'spec'"
                          [class.shadow-xs]="activeViewMode() === 'spec'"
                          [class.text-slate-600]="activeViewMode() !== 'spec'"
                          (click)="activeViewMode.set('spec')"
                        >
                          <app-icon name="clipboard" size="xs" />
                          <span>Schema & Specification</span>
                        </button>
                      </div>

                      <button
                        appButton
                        size="sm"
                        variant="outline"
                        type="button"
                        class="text-slate-700 border-slate-300 hover:bg-slate-50"
                        (click)="printDocumentation()"
                        title="Print documentation or save as PDF"
                      >
                        <app-icon name="print" size="xs" />
                        <span>Print / PDF</span>
                      </button>

                    </div>
                  </div>

                  <!-- Quick Metadata Grid (PDF Guide Style) -->
                  <div class="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span class="text-slate-500 block mb-0.5">Endpoint</span>
                      <span class="font-mono font-semibold text-slate-900 truncate block">{{ table()?.apiEndpoint || '-' }}</span>
                    </div>
                    <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span class="text-slate-500 block mb-0.5">Configured Steps</span>
                      <span class="font-semibold text-slate-900 block">{{ formSteps().length }} step(s)</span>
                    </div>
                    <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span class="text-slate-500 block mb-0.5">Total Fields</span>
                      <span class="font-semibold text-slate-900 block">{{ totalFieldCount() }} fields ({{ totalDynamicFieldCount() }} dynamic)</span>
                    </div>
                    <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <span class="text-slate-500 block mb-0.5">Dynamic Extensibility</span>
                      <span class="font-semibold text-emerald-700 block">Supported</span>
                    </div>
                  </div>
                </div>

                <!-- ========================================================================= -->
                <!-- 1. LIVE FILLING TIME FORM VIEW (Exact match to Registration Shell Wizard)   -->
                <!-- ========================================================================= -->
                @if (activeViewMode() === 'form' && formSteps().length > 0) {
                  <!-- Stepper Navigation (Wizard variant) -->
                  <div class="sticky top-0 z-20 bg-white/95 backdrop-blur-xs py-2 px-1 rounded-xl border border-slate-200/90 shadow-2xs">
                    <app-stepper
                      variant="wizard"
                      ariaLabel="Registration steps"
                      [steps]="stepperSteps()"
                      [currentStep]="currentFillingStepIndex() + 1"
                      [completedSteps]="[]"
                      (stepClick)="goToFillingStep($event)"
                    />
                  </div>

                  <!-- Active Step Form Card -->
                  @if (activeFillingStep(); as currentStep) {
                    <div class="bg-white rounded-xl border border-[#D6E3F0] shadow-xs p-5 sm:p-7 space-y-7">
                      <!-- Step Header with Action to Add Dynamic Field -->
                      <div class="pb-3.5 border-b border-[#E8EEF5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#7C0E44] text-white text-xs font-bold">
                              {{ currentFillingStepIndex() + 1 }}
                            </span>
                            <h2 class="text-lg sm:text-[19px] font-bold text-[#7C0E44] leading-tight">
                              {{ currentStep.stepTitle }}
                            </h2>
                            @if (currentStep.hasDynamicForm) {
                              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                Dynamic Schema Active (v{{ currentStep.dynamicFormVersion ?? 1 }})
                              </span>
                            }
                          </div>
                          @if (currentStep.stepSubtitle) {
                            <p class="text-xs text-slate-500 mt-1">{{ currentStep.stepSubtitle }}</p>
                          }
                        </div>

                        <div class="flex items-center gap-3 shrink-0">
                          <span class="text-xs text-slate-500 font-medium">
                            Required fields marked <span class="text-[#DC2626] font-bold">*</span>
                          </span>
                        </div>
                      </div>

                      <!-- Grouped Sections & Form Fields -->
                      @for (sec of currentStep.sections; track sec.sectionTitle) {
                        <app-form-section [title]="sec.sectionTitle">
                          <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 sm:gap-y-4.5 pt-1">
                            @for (field of sec.fields; track field.key) {
                              <div
                                [class.md:col-span-2]="field.type === 'textarea' || field.fieldType === 'file' || field.key.toLowerCase().includes('address') || (field.displayOrder && field.displayOrder >= 99)"
                                class="relative group"
                              >
                                <!-- Origin Badge & Delete/Edit pill for Dynamic Fields -->
                                @if (field.source === 'dynamic') {
                                  <div class="flex items-center justify-between mb-1 text-[11px]">
                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                      <span class="w-1 h-1 rounded-full bg-emerald-600"></span>
                                      Dynamic Field
                                    </span>
                                    @if (canUpdate() || canDelete()) {
                                      <div class="flex items-center gap-1.5">
                                        @if (canUpdate()) {
                                          <button
                                            type="button"
                                            class="text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer inline-flex items-center gap-0.5"
                                            (click)="openEditFieldModal(currentStep, field)"
                                            title="Edit dynamic field"
                                          >
                                            <app-icon name="pencil" size="xs" />
                                            <span>Edit</span>
                                          </button>
                                        }
                                        @if (canUpdate() && canDelete()) {
                                          <span class="text-slate-300">|</span>
                                        }
                                        @if (canDelete()) {
                                          <button
                                            type="button"
                                            class="text-rose-600 hover:text-rose-800 font-medium cursor-pointer inline-flex items-center gap-0.5"
                                            [disabled]="deletingFieldKey() === field.key"
                                            (click)="confirmDeleteDynamicField(currentStep, field)"
                                            title="Cross / Delete dynamic field"
                                          >
                                            <app-icon [name]="deletingFieldKey() === field.key ? 'spinner' : 'close'" size="xs" />
                                            <span>Cross</span>
                                          </button>
                                        }
                                      </div>
                                    }
                                  </div>
                                }

                                <!-- Controls based on fieldType -->
                                @switch (field.fieldType) {
                                  @case ('textarea') {
                                    <app-form-textarea
                                      [label]="field.label"
                                      [value]="getFieldValue(field.key)"
                                      (valueChange)="updateFieldValue(field.key, $event)"
                                      [placeholder]="field.placeholder ?? ('Enter ' + field.label.toLowerCase())"
                                      [required]="field.required"
                                      [hint]="field.tooltip"
                                      [error]="getFieldError(field.key)"
                                      [rows]="2"
                                    />
                                  }
                                  @case ('select') {
                                    <app-form-select
                                      [label]="field.label"
                                      [value]="getFieldValue(field.key)"
                                      (valueChange)="updateFieldValue(field.key, $event)"
                                      [items]="formatSelectItems(field)"
                                      [placeholder]="field.placeholder ?? 'Please select'"
                                      [required]="field.required"
                                      [error]="getFieldError(field.key)"
                                      [infoTooltip]="field.tooltip"
                                    />
                                  }
                                  @case ('multiselect') {
                                    <app-form-select
                                      [label]="field.label"
                                      [multiple]="true"
                                      [values]="getFieldValue(field.key) || []"
                                      (valuesChange)="updateFieldValue(field.key, $event)"
                                      [items]="formatSelectItems(field)"
                                      [placeholder]="field.placeholder ?? 'Please select options'"
                                      [required]="field.required"
                                      [error]="getFieldError(field.key)"
                                      [infoTooltip]="field.tooltip"
                                    />
                                  }
                                  @case ('radio') {
                                    <div class="space-y-1.5">
                                      <div class="flex items-center gap-1.5">
                                        <label class="block text-xs font-semibold text-[#1e293b]">
                                          {{ field.label }}
                                          @if (field.required) {
                                            <span class="text-rose-500 font-bold ml-0.5">*</span>
                                          }
                                        </label>
                                        @if (field.tooltip) {
                                          <span class="relative group/tip inline-flex items-center justify-center cursor-help ml-0.5">
                                            <span class="inline-flex items-center justify-center w-4 h-4 rounded-full border border-slate-400 text-slate-500 text-[10px] font-bold hover:text-[#7C0E44] hover:border-[#7C0E44] hover:bg-[#7C0E44]/5 transition-colors">
                                              i
                                            </span>
                                            <div role="tooltip" class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/tip:flex flex-col items-center z-50 pointer-events-none">
                                              <div class="bg-slate-700 text-white text-[11px] font-normal px-3 py-1.5 rounded-lg shadow-xl w-max max-w-[320px] sm:max-w-[360px] text-center leading-normal whitespace-normal">
                                                {{ field.tooltip }}
                                              </div>
                                              <div class="w-2 h-2 bg-slate-700 rotate-45 -mt-1"></div>
                                            </div>
                                          </span>
                                        }
                                      </div>
                                      <div class="flex items-center gap-4 flex-wrap pt-1">
                                        @for (opt of formatSelectItems(field); track opt.value) {
                                          <label class="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 select-none">
                                            <input
                                              type="radio"
                                              [name]="field.key"
                                              [value]="opt.value"
                                              [checked]="getFieldValue(field.key) === opt.value"
                                              (change)="updateFieldValue(field.key, opt.value)"
                                              class="w-4 h-4 accent-[#7C0E44] cursor-pointer"
                                            />
                                            <span>{{ opt.label }}</span>
                                          </label>
                                        }
                                      </div>
                                    </div>
                                  }
                                  @case ('checkbox') {
                                    <div class="py-3 px-4 bg-slate-50/70 border border-[#D6E3F0] rounded-lg mt-1">
                                      <label class="inline-flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-[#334155] cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          [checked]="getFieldValue(field.key) === true"
                                          (change)="updateFieldValue(field.key, $any($event.target).checked)"
                                          class="w-4 h-4 accent-[#7C0E44] cursor-pointer"
                                        />
                                        <span>{{ field.label }}</span>
                                      </label>
                                      @if (field.tooltip) {
                                        <span class="relative group/tip inline-flex items-center justify-center cursor-help ml-1.5">
                                          <span class="inline-flex items-center justify-center w-4 h-4 rounded-full border border-slate-400 text-slate-500 text-[10px] font-bold hover:text-[#7C0E44] hover:border-[#7C0E44] hover:bg-[#7C0E44]/5 transition-colors">
                                            i
                                          </span>
                                          <div role="tooltip" class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/tip:flex flex-col items-center z-50 pointer-events-none">
                                            <div class="bg-slate-700 text-white text-[11px] font-normal px-3 py-1.5 rounded-lg shadow-xl w-max max-w-[320px] sm:max-w-[360px] text-center leading-normal whitespace-normal">
                                              {{ field.tooltip }}
                                            </div>
                                            <div class="w-2 h-2 bg-slate-700 rotate-45 -mt-1"></div>
                                          </div>
                                        </span>
                                      }
                                    </div>
                                  }
                                  @case ('file') {
                                    <app-form-file-upload
                                      [label]="field.label"
                                      [fileDoc]="getFileDoc(field.key)"
                                      [accept]="field.allowedExtensions || '.pdf,.jpg,.jpeg,.png'"
                                      [maxSizeMb]="field.maxFileSizeMb ?? 25"
                                      [required]="field.required"
                                      [dropzoneStyle]="true"
                                      [uploadPrompt]="'Upload ' + field.label"
                                      [error]="getFieldError(field.key)"
                                      (fileSelected)="handleFileSelected(field.key, $event)"
                                      (removeRequested)="removeFile(field.key)"
                                    />
                                  }
                                  @default {
                                    <app-form-input
                                      [label]="field.label"
                                      [value]="getFieldValue(field.key)"
                                      (valueChange)="updateFieldValue(field.key, $event)"
                                      [type]="field.fieldType === 'number' || field.fieldType === 'currency' ? 'number' : field.fieldType === 'date' ? 'date' : field.fieldType === 'tel' || field.fieldType === 'phone' ? 'tel' : field.fieldType === 'email' ? 'email' : 'text'"
                                      [placeholder]="field.placeholder ?? ('Enter ' + field.label.toLowerCase())"
                                      [required]="field.required"
                                      [maxLength]="field.maxLength ?? undefined"
                                      [min]="field.fieldType === 'date' && field.key === 'dateOfRegistration' ? '1900-01-01' : undefined"
                                      [max]="field.fieldType === 'date' && field.key === 'dateOfRegistration' ? todayIso : undefined"
                                      [error]="getFieldError(field.key)"
                                      [infoTooltip]="field.tooltip"
                                    />
                                  }
                                }
                              </div>
                            }
                          </div>
                        </app-form-section>
                      }

                      <!-- Form Navigation Footer (Previous / Add Dynamic Field / Next Step) -->
                      <div class="pt-4 border-t border-[#E8EEF5] flex flex-col sm:flex-row items-center justify-between gap-3">
                        <div class="flex items-center gap-2">
                          @if (currentFillingStepIndex() > 0) {
                            <button
                              appButton
                              variant="outline"
                              size="lg"
                              type="button"
                              (click)="previousFillingStep()"
                            >
                              <app-icon name="chevron-left" />
                              <span>Previous</span>
                            </button>
                          }
                          @if (canAdd()) {
                            <button
                              appButton
                              size="lg"
                              variant="outline"
                              type="button"
                              class="border-[#7C0E44] text-[#7C0E44] hover:bg-[#7C0E44]/5 font-semibold"
                              (click)="openAddFieldModal(currentStep)"
                            >
                              <app-icon name="plus" size="xs" />
                              <span>Add Dynamic Field</span>
                            </button>
                          }
                        </div>

                        <div class="flex items-center gap-2.5 ml-auto justify-end">
                          @if (currentFillingStepIndex() < formSteps().length - 1) {
                            <button
                              appButton
                              size="lg"
                              type="button"
                              class="bg-[#7C0E44] text-white hover:bg-[#520A2E]"
                              (click)="nextFillingStep()"
                            >
                              <span>Next Step</span>
                              <app-icon name="chevron-right" />
                            </button>
                          } @else {
                            <button
                              appButton
                              size="lg"
                              type="button"
                              class="bg-[#7C0E44] text-white hover:bg-[#520A2E]"
                              (click)="goToFillingStep(1)"
                            >
                              <app-icon name="check" />
                              <span>Complete Step Review</span>
                            </button>
                          }
                        </div>
                      </div>
                    </div>
                  }
                }

                <!-- ========================================================================= -->
                <!-- 2. SCHEMA & SPECIFICATION VIEW (PDF-Guide / Tabular Breakdown)           -->
                <!-- ========================================================================= -->
                @if (activeViewMode() === 'spec' && formSteps().length > 0) {
                  <!-- Filter & Search Bar across fields -->
                  <div class="p-4 rounded-xl border border-slate-200 bg-white shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="flex items-center gap-2 flex-1 max-w-md">
                      <div class="relative w-full">
                        <input
                          appInput
                          size="sm"
                          type="text"
                          class="w-full pl-8"
                          [(ngModel)]="searchQuery"
                          placeholder="Search fields by name, key, or category..."
                        />
                        <app-icon name="search" size="xs" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      </div>
                      @if (searchQuery.trim()) {
                        <button
                          appButton
                          variant="ghost"
                          size="sm"
                          iconOnly
                          type="button"
                          class="text-slate-400 hover:text-slate-600"
                          (click)="searchQuery = ''"
                          title="Clear search"
                        >
                          <app-icon name="close" size="xs" />
                        </button>
                      }
                    </div>

                    <div class="flex items-center gap-2 text-xs">
                      <span class="text-slate-500">Filter Origin:</span>
                      <button
                        appButton
                        size="xs"
                        [variant]="originFilter() === 'all' ? 'primary' : 'ghost'"
                        (click)="originFilter.set('all')"
                      >
                        All
                      </button>
                      <button
                        appButton
                        size="xs"
                        [variant]="originFilter() === 'fixed' ? 'primary' : 'ghost'"
                        (click)="originFilter.set('fixed')"
                      >
                        Fixed Only
                      </button>
                      <button
                        appButton
                        size="xs"
                        [variant]="originFilter() === 'dynamic' ? 'primary' : 'ghost'"
                        (click)="originFilter.set('dynamic')"
                      >
                        Dynamic Only
                      </button>
                    </div>
                  </div>

                  <div class="space-y-5">
                    @for (step of filteredSteps(); track step.stepKey; let sIdx = $index) {
                      <div class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                        <!-- Step Header Bar -->
                        <div class="bg-gradient-to-r from-slate-50 to-white px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div class="flex items-start gap-3">
                            <span class="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#7C0E44] text-white text-xs font-bold shrink-0 mt-0.5 shadow-xs">
                              {{ sIdx + 1 }}
                            </span>
                            <div>
                              <div class="flex items-center gap-2 flex-wrap">
                                <h4 class="text-base font-bold text-slate-900">{{ step.stepTitle }}</h4>
                                <span class="px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 text-slate-700 border border-slate-200" title="Step Key">
                                  {{ step.stepKey }}
                                </span>
                                <span
                                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-purple-50 text-purple-700 border border-purple-200"
                                  title="Form Parent Level Attach Key for Dynamic Field Linking"
                                >
                                  <span class="text-purple-400 font-sans text-[10px]">Attach Key:</span>
                                  {{ step.formLevelAttachKey || ('otr-' + step.stepKey.toLowerCase()) }}
                                </span>
                                @if (step.hasDynamicForm) {
                                  <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                    Dynamic Schema Active (v{{ step.dynamicFormVersion ?? 1 }})
                                  </span>
                                }
                                <span class="text-xs text-slate-500 font-medium">
                                  ({{ step.fields.length }} field{{ step.fields.length === 1 ? '' : 's' }})
                                </span>
                              </div>
                              @if (step.stepSubtitle) {
                                <p class="text-xs text-slate-500 mt-0.5">{{ step.stepSubtitle }}</p>
                              }
                            </div>
                          </div>

                          <!-- Add Dynamic Field Action Button (Available when user has Add permission) -->
                          <div class="flex items-center gap-2">
                            @if (canAdd()) {
                              <button
                                appButton
                                size="sm"
                                variant="outline"
                                type="button"
                                class="border-[#7C0E44] text-[#7C0E44] hover:bg-[#7C0E44]/5 font-semibold"
                                (click)="openAddFieldModal(step)"
                              >
                                <app-icon name="plus" size="xs" />
                                <span>Add Dynamic Field</span>
                              </button>
                            }
                          </div>
                        </div>

                        <!-- Fields Specification Table (Styled exactly like Client Test Guide / PDF Specification tables) -->
                        <div class="overflow-x-auto">
                          <table class="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr class="bg-slate-100/80 text-slate-700 uppercase tracking-wider text-[11px] font-bold border-b border-slate-200">
                                <th class="py-2.5 px-4 w-12 text-center">#</th>
                                <th class="py-2.5 px-4">Field Name / Label</th>
                                <th class="py-2.5 px-4 font-mono">Field Key</th>
                                <th class="py-2.5 px-4">Type</th>
                                <th class="py-2.5 px-4">Required</th>
                                <th class="py-2.5 px-4">Section / Category</th>
                                <th class="py-2.5 px-4 text-center">Origin</th>
                                @if (canUpdate() || canDelete()) {
                                  <th class="py-2.5 px-4 text-center w-28">Actions</th>
                                }
                              </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100 text-slate-800">
                              @if (step.fields.length === 0) {
                                <tr>
                                  <td [attr.colspan]="(canUpdate() || canDelete()) ? 8 : 7" class="py-6 text-center text-slate-400">
                                    No fields match your filter criteria.
                                  </td>
                                </tr>
                              }
                              @for (field of step.fields; track field.key; let fIdx = $index) {
                                <tr class="hover:bg-slate-50/80 transition-colors" [class.bg-emerald-50/25]="field.source === 'dynamic'">
                                  <td class="py-2.5 px-4 text-center text-slate-400 font-mono text-[11px]">{{ fIdx + 1 }}</td>
                                  <td class="py-2.5 px-4 font-medium text-slate-900">
                                    <div class="flex items-center gap-1.5">
                                      <span>{{ field.label }}</span>
                                      @if (field.tooltip) {
                                        <span class="relative group/tip inline-flex items-center justify-center cursor-help ml-0.5">
                                          <span class="inline-flex items-center justify-center w-4 h-4 rounded-full border border-slate-300 text-slate-500 text-[10px] font-bold hover:text-[#7C0E44] hover:border-[#7C0E44] hover:bg-[#7C0E44]/5 transition-colors">
                                            i
                                          </span>
                                          <div role="tooltip" class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/tip:flex flex-col items-center z-50 pointer-events-none">
                                            <div class="bg-slate-700 text-white text-[11px] font-normal px-3 py-1.5 rounded-lg shadow-xl w-max max-w-[320px] sm:max-w-[360px] text-center leading-normal whitespace-normal">
                                              {{ field.tooltip }}
                                            </div>
                                            <div class="w-2 h-2 bg-slate-700 rotate-45 -mt-1"></div>
                                          </div>
                                        </span>
                                      }
                                    </div>
                                    @if (field.placeholder) {
                                      <div class="text-[11px] text-slate-400 font-normal italic mt-0.5">Placeholder: "{{ field.placeholder }}"</div>
                                    }
                                    @if (field.visibilityCondition) {
                                      <div class="text-[10px] text-amber-700 font-mono mt-0.5" title="Conditional Display Rule">
                                        Show when: {{ field.visibilityCondition }}
                                      </div>
                                    }
                                    @if (field.regexPattern || field.minLength || field.maxLength || field.allowedExtensions || field.maxFileSizeMb) {
                                      <div class="mt-1 flex flex-wrap gap-1 text-[10px]">
                                        @if (field.minLength || field.maxLength) {
                                          <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                            Len: {{ field.minLength ?? 0 }} - {{ field.maxLength ?? '∞' }}
                                          </span>
                                        }
                                        @if (field.allowedExtensions) {
                                          <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                            Ext: {{ field.allowedExtensions }}
                                          </span>
                                        }
                                        @if (field.maxFileSizeMb) {
                                          <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                            Max: {{ field.maxFileSizeMb }}MB
                                          </span>
                                        }
                                        @if (field.regexPattern) {
                                          <span class="inline-flex items-center px-1.5 py-0.5 rounded font-mono bg-slate-100 text-slate-700 border border-slate-200" [title]="field.regexPattern">
                                            Regex Pattern
                                          </span>
                                        }
                                      </div>
                                    }
                                    @if (field.options && field.options.length > 0) {
                                      <div class="mt-1 flex flex-wrap gap-1">
                                        @for (opt of field.options; track opt.value) {
                                          <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600 border border-slate-200">
                                            {{ opt.label }}
                                          </span>
                                        }
                                      </div>
                                    }
                                  </td>
                                  <td class="py-2.5 px-4 font-mono text-slate-600">{{ field.key }}</td>
                                  <td class="py-2.5 px-4">
                                    <span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-slate-100 text-slate-800 border border-slate-200/80">
                                      {{ field.type }}
                                    </span>
                                  </td>
                                  <td class="py-2.5 px-4">
                                    @if (field.required) {
                                      <span class="inline-flex items-center gap-1 font-semibold text-rose-600">
                                        <span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                        Yes (Mandatory)
                                      </span>
                                    } @else {
                                      <span class="text-slate-400">Optional</span>
                                    }
                                  </td>
                                  <td class="py-2.5 px-4 text-slate-600">{{ field.sectionName || '-' }}</td>
                                  <td class="py-2.5 px-4 text-center">
                                    @if (field.source === 'dynamic') {
                                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                        Dynamic
                                      </span>
                                    } @else {
                                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                                        Fixed System
                                      </span>
                                    }
                                  </td>
                                  @if (canUpdate() || canDelete()) {
                                    <td class="py-2.5 px-4 text-center">
                                      @if (field.source === 'dynamic') {
                                        <div class="flex items-center justify-center gap-1">
                                          <!-- Edit Dynamic Field Option (Available when user has PUT / Update permission) -->
                                          @if (canUpdate()) {
                                            <button
                                              appButton
                                              variant="ghost"
                                              size="sm"
                                              iconOnly
                                              type="button"
                                              class="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 w-7 h-7 rounded"
                                              title="Edit dynamic field"
                                              aria-label="Edit dynamic field"
                                              (click)="openEditFieldModal(step, field)"
                                            >
                                              <app-icon name="pencil" size="xs" />
                                            </button>
                                          }
                                          <!-- Cross / Delete Dynamic Field Option (Available when user has DELETE permission) -->
                                          @if (canDelete()) {
                                            <button
                                              appButton
                                              variant="ghost"
                                              size="sm"
                                              iconOnly
                                              type="button"
                                              class="text-rose-600 hover:text-rose-700 hover:bg-rose-50 w-7 h-7 rounded"
                                              title="Delete / Cross dynamic field"
                                              aria-label="Delete dynamic field"
                                              [disabled]="deletingFieldKey() === field.key"
                                              (click)="confirmDeleteDynamicField(step, field)"
                                            >
                                              <app-icon [name]="deletingFieldKey() === field.key ? 'spinner' : 'close'" size="xs" />
                                            </button>
                                          }
                                        </div>
                                      } @else {
                                        <span class="text-slate-300 font-mono text-[11px]" title="System fields cannot be altered or removed">—</span>
                                      }
                                    </td>
                                  }
                                </tr>
                              }
                            </tbody>
                          </table>
                        </div>
                      </div>
                    }
                  </div>
                }

                <!-- General Module Parameters (Fallback for non-step records) -->
                @if (formSteps().length === 0) {
                  <app-section-card title="Details">
                    <dl class="grid gap-3 sm:grid-cols-2 text-[13px]">
                      @for (f of recordFields(); track f.label) {
                        <div>
                          <dt class="text-slate-500">{{ f.label }}</dt>
                          <dd class="mt-0.5 font-medium text-slate-900 break-words">{{ f.value || '-' }}</dd>
                        </div>
                      }
                    </dl>
                  </app-section-card>
                }
              </div>
            } @else {
              <app-empty-state title="No data found" />
            }
          }
        }
        }
      </app-page-shell>
    }

    <!-- Roles > View: header action button to jump straight to Role Permissions filtered for this role -->
    <ng-template #roleHeaderActions let-item>
      <button
        appButton
        variant="outline"
        size="sm"
        type="button"
        (click)="goToAssignPermission(item)"
        class="inline-flex items-center gap-1.5"
      >
        <app-icon name="plus" size="sm" />
        <span>Assign New Permission</span>
      </button>
    </ng-template>

    <!-- Roles > View: who holds the role ("Save & Assign" opens this; permissions are edited via Assign New Permission) -->
    <ng-template #rolePermissions let-item>
      @defer {
        <app-role-users-panel [roleId]="item.id" />
      } @loading {
        <app-loader variant="content" text="Loading users" />
      }
    </ng-template>

    <!-- Roles table cell templates -->
    <ng-template #roleNameTpl let-item>
      <span class="font-semibold text-[#25212A] whitespace-nowrap">{{ item.name || item.roleTypeName || '—' }}</span>
    </ng-template>

    <ng-template #roleTypeTpl let-item>
      @let rType = (item.roleType || '').toString().trim();
      <span class="text-[13px] text-[#25212A] whitespace-nowrap">{{ rType || '—' }}</span>
    </ng-template>

    <ng-template #roleDescTpl let-item>
      @let desc = (item.description || '').toString().trim();
      <span
        class="block text-[13px] leading-relaxed min-w-[260px] max-w-[520px]"
        [class]="desc && desc !== '-' ? 'text-[#625663]' : 'text-[#89818A]'"
      >
        {{ desc && desc !== '-' ? desc : '—' }}
      </span>
    </ng-template>

    <ng-template #roleUserCountTpl let-item>
      @let count = +(item.userCount ?? 0);
      <span
        class="text-[13px] font-medium tabular-nums"
        [class]="count > 0 ? 'text-[#25212A]' : 'text-[#89818A]'"
      >
        {{ count }}
      </span>
    </ng-template>
  `
})
export class TableModulePageComponent {
  /** The Roles screen's permissions panel (config.viewExtra) and header action (config.viewHeaderActions). */
  private readonly rolePermissionsTpl = viewChild<TemplateRef<{ $implicit: ModuleItem }>>('rolePermissions');
  private readonly roleHeaderActionsTpl = viewChild<TemplateRef<{ $implicit: ModuleItem }>>('roleHeaderActions');
  private readonly roleNameTpl = viewChild<TemplateRef<unknown>>('roleNameTpl');
  private readonly roleTypeTpl = viewChild<TemplateRef<unknown>>('roleTypeTpl');
  private readonly roleDescTpl = viewChild<TemplateRef<unknown>>('roleDescTpl');
  private readonly roleUserCountTpl = viewChild<TemplateRef<unknown>>('roleUserCountTpl');
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly tableAccess = inject(TableAccessService);
  private readonly tableMetadata = inject(TableMetadataService);
  private readonly http = inject(HttpService);
  private readonly formApi = inject(FormManagerApiService);
  private readonly notifications = inject(NotificationService);
  private readonly popup = inject(PopupService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tableName = toSignal(this.route.paramMap.pipe(map(p => p.get('tableName') ?? '')), { initialValue: '' });
  protected readonly table = computed(() => this.tableAccess.table(this.tableName()));
  protected readonly label = computed(() => {
    const table = this.table();
    return table ? menuLabel(table) : humanizeTableName(this.tableName());
  });

  /** Returns true if the user has Add (POST) permission on this specific module / table */
  protected readonly canAdd = computed(() => {
    const t = this.table();
    return t ? t.methods.includes('POST') : false;
  });

  /** Returns true if the user has Edit / Update (PUT) permission on this specific module / table */
  protected readonly canUpdate = computed(() => {
    const t = this.table();
    return t ? t.methods.includes('PUT') : false;
  });

  /** Returns true if the user has Delete (DELETE) permission on this specific module / table */
  protected readonly canDelete = computed(() => {
    const t = this.table();
    return t ? t.methods.includes('DELETE') : false;
  });

  /** Returns true if the user has Edit or Add permission on this table or form */
  protected readonly canEdit = computed(() => {
    return this.canAdd() || this.canUpdate();
  });

  /**
   * The API path to read: the table's own `apiEndpoint` from GET /auth/permissions, whenever the role may GET it.
   * The frontend does not second-guess which endpoints are lists: whatever the endpoint answers is shown.
   */
  private readonly path = computed(() => {
    const table = this.table();
    return table?.methods.includes('GET') ? tableApiPath(table.apiEndpoint) : null;
  });

  protected readonly idleMessage = computed(() =>
    this.table()?.apiEndpoint
      ? 'The data source of this module is not a portal API path, so its records cannot be shown here.'
      : 'You have access to this module, but its screen has not been built in the portal yet.'
  );

  protected readonly reloadTrigger = signal<number>(0);
  protected readonly otrLookups = signal<OtrLookups>({ sectors: [], districts: [], states: [] });

  private readonly rawLoad = toSignal(
    toObservable(computed(() => ({ path: this.path(), reload: this.reloadTrigger() }))).pipe(
      distinctUntilChanged((a, b) => a.path === b.path && a.reload === b.reload),
      switchMap(({ path }) => {
        if (!path) return of<LoadState>({ status: 'idle' });
        if (path.startsWith('/otr/')) {
          this.http.call<unknown>(API_ENDPOINTS.OTR.LOOKUPS, { flags: { skipErrorToast: true } }).pipe(
            map(res => toLookups(res)),
            catchError(() => of<OtrLookups>({ sectors: [], districts: [], states: [] })),
            takeUntilDestroyed(this.destroyRef)
          ).subscribe(lookups => this.otrLookups.set(lookups));
        }
        // An endpoint whose policy lets this role send `filter` pages and filters on the backend: its first page is
        // asked with filter=true (the filter definitions); later pages and filter changes go without it.
        return this.acceptsBackendFilters(path).pipe(
          switchMap(({ backendFilters, dateFilters }) =>
            (backendFilters
              ? this.getPage(path, { page: 1, pageSize: SERVER_PAGE_SIZE, filters: {}, includeFilters: true })
              : this.get(path)
            ).pipe(map((res): LoadState => ({ status: 'ready', path, data: toModuleData(res), backendFilters, dateFilters })))
          ),
          // The backend's own answer, also for 403 / 404 / 405: never "screen not available" for an endpoint it has.
          catchError((error: unknown) =>
            of<LoadState>({ status: 'error', message: error instanceof ApiError ? error.message : 'Please try again later.' })
          ),
          startWith<LoadState>({ status: 'loading' })
        );
      })
    ),
    { initialValue: { status: 'idle' } as LoadState }
  );

  /** Prevents stale data from a previous module path from pairing with a newly selected module's header. */
  protected readonly load = computed<LoadState>(() => {
    const s = this.rawLoad();
    const path = this.path();
    if (!path) return { status: 'idle' };
    return s.status === 'ready' && s.path !== path ? { status: 'loading' } : s;
  });

  /** The masters' table for the module, when its records have an id to edit and delete by. */
  protected readonly crudConfig = computed<MasterCrudConfig<ModuleItem> | null>(() => {
    const s = this.load();
    if (s.status !== 'ready' || !s.data.rows) return null;
    const shape = moduleShape(s.data.rows);
    if (!shape) return null;
    // Untracked: only a new load may rebuild the config. A rebuilt config recreates the whole master page (the
    // @for above), which closes an open view. Permissions reload after a save (X-Permissions-Version), e.g. after
    // assigning a permission on Roles > Save & Assign, and must not throw the user back to the list.
    const config = untracked(() => this.buildConfig(s.path, s.data.rows!, shape, s.data.listActions ?? null));
    const paging = s.data.paging;
    if (!s.backendFilters || !paging) return config;

    // Backend paging and filters: no search / status of the screen's own, only what the backend sent.
    const path = s.path;
    const listActions = s.data.listActions ?? null;
    return {
      ...config,
      // The endpoint filters by createdFrom / createdTo / updatedFrom / updatedTo: the date range goes to the backend.
      serverDateFilter: !!s.dateFilters,
      serverPageSize: paging.pageSize || SERVER_PAGE_SIZE,
      serverInitial: {
        items: s.data.rows.map((raw, i) => toModuleItem(raw, i, shape, listActions)),
        totalCount: paging.totalCount,
        page: paging.page,
        pageSize: paging.pageSize,
        filters: s.data.filters ?? []
      },
      serverList: query =>
        this.getPage(path, query).pipe(
          map(res => {
            const data = toModuleData(res);
            const p = data.paging ?? { page: query.page, pageSize: query.pageSize, totalCount: (data.rows ?? []).length };
            // Each page carries its own list actions (they follow the role, not the page).
            const actions = data.listActions ?? listActions;
            return {
              items: (data.rows ?? []).map((raw, i) => toModuleItem(raw, i, shape, actions)),
              totalCount: p.totalCount,
              page: p.page,
              pageSize: p.pageSize,
              filters: data.filters ?? undefined
            };
          })
        )
    };
  });

  /**
   * True when the backend lets this role send `filter` on the endpoint (GET /permissions/table-metadata,
   * `availableFilters`). Cached per endpoint by TableMetadataService; false when it cannot be read.
   */
  private acceptsBackendFilters(path: string): Observable<{ backendFilters: boolean; dateFilters: boolean }> {
    const endpoint = path.startsWith('/api/') ? path : `/api${path}`;
    return this.tableMetadata.load(endpoint, this.tableName()).pipe(
      map(meta => ({
        backendFilters: this.tableMetadata.isFilterAllowed(meta, 'filter'),
        // AuditDateQuery on the backend (the list screens' date filter).
        dateFilters: this.tableMetadata.isFilterAllowed(meta, 'createdFrom') && this.tableMetadata.isFilterAllowed(meta, 'updatedFrom')
      })),
      catchError(() => of({ backendFilters: false, dateFilters: false }))
    );
  }


  /** One page of a backend-paged list: page, size, the selected filters, and `filter=true` only when asked. */
  private getPage(path: string, query: ServerListQuery): Observable<unknown> {
    const params: Record<string, string | number | boolean> = { ...query.filters, page: query.page, pageSize: query.pageSize };
    if (query.includeFilters) params['filter'] = true;
    return this.http.call<unknown>({ method: 'GET', url: path }, { params, flags: { skipErrorToast: true } });
  }

  protected readonly readOnlyColumns = computed(() => {
    const s = this.load();
    return s.status === 'ready' && s.data.rows ? moduleColumns(s.data.rows) : [];
  });
  protected readonly searchFields = computed(() => this.readOnlyColumns().map(c => c.key));

  protected readonly formTitle = computed(() => {
    const s = this.load();
    return s.status === 'ready' && s.data.record ? String(s.data.record['title'] ?? '') : '';
  });

  protected readonly formVersion = computed(() => {
    const s = this.load();
    return s.status === 'ready' && s.data.record && s.data.record['version'] ? Number(s.data.record['version']) : null;
  });

  protected readonly formDescription = computed(() => {
    const s = this.load();
    return s.status === 'ready' && s.data.record ? String(s.data.record['description'] ?? '') : '';
  });

  protected readonly recordFields = computed(() => {
    const s = this.load();
    return s.status === 'ready' && s.data.record ? moduleRecordFields(s.data.record) : [];
  });

  protected readonly formSteps = computed<FormStepSummary[]>(() => {
    const s = this.load();
    if (s.status !== 'ready' || !s.data.record) return [];
    const steps = s.data.record['steps'];
    if (!Array.isArray(steps)) return [];
    return steps.map((item, idx) => {
      const raw = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const stepKey = String(raw['stepKey'] ?? `step-${idx + 1}`);
      const stepTitle = String(raw['stepTitle'] ?? raw['title'] ?? `Step ${idx + 1}`);
      const stepSubtitle = raw['stepSubtitle'] ? String(raw['stepSubtitle']) : null;
      const hasDynamicForm = !!raw['hasDynamicForm'];
      const dynamicFormId = typeof raw['dynamicFormId'] === 'number' ? raw['dynamicFormId'] : null;
      const dynamicFormVersion = typeof raw['dynamicFormVersion'] === 'number' ? raw['dynamicFormVersion'] : null;
      const formLevelAttachKey = (raw['formLevelAttachKey'] || s.data.record?.['formLevelAttachKey']) ? String(raw['formLevelAttachKey'] || s.data.record?.['formLevelAttachKey']) : null;

      const fixedFieldsRaw = Array.isArray(raw['fixedFields']) ? (raw['fixedFields'] as Record<string, unknown>[]) : [];
      const dynamicSchema = raw['dynamicSchema'] && typeof raw['dynamicSchema'] === 'object' ? (raw['dynamicSchema'] as Record<string, unknown>) : null;
      const dynamicFieldsRaw = Array.isArray(dynamicSchema?.['fields']) ? (dynamicSchema!['fields'] as Record<string, unknown>[]) : [];

      const fields: StepFieldSummary[] = [
        ...fixedFieldsRaw.map(f => {
          const val = (f['validation'] && typeof f['validation'] === 'object') ? (f['validation'] as Record<string, unknown>) : {};
          const opts = Array.isArray(f['options']) ? (f['options'] as Record<string, unknown>[]).map(o => ({ label: String(o['label'] ?? o['value'] ?? ''), value: String(o['value'] ?? '') })) : undefined;
          return {
            key: String(f['fieldKey'] ?? ''),
            label: String(f['label'] ?? f['fieldKey'] ?? ''),
            fieldType: String(f['fieldType'] ?? 'text'),
            type: String(f['fieldType'] ?? 'text'),
            required: !!f['isRequired'],
            sectionName: f['sectionName'] ? String(f['sectionName']) : undefined,
            placeholder: f['placeholder'] ? String(f['placeholder']) : undefined,
            tooltip: f['tooltip'] ? String(f['tooltip']) : undefined,
            defaultValue: f['defaultValue'] ? String(f['defaultValue']) : undefined,
            colSpan: typeof f['colSpan'] === 'number' ? f['colSpan'] : 6,
            optionsText: opts ? opts.map(o => o.label).join(', ') : undefined,
            options: opts,
            minLength: typeof val['minLength'] === 'number' ? val['minLength'] : null,
            maxLength: typeof val['maxLength'] === 'number' ? val['maxLength'] : null,
            minValue: typeof val['minValue'] === 'number' ? val['minValue'] : null,
            maxValue: typeof val['maxValue'] === 'number' ? val['maxValue'] : null,
            regexPattern: val['regexPattern'] ? String(val['regexPattern']) : null,
            customErrorMessage: val['customErrorMessage'] ? String(val['customErrorMessage']) : null,
            allowedExtensions: val['allowedExtensions'] ? String(val['allowedExtensions']) : null,
            maxFileSizeMb: typeof val['maxFileSizeMb'] === 'number' ? val['maxFileSizeMb'] : null,
            visibilityCondition: f['visibilityCondition'] ? String(f['visibilityCondition']) : null,
            source: 'fixed' as const
          };
        }),
        ...dynamicFieldsRaw.map(f => {
          const val = (f['validation'] && typeof f['validation'] === 'object') ? (f['validation'] as Record<string, unknown>) : {};
          const opts = Array.isArray(f['options']) ? (f['options'] as Record<string, unknown>[]).map(o => ({ label: String(o['label'] ?? o['value'] ?? ''), value: String(o['value'] ?? '') })) : undefined;
          return {
            key: String(f['fieldKey'] ?? ''),
            label: String(f['label'] ?? f['fieldKey'] ?? ''),
            fieldType: String(f['fieldType'] ?? 'text'),
            type: String(f['fieldType'] ?? 'text'),
            required: !!f['isRequired'],
            sectionName: f['sectionName'] ? String(f['sectionName']) : undefined,
            placeholder: f['placeholder'] ? String(f['placeholder']) : undefined,
            tooltip: f['tooltip'] ? String(f['tooltip']) : undefined,
            defaultValue: f['defaultValue'] ? String(f['defaultValue']) : undefined,
            colSpan: typeof f['colSpan'] === 'number' ? f['colSpan'] : 12,
            displayOrder: typeof f['displayOrder'] === 'number' ? f['displayOrder'] : undefined,
            optionsText: opts ? opts.map(o => o.label).join(', ') : undefined,
            options: opts,
            minLength: typeof val['minLength'] === 'number' ? val['minLength'] : null,
            maxLength: typeof val['maxLength'] === 'number' ? val['maxLength'] : null,
            minValue: typeof val['minValue'] === 'number' ? val['minValue'] : null,
            maxValue: typeof val['maxValue'] === 'number' ? val['maxValue'] : null,
            regexPattern: val['regexPattern'] ? String(val['regexPattern']) : null,
            customErrorMessage: val['customErrorMessage'] ? String(val['customErrorMessage']) : null,
            allowedExtensions: val['allowedExtensions'] ? String(val['allowedExtensions']) : null,
            maxFileSizeMb: typeof val['maxFileSizeMb'] === 'number' ? val['maxFileSizeMb'] : null,
            visibilityCondition: f['visibilityCondition'] ? String(f['visibilityCondition']) : null,
            source: 'dynamic' as const
          };
        })
      ];

      // Group fields by section for the interactive form view
      const sectionMap = new Map<string, StepFieldSummary[]>();
      for (const field of fields) {
        const sec = field.sectionName || 'General Details';
        if (!sectionMap.has(sec)) {
          sectionMap.set(sec, []);
        }
        sectionMap.get(sec)!.push(field);
      }

      const sections: StepSectionGroup[] = Array.from(sectionMap.entries()).map(([sectionTitle, sFields]) => ({
        sectionTitle,
        fields: sFields
      }));

      return {
        stepKey,
        stepTitle,
        stepSubtitle,
        hasDynamicForm,
        dynamicFormId,
        dynamicFormVersion,
        formLevelAttachKey,
        fieldCount: fields.length,
        sections,
        fields
      };
    });
  });

  protected readonly totalFieldCount = computed(() => {
    return this.formSteps().reduce((acc, step) => acc + step.fieldCount, 0);
  });

  protected readonly totalDynamicFieldCount = computed(() => {
    return this.formSteps().reduce((acc, step) => acc + step.fields.filter(f => f.source === 'dynamic').length, 0);
  });

  // ---------------- View Mode: Interactive Filling Form vs Schema Specification ----------------
  protected readonly activeViewMode = signal<'form' | 'spec'>('form');
  protected readonly currentFillingStepIndex = signal<number>(0);
  protected readonly liveFormValues = signal<Record<string, any>>({});
  protected readonly liveFormFiles = signal<Record<string, any>>({});
  protected readonly liveFormErrors = signal<Record<string, string>>({});

  protected readonly stepperSteps = computed<StepperStep[]>(() => {
    return this.formSteps().map(s => ({
      label: s.stepTitle,
      description: s.stepSubtitle || undefined
    }));
  });

  protected readonly activeFillingStep = computed<FormStepSummary | null>(() => {
    const steps = this.formSteps();
    const idx = this.currentFillingStepIndex();
    return steps[idx] ?? steps[0] ?? null;
  });

  goToFillingStep(stepNum: number): void {
    if (stepNum >= 1 && stepNum <= this.formSteps().length) {
      this.currentFillingStepIndex.set(stepNum - 1);
    }
  }

  nextFillingStep(): void {
    const nextIdx = this.currentFillingStepIndex() + 1;
    if (nextIdx < this.formSteps().length) {
      this.currentFillingStepIndex.set(nextIdx);
    }
  }

  previousFillingStep(): void {
    const prevIdx = this.currentFillingStepIndex() - 1;
    if (prevIdx >= 0) {
      this.currentFillingStepIndex.set(prevIdx);
    }
  }

  updateFieldValue(key: string, val: any): void {
    this.liveFormValues.update(curr => ({ ...curr, [key]: val }));
    const field = this.activeFillingStep()?.fields.find(f => f.key === key);
    if (field) this.validateLiveField(field, val);
  }

  getFieldValue(key: string): any {
    return this.liveFormValues()[key] ?? '';
  }

  getFieldError(key: string): string | undefined {
    return this.liveFormErrors()[key];
  }

  protected readonly todayIso = localTodayIso();

  private validateLiveField(field: StepFieldSummary, val: unknown): void {
    const isRegDate = field.fieldType === 'date' && field.key === 'dateOfRegistration';
    const err = validateFormFieldInput(
      {
        key: field.key,
        label: field.label,
        type: field.fieldType,
        required: field.required,
        validation: {
          minLength: field.minLength ?? null,
          maxLength: field.maxLength ?? null,
          minValue: field.minValue ?? null,
          maxValue: field.maxValue ?? null,
          regexPattern: field.regexPattern ?? null,
          customErrorMessage: field.customErrorMessage ?? null,
          allowedExtensions: field.allowedExtensions ?? null,
          maxFileSizeMb: field.maxFileSizeMb ?? null
        }
      },
      val,
      isRegDate ? { minDate: '1900-01-01', maxDate: this.todayIso } : {}
    );
    this.liveFormErrors.update(curr => {
      const next = { ...curr };
      if (err) next[field.key] = err;
      else delete next[field.key];
      return next;
    });
  }

  handleFileSelected(key: string, file: File): void {
    const field = this.activeFillingStep()?.fields.find(f => f.key === key);
    if (field) {
      this.validateLiveField(field, file);
      if (this.liveFormErrors()[key]) return;
    }
    this.liveFormFiles.update(curr => ({
      ...curr,
      [key]: {
        fileName: file.name,
        fileSize: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
        uploadDate: new Date().toLocaleDateString('en-GB'),
        status: 'uploaded'
      }
    }));
  }

  removeFile(key: string): void {
    this.liveFormFiles.update(curr => {
      const copy = { ...curr };
      delete copy[key];
      return copy;
    });
    const field = this.activeFillingStep()?.fields.find(f => f.key === key);
    if (field) this.validateLiveField(field, null);
  }

  getFileDoc(key: string): any {
    return this.liveFormFiles()[key] ?? null;
  }

  formatSelectItems(field: StepFieldSummary): { value: string; label: string }[] {
    if (field.options && field.options.length > 0) {
      return field.options;
    }
    if (field.optionsText && field.optionsText.trim()) {
      return field.optionsText.split(',').map(item => {
        const trimmed = item.trim();
        if (trimmed.includes(':')) {
          const [val, lbl] = trimmed.split(':').map(x => x.trim());
          return { value: val, label: lbl || val };
        }
        return { value: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_'), label: trimmed };
      }).filter(o => !!o.label);
    }
    // Fallback options for common standard select fields
    if (field.key === 'isGstRegistered' || field.key === 'isMsmeRegistered') {
      return [
        { value: 'Yes', label: 'Yes' },
        { value: 'No', label: 'No' }
      ];
    }
    if (field.key === 'natureOfEntity') {
      return [
        { value: 'SOCIETY', label: 'SOCIETY' },
        { value: 'PUBLIC LIMITED', label: 'PUBLIC LIMITED' },
        { value: 'PRIVATE LIMITED', label: 'PRIVATE LIMITED' },
        { value: 'TRUST', label: 'TRUST' },
        { value: 'GOVERNMENT ORGANIZATION', label: 'GOVERNMENT ORGANIZATION' }
      ];
    }
    if (field.key === 'nsdcPartner') {
      return [
        { value: 'Funded Partner', label: 'Funded Partner' },
        { value: 'Non-Funded Partner', label: 'Non-Funded Partner' },
        { value: 'Not Applicable', label: 'Not Applicable' }
      ];
    }
    if (field.key === 'stateOfRegistration' || field.key === 'registeredState' || field.key === 'officeState' || field.key === 'state') {
      return [
        { value: 'Rajasthan', label: 'Rajasthan' }
      ];
    }
    if (field.key === 'registeredDistrict' || field.key === 'officeDistrict') {
      const districts = this.otrLookups().districts;
      if (districts.length > 0) {
        const stateKey = field.key === 'officeDistrict' ? 'officeState' : 'registeredState';
        const selectedState = String(this.liveFormValues()[stateKey] ?? '').trim().toLowerCase();
        const filtered = selectedState
          ? districts.filter(d => d.state.toLowerCase() === selectedState)
          : districts;
        return filtered.map(d => ({ value: d.name, label: d.name }));
      }
      return [];
    }
    if (field.key === 'preferredSectorIds' || field.key === 'preferredSector') {
      return this.otrLookups().sectors.map(s => ({ value: String(s.id), label: s.name }));
    }
    if (field.key === 'designation') {
      return [
        { value: 'Managing Director (MD)', label: 'Managing Director (MD)' },
        { value: 'Chief Executive Officer (CEO)', label: 'Chief Executive Officer (CEO)' },
        { value: 'Director / Partner', label: 'Director / Partner' },
        { value: 'Authorized Representative', label: 'Authorized Representative' },
        { value: 'General Manager (GM)', label: 'General Manager (GM)' }
      ];
    }
    if (field.key === 'identityDocumentType') {
      return [
        { value: 'Aadhaar Card', label: 'Aadhaar Card' },
        { value: 'PAN Card', label: 'PAN Card' },
        { value: 'Voter ID Card', label: 'Voter ID Card' },
        { value: 'Passport', label: 'Passport' }
      ];
    }
    if (field.key === 'bankName') {
      return [
        { value: 'State Bank of India', label: 'State Bank of India' },
        { value: 'Punjab National Bank', label: 'Punjab National Bank' },
        { value: 'Bank of Baroda', label: 'Bank of Baroda' },
        { value: 'HDFC Bank', label: 'HDFC Bank' },
        { value: 'ICICI Bank', label: 'ICICI Bank' },
        { value: 'Axis Bank', label: 'Axis Bank' }
      ];
    }
    return [
      { value: 'Option 1', label: 'Option 1' },
      { value: 'Option 2', label: 'Option 2' }
    ];
  }

  // ---------------- Filter & Search State ----------------
  protected searchQuery = '';
  protected readonly originFilter = signal<'all' | 'fixed' | 'dynamic'>('all');

  protected readonly filteredSteps = computed<FormStepSummary[]>(() => {
    const steps = this.formSteps();
    const query = this.searchQuery.trim().toLowerCase();
    const origin = this.originFilter();

    if (!query && origin === 'all') {
      return steps;
    }

    return steps.map(step => {
      const matchingFields = step.fields.filter(f => {
        if (origin !== 'all' && f.source !== origin) {
          return false;
        }
        if (!query) {
          return true;
        }
        return (
          f.label.toLowerCase().includes(query) ||
          f.key.toLowerCase().includes(query) ||
          (f.sectionName && f.sectionName.toLowerCase().includes(query)) ||
          f.type.toLowerCase().includes(query)
        );
      });

      return {
        ...step,
        fields: matchingFields
      };
    });
  });

  // ---------------- Add / Edit Dynamic Field Modal State ----------------
  protected readonly activeModalStep = signal<FormStepSummary | null>(null);
  protected readonly editingField = signal<StepFieldSummary | null>(null);
  protected readonly modalSaving = signal<boolean>(false);
  protected readonly modalError = signal<string | null>(null);
  protected readonly deletingFieldKey = signal<string | null>(null);

  protected readonly modalSubtitle = computed(() => {
    const step = this.activeModalStep();
    const attachKey = step?.formLevelAttachKey || (step ? `otr-${step.stepKey.toLowerCase()}` : '');
    const keyInfo = attachKey ? ` (Parent Key: ${attachKey})` : '';
    return this.editingField()
      ? `Update existing dynamic field settings and configuration${keyInfo}`
      : `This field will be added dynamically to this step schema in Form Manager${keyInfo}`;
  });

  protected newFieldLabel = '';
  protected newFieldKey = '';
  protected newFieldType = 'text';
  protected newFieldPlaceholder = '';
  protected newFieldTooltip = '';
  protected newFieldDefaultValue = '';
  protected newFieldColSpan: number = 6;
  protected newFieldRequired = false;
  protected newFieldSection = '';
  protected newFieldOptionsText = '';
  protected newFieldMinLength: number | null = null;
  protected newFieldMaxLength: number | null = null;
  protected newFieldMinValue: number | null = null;
  protected newFieldMaxValue: number | null = null;
  protected newFieldRegexPattern = '';
  protected newFieldCustomErrorMessage = '';
  protected newFieldAllowedExtensions = '';
  protected readonly formatExtensionList = formatExtensionList;
  protected newFieldMaxFileSizeMb: number | null = null;
  protected newFieldVisibilityCondition = '';
  protected readonly fieldTypes = FIELD_TYPE_CHOICES;

  hasOptions(fieldType: string): boolean {
    const t = fieldType.toLowerCase();
    return t === 'select' || t === 'multiselect' || t === 'radio' || t === 'checkbox_group';
  }

  hasLengthRules(fieldType: string): boolean {
    const t = fieldType.toLowerCase();
    return t === 'text' || t === 'textarea' || t === 'password' || t === 'tel' || t === 'email';
  }

  isNumberType(fieldType: string): boolean {
    const t = fieldType.toLowerCase();
    return t === 'number' || t === 'currency' || t === 'percent';
  }

  isFileType(fieldType: string): boolean {
    const t = fieldType.toLowerCase();
    return t === 'file' || t === 'photo' || t === 'signature';
  }

  protected isKeyUserEdited = false;
  protected fieldKeyTimestampSuffix = '';

  openEditFieldModal(step: FormStepSummary, field: StepFieldSummary): void {
    this.activeModalStep.set(step);
    this.editingField.set(field);
    this.modalError.set(null);
    this.isKeyUserEdited = true;
    this.fieldKeyTimestampSuffix = '';
    this.newFieldLabel = field.label;
    this.newFieldKey = field.key;
    this.newFieldType = field.fieldType || field.type || 'text';
    this.newFieldPlaceholder = field.placeholder || '';
    this.newFieldTooltip = field.tooltip || '';
    this.newFieldDefaultValue = field.defaultValue || '';
    this.newFieldColSpan = field.colSpan ?? 6;
    this.newFieldRequired = field.required;
    this.newFieldSection = field.sectionName || '';
    this.newFieldOptionsText = field.optionsText || (field.options ? field.options.map(o => o.label).join(', ') : '');
    this.newFieldMinLength = field.minLength ?? null;
    this.newFieldMaxLength = field.maxLength ?? null;
    this.newFieldMinValue = field.minValue ?? null;
    this.newFieldMaxValue = field.maxValue ?? null;
    this.newFieldRegexPattern = field.regexPattern || '';
    this.newFieldCustomErrorMessage = field.customErrorMessage || '';
    this.newFieldAllowedExtensions = field.allowedExtensions || '';
    this.newFieldMaxFileSizeMb = field.maxFileSizeMb ?? null;
    this.newFieldVisibilityCondition = field.visibilityCondition || '';
  }

  openAddFieldModal(step: FormStepSummary): void {
    this.activeModalStep.set(step);
    this.editingField.set(null);
    this.modalError.set(null);
    this.isKeyUserEdited = false;
    // Generate a compact timestamp suffix e.g. "291655" (day + time or last 4-6 digits of timestamp) to ensure key is unique
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    this.fieldKeyTimestampSuffix = `${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    this.newFieldLabel = '';
    this.newFieldKey = '';
    this.newFieldType = 'text';
    this.newFieldPlaceholder = '';
    this.newFieldTooltip = '';
    this.newFieldDefaultValue = '';
    this.newFieldColSpan = 6;
    this.newFieldRequired = false;
    this.newFieldSection = step.sections.length > 0 ? step.sections[0].sectionTitle : 'General Details';
    this.newFieldOptionsText = '';
    this.newFieldMinLength = null;
    this.newFieldMaxLength = null;
    this.newFieldMinValue = null;
    this.newFieldMaxValue = null;
    this.newFieldRegexPattern = '';
    this.newFieldCustomErrorMessage = '';
    this.newFieldAllowedExtensions = '';
    this.newFieldMaxFileSizeMb = null;
    this.newFieldVisibilityCondition = '';
  }

  closeAddFieldModal(): void {
    this.activeModalStep.set(null);
    this.editingField.set(null);
    this.modalError.set(null);
    this.isKeyUserEdited = false;
    this.fieldKeyTimestampSuffix = '';
  }

  onModalLabelChange(): void {
    if (this.editingField() || this.isKeyUserEdited) return;
    const baseSlug = this.newFieldLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!baseSlug) {
      this.newFieldKey = '';
      return;
    }

    // Append unique timestamp suffix to make field key guaranteed unique
    this.newFieldKey = this.fieldKeyTimestampSuffix
      ? `${baseSlug}_${this.fieldKeyTimestampSuffix}`
      : baseSlug;
  }

  onKeyManuallyEdited(): void {
    this.isKeyUserEdited = true;
  }

  async confirmDeleteDynamicField(step: FormStepSummary, field: StepFieldSummary): Promise<void> {
    const message = `Are you sure you want to remove the dynamic field '${field.label}' (${field.key})?`;
    const confirmed = this.popup
      ? await this.popup.confirm({
        title: 'Remove Dynamic Field',
        message,
        confirmLabel: 'Remove',
        variant: 'danger'
      })
      : confirm(message);
    if (!confirmed) {
      return;
    }
    this.deletingFieldKey.set(field.key);

    // If viewing the OTR form (/api/otr/form), use the dedicated step fields endpoint
    const isOtr = this.isOtrForm();
    const deleteOp$ = isOtr
      ? this.http.call<unknown>({
        method: 'DELETE',
        url: otrStepFieldsUrl(step.stepKey, field.key)
      })
      : this.formApi.get(step.formLevelAttachKey || `otr-${step.stepKey.toLowerCase()}`).pipe(
        switchMap(existingForm => {
          const currentFields = existingForm.activeSchema?.fields ?? [];
          const updatedFields = currentFields.filter(f => f.fieldKey !== field.key);
          const newSchema: FormManagerSchema = {
            title: existingForm.activeSchema?.title || `${step.stepTitle} Dynamic Form`,
            description: existingForm.activeSchema?.description || `Custom dynamic fields for ${step.stepTitle}`,
            fields: updatedFields
          };

          return this.formApi.update(existingForm.id, {
            title: existingForm.title,
            moduleName: existingForm.moduleName || 'OTR',
            description: existingForm.description,
            newSchema,
            changelog: `Removed dynamic field '${field.label}' (${field.key})`
          });
        })
      );

    deleteOp$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.deletingFieldKey.set(null);
        this.notifications.success(`Dynamic field '${field.label}' removed from ${step.stepTitle}.`);
        this.reloadTrigger.update(n => n + 1);
      },
      error: (err: unknown) => {
        this.deletingFieldKey.set(null);
        this.notifications.error(err instanceof ApiError ? err.message : 'Failed to delete dynamic field.');
      }
    });
  }

  /** The OTR form (/api/otr/form): its fields are saved through the OTR step endpoints, not the Form Manager. */
  private isOtrForm(): boolean {
    // path() is the table's endpoint without the /api base (tableApiPath), e.g. "/otr/form".
    return this.tableName() === 'OtrForm' || /\/otr\/form\/?$/i.test(this.path() ?? '');
  }

  saveDynamicField(step: FormStepSummary): void {
    if (this.modalSaving()) return;
    const label = this.newFieldLabel.trim();
    const key = this.newFieldKey.trim();
    if (!label || !key) {
      this.modalError.set('Field label and key are required.');
      return;
    }

    this.modalSaving.set(true);
    this.modalError.set(null);

    const formKey = step.formLevelAttachKey || `otr-${step.stepKey.toLowerCase()}`;
    const isEdit = this.editingField() !== null;
    const existingFieldData = this.editingField();

    // Parse options from optionsText (comma-separated, e.g. "Yes, No" or "label:value")
    let formattedOptions: { label: string; value: string }[] = [];
    if (this.hasOptions(this.newFieldType)) {
      formattedOptions = this.newFieldOptionsText
        .split(',')
        .map(item => item.trim())
        .filter(item => !!item)
        .map(item => {
          if (item.includes(':')) {
            const [val, lbl] = item.split(':').map(x => x.trim());
            return { value: val, label: lbl || val };
          }
          return { value: item.toLowerCase().replace(/[^a-z0-9]+/g, '_'), label: item };
        });
    }

    // Prepare validation object
    const validation = {
      minLength: this.newFieldMinLength,
      maxLength: this.newFieldMaxLength,
      minValue: this.newFieldMinValue,
      maxValue: this.newFieldMaxValue,
      regexPattern: this.newFieldRegexPattern.trim() || null,
      customErrorMessage: this.newFieldCustomErrorMessage.trim() || null,
      allowedExtensions: formatExtensionList(this.newFieldAllowedExtensions) || null,
      maxFileSizeMb: this.newFieldMaxFileSizeMb
    };

    const hasAnyValidation = Object.values(validation).some(v => v !== null && v !== undefined && v !== '');

    const newField: FormManagerField = {
      fieldKey: key,
      label,
      fieldType: this.newFieldType,
      placeholder: this.newFieldPlaceholder.trim() || null,
      defaultValue: this.newFieldDefaultValue.trim() || null,
      tooltip: this.newFieldTooltip.trim() || null,
      isRequired: this.newFieldRequired,
      displayOrder: existingFieldData?.displayOrder ?? (step.fields.length + 1),
      colSpan: this.newFieldColSpan ?? 6,
      sectionName: this.newFieldSection.trim() || null,
      options: formattedOptions.length > 0 ? formattedOptions : undefined,
      validation: hasAnyValidation ? validation : null,
      visibilityCondition: this.newFieldVisibilityCondition.trim() || null
    };

    // If viewing OTR form (/api/otr/form), post directly to the dedicated OTR steps fields endpoint
    const isOtr = this.isOtrForm();
    const saveOp$ = isOtr
      ? this.http.call<unknown>(
        { method: 'POST', url: otrStepFieldsUrl(step.stepKey) },
        { body: newField }
      )
      : this.formApi.get(formKey).pipe(
        switchMap(existingForm => {
          const currentFields = existingForm.activeSchema?.fields ?? [];
          let updatedFields: FormManagerField[];
          if (isEdit) {
            updatedFields = currentFields.map(f => (f.fieldKey === key ? newField : f));
            if (!updatedFields.some(f => f.fieldKey === key)) {
              updatedFields.push(newField);
            }
          } else {
            updatedFields = [...currentFields, newField];
          }

          const newSchema: FormManagerSchema = {
            title: existingForm.activeSchema?.title || `${step.stepTitle} Dynamic Form`,
            description: existingForm.activeSchema?.description || `Custom dynamic fields for ${step.stepTitle}`,
            fields: updatedFields
          };

          return this.formApi.update(existingForm.id, {
            title: existingForm.title,
            moduleName: existingForm.moduleName || 'OTR',
            description: existingForm.description,
            newSchema,
            changelog: isEdit
              ? `Updated dynamic field '${label}' (${key}) via module view`
              : `Added dynamic field '${label}' (${key}) via module view`
          });
        }),
        catchError((err: unknown) => {
          if (err instanceof ApiError && err.status === 404) {
            const initialSchema: FormManagerSchema = {
              title: `${step.stepTitle} Extra Details`,
              description: `Extra dynamic fields configured for ${step.stepTitle}`,
              fields: [newField]
            };
            return this.formApi.create({
              formKey,
              title: `${step.stepTitle} Custom Fields`,
              moduleName: 'OTR',
              description: `Dynamic form extension for step ${step.stepTitle}`,
              schema: initialSchema
            });
          }
          throw err;
        })
      );

    saveOp$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.modalSaving.set(false);
        this.notifications.success(
          isEdit
            ? `Dynamic field '${label}' updated successfully.`
            : `Dynamic field '${label}' added successfully to ${step.stepTitle}.`
        );
        this.closeAddFieldModal();
        this.reloadTrigger.update(n => n + 1);
      },
      error: (err: unknown) => {
        this.modalSaving.set(false);
        this.modalError.set(err instanceof ApiError ? err.message : 'Failed to save dynamic field. Please try again.');
      }
    });
  }

  printDocumentation(): void {
    window.print();
  }

  private get(path: string): Observable<unknown> {
    return this.http.call<unknown>({ method: 'GET', url: path }, { flags: { skipErrorToast: true } });
  }

  /**
   * `listActions`: the actions the list response sent (null when none). Their record templates (`/api/news/{id}`)
   * become each row's buttons; `add` / `create` drives Add (undefined: no list actions, Add follows the permission;
   * null: actions without a create, Add hidden).
   */
  private buildConfig(
    path: string, firstRows: ModuleRowList, shape: ModuleShape, listActions: ApiActions | null
  ): MasterCrudConfig<ModuleItem> {
    const tableName = this.tableName();
    const label = this.label();
    const entity = entityName(label);
    const createAction: ApiAction | null | undefined = listActions ? createActionOf(listActions) : undefined;
    const normalize = (raw: unknown, i: number) => toModuleItem(raw, i, shape, listActions);
    const fields: MasterFieldConfig<ModuleItem>[] = shape.fields.map(f => ({
      key: f.key,
      label: f.label,
      type: f.kind === 'flag' ? 'select' : f.kind === 'number' ? 'number' : f.kind === 'textarea' ? 'textarea' : 'text',
      options: f.kind === 'flag' ? ['Yes', 'No'] : undefined,
      rows: f.kind === 'textarea' ? 3 : undefined,
      colSpan: f.kind === 'textarea' ? 3 : 1,
      placeholder: f.kind === 'flag' ? undefined : `Enter ${f.label.toLowerCase()}`
    }));
    return {
      dataKey: `MODULE_${tableName}`,
      permissionTable: tableName,
      repository: this.repository(path, firstRows, normalize, createAction ?? null),
      createAction,
      entityLabel: entity,
      title: label,
      subtitle: this.table()?.description || undefined,
      searchPlaceholder: `Search ${label.toLowerCase()}...`,
      searchFields: shape.columns.map(c => c.key).filter(k => k !== 'sNo' && k !== 'status'),
      itemUnit: 'records',
      columns: shape.columns,
      viewColumns: shape.fields.map(f => ({ key: f.key, label: f.label })),
      hasStatus: !!shape.activeKey,
      hideStatusToggle: !shape.activeKey,
      // A record's own "status" action gets the record's flag back, e.g. News { status: true }.
      statusBody: shape.activeKey ? (active: boolean) => ({ [shape.activeKey!]: active }) : undefined,
      showDeleteAction: true,
      reloadAfterSave: true,
      fields,
      addForm: this.addFormLoader(path, createAction ?? null, tableName.toLowerCase() === 'roles' ? ['name', 'roleTypeName'] : undefined),
      createDefaults: () => moduleDefaults(shape),
      buildPayload: (form: Record<string, unknown>) =>
        Object.fromEntries(shape.fields.map(f => [f.key, form[f.key]])) as Partial<ModuleItem>,
      normalizer: normalize,
      toApiPayload: (payload, current) => toModuleBody(shape, payload as Record<string, unknown>, current),
      deleteConfirmText: () => `Are you sure you want to delete this ${entity.toLowerCase()}?`,
      ...this.roleUiConfig(tableName, shape),
      ...this.rolePermissionsConfig(tableName)
    };
  }

  /**
   * Roles table UI polish: crisp single-line role names, plain-text Role Type and
   * centered tabular-nums User Count, and readable description wrapping.
   */
  private roleUiConfig(tableName: string, shape: ModuleShape): Partial<MasterCrudConfig<ModuleItem>> {
    if (tableName.toLowerCase() !== 'roles') return {};
    const columns = shape.columns.map(col => {
      if (col.key === 'userCount') return { ...col, align: 'center' as const, width: 'w-28' };
      if (col.key === 'roleType') return { ...col, align: 'center' as const, width: 'w-32' };
      if (col.key === 'name' || col.key === 'roleTypeName') return { ...col, cellClass: 'whitespace-nowrap' };
      return col;
    });
    const customTemplates: Record<string, TemplateRef<unknown>> = {};
    const nameTpl = this.roleNameTpl();
    const typeTpl = this.roleTypeTpl();
    const descTpl = this.roleDescTpl();
    const countTpl = this.roleUserCountTpl();
    if (nameTpl) customTemplates['name'] = nameTpl;
    if (typeTpl) customTemplates['roleType'] = typeTpl;
    if (descTpl) customTemplates['description'] = descTpl;
    if (countTpl) customTemplates['userCount'] = countTpl;
    return { columns, customTemplates };
  }

  /**
   * Roles: "Save & Assign" on Add opens the new role's details, where its permissions are shown and assigned
   * (the Role Permissions screen embedded for that role). Only with the RolePermissions rights it needs.
   */
  private rolePermissionsConfig(tableName: string): Partial<MasterCrudConfig<ModuleItem>> {
    if (tableName.toLowerCase() !== 'roles' || !this.tableAccess.can('RolePermissions', 'GET')) return {};
    return {
      saveAndViewLabel: this.tableAccess.can('RolePermissions', 'POST') ? 'Save & Assign' : undefined,
      // Straight to assigning the new role's permissions (the role already chosen there).
      afterSaveAndView: role => this.goToAssignPermission(role),
      viewHeaderActions: () => this.roleHeaderActionsTpl(),
      viewExtra: () => this.rolePermissionsTpl()
    };
  }

  protected goToAssignPermission(item: ModuleItem): void {
    const roleName = String(item['name'] ?? item['roleTypeName'] ?? '').trim();
    void this.router.navigate(['/admin/master/permission'], {
      queryParams: {
        ...(item.id ? { roleId: item.id } : {}),
        ...(roleName ? { roleName } : {})
      }
    });
  }

  /**
   * CRUD on the table's endpoint: GET / POST `path`, PUT / DELETE `path/{id}`. Create goes through the list's own
   * create action when the backend sent one; rows with their own actions are edited / deleted through those by the
   * master table.
   */
  private repository(
    path: string, firstRows: ModuleRowList, normalize: (raw: unknown, i: number) => ModuleItem, createAction: ApiAction | null
  ): ResourceRepository<ModuleItem> {
    let cached: ModuleRowList | null = firstRows;
    const byId = (id: string | number) => `${path}/${encodeURIComponent(String(id))}`;
    const rowsOf = (res: unknown) => (toModuleData(res).rows ?? []).map(normalize);
    const one = (res: unknown) => normalize(toModuleData(res).record ?? {}, 0);
    const getAll = () => {
      if (cached) {
        const rows = cached.map(normalize);
        cached = null;
        return of(rows);
      }
      return this.http.call<unknown>({ method: 'GET', url: path }).pipe(map(rowsOf));
    };
    return {
      getAll,
      list: () => getAll().pipe(map(items => ({ items, total: items.length, page: 1, pageSize: items.length, totalPages: 1 }))),
      getById: id => this.http.call<unknown>({ method: 'GET', url: byId(id) }).pipe(map(one)),
      create: body => {
        const reqBody = path.toLowerCase() === '/news' ? this.toNewsFormData(body as Record<string, unknown>) : body;
        const endpoint = createAction ? actionEndpoint(createAction) : { method: 'POST' as const, url: path };
        return this.http.call<unknown>(endpoint, { body: reqBody }).pipe(map(one));
      },
      update: (id, body) => this.http.call<unknown>({ method: 'PUT', url: byId(id) }, { body }).pipe(map(one)),
      delete: id => this.http.call<unknown>({ method: 'DELETE', url: byId(id) }).pipe(map(() => true))
    };
  }

  /**
   * The Add form from GET `path/form` (e.g. /api/news/form: fields, validation, defaults, submit action), read once
   * per table when Add is first clicked. Null when the endpoint has no form (the guessed fields are used then).
   */
  private addFormLoader(
    path: string,
    createAction: ApiAction | null,
    lockedOnEditKeys?: string[]
  ): () => Observable<MasterAddForm | null> {
    let cached: MasterAddForm | null | undefined;
    const locked = lockedOnEditKeys ? new Set(lockedOnEditKeys) : null;
    return () => {
      if (cached !== undefined) return of(cached);
      return this.http.call<unknown>({ method: 'GET', url: `${path}/form` }, { flags: { skipErrorToast: true } }).pipe(
        map(res => toModuleFormSchema(res)),
        map(schema => {
          cached = schema
            ? {
              title: schema.title,
              fields: locked
                ? schema.fields.map(f => (locked.has(f.key) ? { ...f, lockedOnEdit: true } : f))
                : schema.fields,
              defaults: schema.defaults,
              submit: (values, target) => {
                const action = target ?? schema.submitAction ?? createAction;
                const endpoint = action ? actionEndpoint(action) : { method: 'POST' as const, url: path };
                return this.http.call<unknown>(endpoint, { body: toModuleFormBody(schema, values) });
              }
            }
            : null;
          return cached;
        }),
        // Not cached: a failed read is tried again on the next Add.
        catchError(() => of(null))
      );
    };
  }

  private toNewsFormData(body: Record<string, unknown>): FormData {
    const fd = new FormData();
    const title = String(body['title'] ?? body['Title'] ?? '').trim();
    if (title) fd.append('Title', title);
    const content = body['content'] ?? body['Content'];
    if (typeof content === 'string' && content.trim()) fd.append('Content', content.trim());
    const status = body['status'] ?? body['Status'];
    if (status !== undefined && status !== null) {
      fd.append('Status', String(status === true || String(status).toLowerCase() === 'active' || String(status).toLowerCase() === 'true'));
    }
    const link = body['attachmentUrl'] ?? body['AttachmentUrl'] ?? body['attachmentLink'] ?? body['AttachmentLink'];
    if (typeof link === 'string' && link.trim()) fd.append('AttachmentLink', link.trim());
    return fd;
  }
}

type ModuleRowList = ModuleRow[];

/**
 * The OTR step fields endpoint (backend OtrController: POST / DELETE /api/otr/form/steps/{stepKey}/fields[/{fieldKey}]).
 * Relative to the API base: `http.call` adds `/api` itself, so a path starting with `/api/` would call `/api/api/...`.
 */
function otrStepFieldsUrl(stepKey: string, fieldKey?: string): string {
  const base = `/otr/form/steps/${encodeURIComponent(stepKey)}/fields`;
  return fieldKey ? `${base}/${encodeURIComponent(fieldKey)}` : base;
}
