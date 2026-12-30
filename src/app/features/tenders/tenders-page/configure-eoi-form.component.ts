import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { EoiFormOptions } from '../services/eoi-config.model';
import { schemeFinanceFor } from '../services/eoi-config.util';
import { FormsModule } from '@angular/forms';
import { EoiAttachment, EoiDocumentUpload, EoiFormData, EoiRequiredInfoItem } from '../tenders.models';
import { SchemeMasterItem, DocMasterItem, AnnexureMasterItem, DynamicFormField } from '../../../core/models/admin-masters.model';
import { DocumentViewerService } from '../../../core/services/document-viewer.service';
import { ButtonComponent, DetailFieldComponent, DropdownComponent, IconComponent, InputDirective, StatusBadgeComponent, formatInr } from '../../../shared';
import { formatDate } from '../../../shared/utils/date.util';
import { CustomFormFieldsComponent } from './custom-form-fields.component';
import { isDocumentMandatory, schemeCategoriesOf, setDocumentMandatory } from '../services/eoi-config.util';
import {
  financeMissingMessage,
  formatBytes,
  getTodayKolkataDate,
  parseFeeNumber,
  parseMasterEntriesByScheme,
  validateEoiFormComplete,
  validateUploadFile
} from './tenders-page.util';

/**
 * Body of the "Configure New EOI / Edit EOI" form screen.
 *
 * Implements government portal standard validation, dynamic dependent auto-fill,
 * real-time duplicate checks, date-picker boundaries, and inline error handling.
 */
/** The linked names not added yet (case-insensitive), in their master order. */
export function notAdded(linked: readonly string[], added: readonly string[]): string[] {
  const taken = new Set(added.map(a => (a ?? '').trim().toLowerCase()).filter(Boolean));
  return linked.filter(n => !taken.has(n.trim().toLowerCase()));
}

@Component({
  selector: 'app-configure-eoi-form',
  standalone: true,
  imports: [FormsModule, RouterLink, ButtonComponent, DetailFieldComponent, DropdownComponent, IconComponent, InputDirective, StatusBadgeComponent, CustomFormFieldsComponent],
  host: { class: 'block' },
  template: `
    <div class="w-full space-y-6 font-sans text-[13px]">
      @if (activeStep() === 1) {
        <!-- ====================================================================
             FORM 1: PUBLISH DETAILS (Expression of Interest Details)
             ==================================================================== -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5 sm:gap-y-6 pt-1">

        <!-- Row 1, Col 1: EOI Reference No. * -->
        <div class="relative">
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiRefNoInput">
            EOI Reference No. <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <input
            id="eoiRefNoInput"
            appInput
            type="text"
            maxlength="100"
            placeholder="e.g. RSLDC/EOI/2026-27/01"
            [(ngModel)]="data().refNo"
            (blur)="onRefNoBlur()"
            (ngModelChange)="onFieldChange('refNo')"
            [invalid]="hasError('refNo')"
            class="w-full focus:ring-1 focus:ring-inset"
          />
          @if (hasError('refNo')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('refNo') }}</p>
          }
        </div>

        <!-- Row 1, Col 2: Scheme Name * -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiSchemeSelect">
            Scheme Name <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <app-dropdown
            inputId="eoiSchemeSelect"
            [options]="schemeNameOptions()"
            [value]="data().scheme"
            (valueChange)="onSchemeChange($event)"
            placeholder="-- Select Scheme Name --"
            [invalid]="hasError('scheme')"
            class="w-full"
          />
          @if (hasError('scheme')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('scheme') }}</p>
          }
        </div>

        <!-- Row 2, Col 1: Scheme Category -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiSchemeCategorySelect">
            Scheme Category
          </label>
          <app-dropdown
            multiple
            searchable
            inputId="eoiSchemeCategorySelect"
            [options]="schemeCategoryChoices()"
            [values]="selectedSchemeCategories()"
            (valuesChange)="onSchemeCategoriesChange($event)"
            [disabled]="!data().scheme"
            [placeholder]="data().scheme ? '-- Select Scheme Category --' : 'Select a scheme first'"
            [invalid]="hasError('schemeCategory')"
            class="w-full"
          />
          @if (data().scheme && schemeCategoryChoices().length === 0) {
            <p class="text-xs text-slate-500 mt-1">This scheme has no active Scheme Category in Scheme Master.</p>
          }
          @if (hasError('schemeCategory')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('schemeCategory') }}</p>
          }
        </div>

        <!-- Row 2, Col 2: EOI Category * -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiCategorySelect">
            EOI Category <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <app-dropdown
            inputId="eoiCategorySelect"
            [options]="eoiCategoryOptions()"
            [value]="data().eoiCategory"
            (valueChange)="data().eoiCategory = $event; onFieldChange('eoiCategory')"
            placeholder="-- Select EOI Category --"
            [invalid]="hasError('eoiCategory')"
            class="w-full"
          />
          @if (hasError('eoiCategory')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('eoiCategory') }}</p>
          }
        </div>

        <!-- Row 3, Col 1: EOI Publication Date * -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiPublishedDateInput">
            Date of Opening (dd/mm/yyyy) <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <input
            id="eoiPublishedDateInput"
            appInput
            type="date"
            [min]="todayKolkata"
            max="2099-12-31"
            [(ngModel)]="data().publishedDate"
            (blur)="onBlur('publishedDate')"
            (ngModelChange)="onPublishedDateChange($event)"
            [invalid]="hasError('publishedDate')"
            class="w-full"
          />
          @if (hasError('publishedDate')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('publishedDate') }}</p>
          }
        </div>

        <!-- Row 3, Col 2: Date of Closing (Last Date of Submission) * -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiSubmissionDateInput">
            Date of Closing (dd/mm/yyyy) <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <input
            id="eoiSubmissionDateInput"
            appInput
            type="date"
            [min]="minSubmissionDate()"
            [max]="maxSubmissionDate()"
            [(ngModel)]="data().submissionDate"
            (blur)="onBlur('submissionDate')"
            (ngModelChange)="onFieldChange('submissionDate')"
            [invalid]="hasError('submissionDate')"
            class="w-full"
          />
          @if (hasError('submissionDate')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('submissionDate') }}</p>
          }
        </div>

        <!-- Row 4: Financial Year *: the EMD and processing fee come from its Scheme Finance (Finance Master) -->
        <div class="md:col-span-2">
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiFinancialYearInput">
            Financial Year <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <app-dropdown
            inputId="eoiFinancialYearInput"
            [options]="financialYears()"
            [value]="data().financialYear || ''"
            (valueChange)="onFinancialYearChange($event)"
            placeholder="-- Select Financial Year --"
            [invalid]="hasError('financialYear')"
            [disabled]="yearLocked()"
            class="w-full md:w-1/2"
          />
          @if (financeMissing()) {
            <div class="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900" role="alert">
              <p class="text-xs leading-snug">{{ financeMissingText() }}</p>
              <a appButton variant="outline" size="sm" routerLink="/admin/finance" [queryParams]="{ tab: 'schemes' }" target="_blank" class="shrink-0">
                <app-icon name="plus" size="sm" />
                <span>Add Scheme Finance</span>
              </a>
            </div>
          } @else if (hasError('financialYear')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('financialYear') }}</p>
          }
          @if (yearLocked()) {
            <p class="text-[11px] text-slate-500 mt-1">The financial year cannot be changed after the EOI is published.</p>
          }
        </div>

        <!-- Row 5, Col 1: EMD Amount (₹), filled from the Scheme Finance -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiEmdFeeInput">Bid Security Amount (₹)</label>
          <input id="eoiEmdFeeInput" appInput type="text" [value]="data().emdFee || ''" placeholder="From Scheme Finance" disabled class="w-full" />
        </div>

        <!-- Row 5, Col 2: Process Fees (₹), filled from the Scheme Finance -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiProcessFeeInput">Process Fees (₹)</label>
          <input id="eoiProcessFeeInput" appInput type="text" [value]="data().processFee || ''" placeholder="From Scheme Finance" disabled class="w-full" />
        </div>

        <!-- Row 5, Col 1: EOI Duration (in Years) * -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiDurationInput">
            EOI Duration (in Years) <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <div class="relative w-full">
            <input
              id="eoiDurationInput"
              appInput
              type="number"
              min="1"
              max="15"
              step="1"
              placeholder="e.g. 2"
              [(ngModel)]="data().eoiDurationValue"
              (blur)="onBlur('eoiDurationValue')"
              (ngModelChange)="onFieldChange('eoiDurationValue')"
              [invalid]="hasError('eoiDurationValue')"
              class="w-full pr-16"
            />
            <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">
              Years
            </span>
          </div>
          @if (hasError('eoiDurationValue')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('eoiDurationValue') }}</p>
          }
        </div>

        <!-- Row 5, Col 2: Attach Document -->
        <div>
          <label class="block text-slate-700 font-medium mb-1.5" for="eoiAttachFileInput">
            Attach Document
          </label>
          <input
            #attachFileInput
            id="eoiAttachFileInput"
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt"
            (change)="onAttachFilesSelected($event)"
            class="hidden"
          />

          @if (!data().attachments || data().attachments.length === 0) {
            <!-- Empty state button styled identically to input boxes -->
            <button
              appButton
              variant="outline"
              size="md"
              type="button"
              (click)="attachFileInput.click()"
              class="w-full justify-between font-normal"
            >
              <span class="flex items-center gap-2 text-xs truncate">
                <app-icon name="upload" size="xs" />
                <span>Upload Document(s) (PDF, DOC, Max 25MB)</span>
              </span>
              <span class="text-xs font-semibold">
                Browse
              </span>
            </button>
          } @else {
            <!-- Uploaded file items: each item is compact, matching input box size -->
            <div class="space-y-1.5">
              @for (att of data().attachments; track att.id || $index; let idx = $index) {
                <div class="flex items-center justify-between min-h-10 py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg hover:border-slate-300 transition-colors text-xs">
                  <div class="flex items-center gap-2 min-w-0">
                    @if (isPdfFile(att.fileName || att.title)) {
                      <app-icon name="pdf-badge" solid size="auto" class="w-5 h-5 text-[#E5252A] select-none shrink-0" />
                    } @else {
                      <app-icon name="document" size="xs" class="text-[#7C0E44] shrink-0" />
                    }
                    <div class="min-w-0">
                      <div class="font-medium text-slate-800 text-xs truncate max-w-[130px] sm:max-w-[160px]" [title]="att.title || att.fileName">
                        {{ att.title || att.fileName }}
                      </div>
                      <div class="text-[10px] text-slate-500 leading-tight">
                        {{ att.size }}
                      </div>
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button
                      appButton
                      variant="ghost"
                      size="sm"
                      iconOnly
                      type="button"
                      (click)="viewAttachment(att)"
                      title="View Document"
                      aria-label="View Document"
                    >
                      <app-icon name="eye" size="sm" class="text-[#7C0E44]" />
                    </button>
                    <button
                      appButton
                      variant="ghost"
                      size="sm"
                      iconOnly
                      type="button"
                      (click)="replaceInput.click()"
                      title="Replace Document"
                      aria-label="Replace Document"
                    >
                      <app-icon name="refresh" size="sm" />
                    </button>
                    <input
                      #replaceInput
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt"
                      (change)="onReplaceFileSelected(idx, $event)"
                      class="hidden"
                    />
                    <button
                      appButton
                      variant="ghost"
                      size="sm"
                      iconOnly
                      type="button"
                      (click)="removeAttachmentItem(idx)"
                      title="Remove Document"
                      aria-label="Remove Document"
                    >
                      <app-icon name="trash" size="sm" class="text-rose-600" />
                    </button>
                  </div>
                </div>
              }

              <!-- Add more button -->
              <button
                appButton
                variant="ghost"
                size="sm"
                type="button"
                (click)="attachFileInput.click()"
                class="flex items-center gap-1 mt-1 font-medium"
              >
                <app-icon name="plus" size="xs" />
                <span>Attach another document</span>
              </button>
            </div>
          }

          @if (attachFileError()) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ attachFileError() }}</p>
          }
        </div>

        <!-- Row 6 (Full Width): EOI Description -->
        <div class="col-span-1 md:col-span-2">
          <div class="flex items-center justify-between mb-1.5">
            <label class="block text-slate-700 font-medium" for="eoiDescriptionInput">
              EOI Description
            </label>
            <span class="text-xs text-slate-400 font-normal">
              {{ (data().description || '').length }}/250
            </span>
          </div>
          <textarea
            id="eoiDescriptionInput"
            appInput
            rows="2"
            maxlength="250"
            placeholder="Brief description of the EOI"
            [(ngModel)]="data().description"
            (blur)="onBlur('description')"
            (ngModelChange)="onFieldChange('description')"
            [invalid]="hasError('description')"
            class="w-full resize-none"
          ></textarea>
          @if (hasError('description')) {
            <p class="text-xs text-red-500 font-medium mt-1">{{ getError('description') }}</p>
          }
        </div>

        <!-- Publish Details custom fields: information FOR applicants, each with the value they are shown -->
        <div class="col-span-1 md:col-span-2 pt-6 mt-4 border-t border-[#E8EEF5]">
          <app-custom-form-fields
            mode="info"
            [fields]="data().publishFields || []"
            (fieldsChange)="onPublishFieldsChange($event)"
            [showErrors]="submitted()"
            title="Additional EOI Information"
            hint="Information shown to applicants with the EOI. Enter the value of each field; applicants cannot change it."
            addLabel="Add Information"
          />
        </div>
      </div>
      } @else if (activeStep() === 2) {
        <!-- ====================================================================
             FORM 2: UPLOADING DETAILS (Supporting Documents & Annexures)
             ==================================================================== -->
        <div class="space-y-6 pt-1">
          <!-- ====================================================================
               EOI DOCUMENTS (Loaded from Doc Master)
               ==================================================================== -->
          <section class="space-y-3">
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-[#7C0E44] font-bold text-sm tracking-wide">Supporting Documents</h3>
                  <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8EDF1] text-[#7C0E44] border border-[#EADCE2]">
                    {{ data().documents.length }}
                  </span>
                </div>
                <p class="text-xs text-slate-500 mt-1 mb-0">Add the documents applicants must upload for this EOI, from the ones linked to the scheme in Doc Master.</p>
              </div>
            </div>
            @if (documentOptions().length > 0) {
              <app-dropdown
                inputId="eoiAddDocument"
                [multiple]="true"
                [options]="documentOptions()"
                [values]="selectedDocuments()"
                (valuesChange)="onDocumentsSelected($event)"
                placeholder="Select Supporting Documents (linked to this scheme)"
                [searchable]="true"
                class="block w-full"
              />
            }

            @if (data().documents.length === 0) {
              <div class="text-[13px] text-slate-500 italic py-6 px-4 text-center border border-dashed border-[#CBD5E1] rounded-lg bg-slate-50/40">
                {{ linkedDocuments().length ? 'No document added yet. Pick one from "+ Add Document" above.' : 'No documents are linked to the selected scheme in Doc Master.' }}
              </div>
            } @else {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-2">
                @for (doc of data().documents; track $index; let idx = $index) {
                  <div class="space-y-1">
                    <div
                      class="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-white border rounded-lg shadow-2xs transition-colors"
                      [class.border-slate-200]="!hasDocError(idx)"
                      [class.hover:border-slate-300]="!hasDocError(idx)"
                      [class.border-rose-300]="hasDocError(idx)"
                    >
                      <div class="flex items-center gap-2.5 min-w-0 flex-1">
                        <span class="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                          {{ idx + 1 }}
                        </span>
                        <app-icon name="document" size="sm" class="text-[#7C0E44] shrink-0" />
                        <span class="text-[13px] font-medium text-slate-800 truncate" [title]="doc">
                          {{ doc || 'Unnamed Document' }}
                        </span>
                      </div>

                      <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                        title="Applicants must upload a mandatory document before they can submit.">
                        <input
                          type="checkbox"
                          class="h-4 w-4 cursor-pointer accent-primary"
                          [checked]="isMandatoryOnEoi(doc)"
                          (change)="setMandatoryOnEoi(doc, $any($event.target).checked)"
                          [attr.aria-label]="'Mandatory: ' + doc"
                        />
                        <span>Mandatory</span>
                      </label>
                      <button
                        appButton
                        variant="ghost"
                        size="sm"
                        iconOnly
                        type="button"
                        (click)="removeDocument.emit(idx)"
                        class="shrink-0"
                        title="Remove Document"
                        aria-label="Remove Document"
                      >
                        <app-icon name="trash" size="sm" class="text-rose-600" />
                      </button>
                    </div>
                    @if (hasDocError(idx)) {
                      <p class="text-xs text-red-500 font-medium ml-1">{{ getDocError(idx) }}</p>
                    }
                  </div>
                }
              </div>
            }
          </section>

          <!-- ====================================================================
               EOI ANNEXURES (Loaded from Annexure Master)
               ==================================================================== -->
          <section class="space-y-3 pt-6 border-t border-[#E8EEF5]">
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-[#7C0E44] font-bold text-sm tracking-wide">Annexures</h3>
                  <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8EDF1] text-[#7C0E44] border border-[#EADCE2]">
                    {{ data().annexures.length || 0 }}
                  </span>
                </div>
                <p class="text-xs text-slate-500 mt-1 mb-0">Add the annexure formats for this EOI, from the ones linked to the scheme in Annexure Master.</p>
              </div>
            </div>
            @if (annexureOptions().length > 0) {
              <app-dropdown
                inputId="eoiAddAnnexure"
                [multiple]="true"
                [options]="annexureOptions()"
                [values]="selectedAnnexures()"
                (valuesChange)="onAnnexuresSelected($event)"
                placeholder="Select Annexures (linked to this scheme)"
                [searchable]="true"
                class="block w-full"
              />
            }

            @if (!data().annexures || data().annexures.length === 0) {
              <div class="text-[13px] text-slate-500 italic py-6 px-4 text-center border border-dashed border-[#CBD5E1] rounded-lg bg-slate-50/40">
                {{ linkedAnnexures().length ? 'No annexure added yet. Pick one from "+ Add Annexure" above.' : 'No annexures are linked to the selected scheme in Annexure Master.' }}
              </div>
            } @else {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-2">
                @for (ann of data().annexures; track $index; let idx = $index) {
                  <div class="space-y-1">
                    <div
                      class="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-white border rounded-lg shadow-2xs transition-colors"
                      [class.border-slate-200]="!hasAnnexureError(idx)"
                      [class.hover:border-slate-300]="!hasAnnexureError(idx)"
                      [class.border-rose-300]="hasAnnexureError(idx)"
                    >
                      <div class="flex items-center gap-2.5 min-w-0 flex-1">
                        <span class="w-6 h-6 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                          {{ idx + 1 }}
                        </span>
                        <app-icon name="pdf-badge" solid size="auto" class="w-4.5 h-4.5 text-[#E5252A] shrink-0" />
                        <span class="text-[13px] font-medium text-slate-800 truncate" [title]="ann">
                          {{ ann || 'Unnamed Annexure' }}
                        </span>
                      </div>

                      <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                        title="Applicants must upload a mandatory annexure before they can submit.">
                        <input
                          type="checkbox"
                          class="h-4 w-4 cursor-pointer accent-primary"
                          [checked]="isMandatoryOnEoi(ann)"
                          (change)="setMandatoryOnEoi(ann, $any($event.target).checked)"
                          [attr.aria-label]="'Mandatory: ' + ann"
                        />
                        <span>Mandatory</span>
                      </label>
                      <button
                        appButton
                        variant="ghost"
                        size="sm"
                        iconOnly
                        type="button"
                        (click)="removeAnnexure.emit(idx)"
                        class="shrink-0"
                        title="Remove Annexure"
                        aria-label="Remove Annexure"
                      >
                        <app-icon name="trash" size="sm" class="text-rose-600" />
                      </button>
                    </div>
                    @if (hasAnnexureError(idx)) {
                      <p class="text-xs text-red-500 font-medium ml-1">{{ getAnnexureError(idx) }}</p>
                    }
                  </div>
                }
              </div>
            }
          </section>

          <!-- Uploading Details custom fields: what the EOI requires FROM applicants, asked when they apply -->
          <div class="pt-6 border-t border-[#E8EEF5]">
            <app-custom-form-fields
              mode="question"
              [fields]="data().uploadFields || []"
              (fieldsChange)="onUploadFieldsChange($event)"
              title="Details Required from Applicants"
              hint="Applicants fill these in on the EOI Form step when they apply; mandatory ones must be answered before submitting."
              addLabel="Add Field"
            />
          </div>
        </div>
      } @else if (activeStep() === 3) {
        <!-- ====================================================================
             FORM 3: PREVIEW (Summary of Publish Details & Uploading Details)
             ==================================================================== -->
        <div class="space-y-6 pt-1">
          <!-- Step 1 Summary: Publish Details -->
          <section class="rounded-xl border border-[#E8EEF5] bg-[#F8FAFC]/60 p-4 sm:p-5 space-y-4">
            <div class="flex items-center justify-between gap-3 pb-3 border-b border-[#E8EEF5]">
              <div>
                <h3 class="text-sm font-bold text-[#1E3A5F]">1. Publish Details</h3>
                <p class="text-[11px] text-slate-500">Scheme parameters, schedule, financial details, and attachments</p>
              </div>
              <button appButton variant="outline" size="xs" type="button" (click)="editStep.emit(1)">
                <app-icon name="edit" size="xs" />
                <span>Edit</span>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
              <app-detail-field label="EOI Reference No." [value]="data().refNo || '—'" [tabular]="true" />
              <app-detail-field label="Scheme Name" [value]="data().scheme || '—'" />
              <app-detail-field label="Scheme Category" [value]="data().schemeCategory || '—'" />
              <app-detail-field label="EOI Category" [value]="data().eoiCategory || '—'" />
              <app-detail-field label="Date of Opening" [value]="formatPreviewDate(data().publishedDate)" [tabular]="true" />
              <app-detail-field label="Date of Closing" [value]="formatPreviewDate(data().submissionDate)" [tabular]="true" />
              <app-detail-field label="Financial Year" [value]="data().financialYear || '—'" [tabular]="true" />
              <app-detail-field label="Bid Security Amount" [value]="formatPreviewFee(data().emdFee)" [tabular]="true" />
              <app-detail-field label="Processing Fee" [value]="formatPreviewFee(data().processFee)" [tabular]="true" />
              <app-detail-field
                label="Empanelment Duration"
                [value]="data().eoiDurationValue ? data().eoiDurationValue + ' ' + data().eoiDurationUnit : '—'"
              />
            </div>

            <app-detail-field label="Description & Instructions" [value]="data().description || '—'" />

            @if (data().attachments.length > 0) {
              <div class="pt-2 border-t border-[#E8EEF5] space-y-2">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Attached Documents ({{ data().attachments.length }})
                </span>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  @for (att of data().attachments; track att.id) {
                    <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <span class="font-medium text-slate-800 truncate">{{ att.title || att.fileName }}</span>
                      <span class="text-[11px] text-slate-500 shrink-0 tabular-nums">{{ att.size }}</span>
                    </div>
                  }
                </div>
              </div>
            }

            @if ((data().publishFields ?? []).length > 0) {
              <div class="pt-2 border-t border-[#E8EEF5] space-y-2">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Additional EOI Information
                </span>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
                  @for (f of data().publishFields!; track f.id) {
                    <app-detail-field [label]="f.label" [value]="formatDynamicValue(f)" />
                  }
                </div>
              </div>
            }
          </section>

          <!-- Step 2 Summary: Uploading Details -->
          <section class="rounded-xl border border-[#E8EEF5] bg-[#F8FAFC]/60 p-4 sm:p-5 space-y-4">
            <div class="flex items-center justify-between gap-3 pb-3 border-b border-[#E8EEF5]">
              <div>
                <h3 class="text-sm font-bold text-[#1E3A5F]">2. Uploading Details</h3>
                <p class="text-[11px] text-slate-500">Required supporting documents, annexures, and applicant form fields</p>
              </div>
              <button appButton variant="outline" size="xs" type="button" (click)="editStep.emit(2)">
                <app-icon name="edit" size="xs" />
                <span>Edit</span>
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              <!-- Supporting Documents -->
              <div class="space-y-2">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Required Supporting Documents ({{ data().documents.length }})
                </span>
                @if (data().documents.length === 0) {
                  <p class="text-xs italic text-slate-400">No supporting documents configured.</p>
                } @else {
                  <ul class="space-y-1.5">
                    @for (doc of data().documents; track $index) {
                      <li class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                        <span class="font-medium text-slate-800">{{ doc || '—' }}</span>
                        <app-status-badge [variant]="isDocMandatory(doc) ? 'danger' : 'neutral'">
                          {{ isDocMandatory(doc) ? 'Mandatory' : 'Optional' }}
                        </app-status-badge>
                      </li>
                    }
                  </ul>
                }
              </div>

              <!-- Annexures -->
              <div class="space-y-2">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Required Annexures ({{ data().annexures.length }})
                </span>
                @if (data().annexures.length === 0) {
                  <p class="text-xs italic text-slate-400">No annexures configured.</p>
                } @else {
                  <ul class="space-y-1.5">
                    @for (ann of data().annexures; track $index) {
                      <li class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                        <span class="font-medium text-slate-800">{{ ann || '—' }}</span>
                        <app-status-badge [variant]="isDocMandatory(ann) ? 'danger' : 'neutral'">
                          {{ isDocMandatory(ann) ? 'Mandatory' : 'Optional' }}
                        </app-status-badge>
                      </li>
                    }
                  </ul>
                }
              </div>
            </div>

            @if ((data().uploadFields ?? []).length > 0) {
              <div class="pt-2 border-t border-[#E8EEF5] space-y-2">
                <span class="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Details Required from Applicants ({{ (data().uploadFields ?? []).length }})
                </span>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  @for (f of data().uploadFields!; track f.id) {
                    <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <div class="min-w-0">
                        <span class="font-medium text-slate-800 block truncate">{{ f.label }}</span>
                        <span class="text-[10.5px] text-slate-500 uppercase">{{ f.type }}</span>
                      </div>
                      <app-status-badge [variant]="f.mandatory ? 'danger' : 'neutral'">
                        {{ f.mandatory ? 'Mandatory' : 'Optional' }}
                      </app-status-badge>
                    </div>
                  }
                </div>
              </div>
            }
          </section>
        </div>
      }
    </div>
  `
})
export class ConfigureEoiFormComponent {
  private readonly docViewer = inject(DocumentViewerService);
  private readonly objectUrls = new WeakMap<File, string>();

  /** Current Indian Standard Time (Asia/Kolkata) date for date boundary constraints. */
  readonly todayKolkata = getTodayKolkataDate();

  /** Active form step: 1 = Publish Details, 2 = Uploading Details, 3 = Preview. */
  readonly activeStep = input<number>(1);
  readonly editStep = output<number>();

  protected formatPreviewDate(value: string | null | undefined): string {
    if (!value) return '—';
    return formatDate(value) || value;
  }

  protected formatPreviewFee(value: string | null | undefined): string {
    if (this.data().isFeeExempted) return 'Exempted';
    const num = parseFeeNumber(value ?? '');
    if (num !== null) return `₹${formatInr(num)}`;
    return value?.trim() || '—';
  }

  protected formatDynamicValue(field: DynamicFormField): string {
    if (field.value === null || field.value === undefined || field.value === '') return '—';
    if (typeof field.value === 'boolean') return field.value ? 'Yes' : 'No';
    return String(field.value);
  }

  /** Parent-owned form model, edited in place via ngModel. */
  readonly data = input.required<EoiFormData>();
  readonly submitted = input(false);
  readonly fileError = input('');
  readonly isEditing = input(false);
  readonly schemeNameOptions = input<string[]>([]);
  readonly schemeCategoryOptions = input<readonly string[]>([]);
  readonly eoiCategoryOptions = input<readonly string[]>([]);
  readonly requiredInfo = input<EoiRequiredInfoItem[]>([]);
  readonly schemeMasterItems = input<SchemeMasterItem[]>([]);
  readonly docMasterItems = input<DocMasterItem[]>([]);
  readonly annexureMasterItems = input<AnnexureMasterItem[]>([]);
  readonly existingRefNos = input<string[]>([]);
  readonly currentRefNo = input<string | null>(null);
  readonly externalVersion = input<number>(0);
  /** Saved dates of a closed EOI being edited: kept unchanged they are not checked against today. */
  readonly keptDates = input<{ publishedDate: string; submissionDate: string } | null>(null);
  /** GET /eoi/configurations/options: the Financial Year list and the EMD / processing fee of each Scheme Finance. */
  readonly eoiOptions = input<EoiFormOptions | null>(null);

  readonly financialYears = computed(() => this.eoiOptions()?.financialYears ?? []);
  /** The Scheme Finance of the chosen scheme and year (null: not both chosen yet, or none in Finance Master). */
  readonly finance = computed(() => {
    this.formVersion();
    this.externalVersion();
    return schemeFinanceFor(this.eoiOptions(), this.data().scheme, this.data().financialYear);
  });
  /** Scheme and year chosen, but Finance Master has no Scheme Finance for them: the user is asked to add one. */
  readonly financeMissing = computed(() => {
    this.formVersion();
    this.externalVersion();
    const d = this.data();
    return !!d.scheme && !!d.financialYear && !!this.eoiOptions() && this.finance() === null;
  });
  readonly financeMissingText = computed(() => financeMissingMessage(this.data().scheme, this.data().financialYear ?? ''));
  /** The year an edited EOI was loaded with: once published it cannot change (its IPAs use that year's budget). */
  private readonly loadedYear = signal('');
  readonly yearLocked = computed(() => {
    this.externalVersion();
    const status = this.data().status;
    return this.isEditing() && !!this.loadedYear() && !!status && status !== 'Draft';
  });

  readonly schemeChange = output<string>();
  readonly formChange = output<void>();

  /** Open the "Upload Attachment" modal. */
  readonly attach = output<void>();
  readonly removeAttachment = output<number>();
  readonly addDocument = output<void>();
  readonly removeDocument = output<number>();
  readonly addAnnexure = output<void>();
  readonly removeAnnexure = output<number>();

  readonly docFileError = signal<string>('');
  readonly attachFileError = signal<string>('');

  /** Reactive version counter ensuring computed validation re-evaluates on any in-place mutation. */
  readonly formVersion = signal<number>(0);

  constructor() {
    // The year an EOI opened for editing was saved with (a new form model is a new object).
    effect(() => {
      const d = this.data();
      untracked(() => this.loadedYear.set(d.financialYear ?? ''));
    });
    // Scheme and year chosen: the EMD and processing fee are the Scheme Finance's. An older EOI without a year keeps
    // the fees it was saved with until a year is chosen.
    effect(() => {
      this.finance();
      if (!(this.data().financialYear ?? '') || !this.eoiOptions()) return;
      untracked(() => this.applyFinanceFees());
    });
    // When master data loads or if a scheme is already selected (e.g. from draft or props)
    // and documents / annexures are empty, auto-populate them from Doc Master & Annexure Master!
  }

  // ---- Documents and annexures: chosen one at a time from those linked to the scheme -------------

  /** Doc Master documents / Annexure Master annexures linked to the chosen scheme. */
  readonly linkedDocuments = computed(() => {
    this.formVersion();
    this.externalVersion();
    const scheme = this.data()?.scheme;
    return scheme ? parseMasterEntriesByScheme(this.docMasterItems(), scheme, d => d.docName || d.documents) : [];
  });
  readonly linkedAnnexures = computed(() => {
    this.formVersion();
    this.externalVersion();
    const scheme = this.data()?.scheme;
    return scheme ? parseMasterEntriesByScheme(this.annexureMasterItems(), scheme, a => a.annexureName || a.annexures) : [];
  });
  /** Full selectable lists (linked master entries + any already-selected items) with checkboxes in the dropdown. */
  readonly documentOptions = computed(() => {
    this.formVersion();
    this.externalVersion();
    return Array.from(new Set([...this.linkedDocuments(), ...(this.data().documents ?? []).filter(Boolean)]));
  });
  readonly annexureOptions = computed(() => {
    this.formVersion();
    this.externalVersion();
    return Array.from(new Set([...this.linkedAnnexures(), ...(this.data().annexures ?? []).filter(Boolean)]));
  });
  readonly selectedDocuments = computed(() => {
    this.formVersion();
    this.externalVersion();
    return [...(this.data().documents ?? [])];
  });
  readonly selectedAnnexures = computed(() => {
    this.formVersion();
    this.externalVersion();
    return [...(this.data().annexures ?? [])];
  });

  onDocumentsSelected(selected: string[]): void {
    this.data().documents = [...selected];
    this.notifyMutation('documents');
  }

  onAnnexuresSelected(selected: string[]): void {
    this.data().annexures = [...selected];
    this.notifyMutation('annexures');
  }

  /** Tracking touched state per field for clean UX blur-based error display. */
  readonly touchedFields = signal<Record<string, boolean>>({});
  readonly touchedDocFields = signal<Record<number, boolean>>({});
  readonly touchedAnnexureFields = signal<Record<number, boolean>>({});

  /** Minimum date selectable for submission deadline (publication date or today). */
  readonly minSubmissionDate = computed(() => {
    this.formVersion();
    this.externalVersion();
    const pub = this.data()?.publishedDate;
    return pub ? pub : this.todayKolkata;
  });

  /** Maximum permitted submission date (within 1 year of publication date). */
  readonly maxSubmissionDate = computed(() => {
    this.formVersion();
    this.externalVersion();
    const base = this.data()?.publishedDate || this.todayKolkata;
    const parts = base.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10) + 1;
      return `${y}-${parts[1]}-${parts[2]}`;
    }
    return '2099-12-31';
  });

  /** Scheme Categories chosen for the EOI (stored in the form as "A, B"); picked independently of the scheme. */
  readonly selectedSchemeCategories = computed(() => {
    this.formVersion();
    this.externalVersion();
    return (this.data()?.schemeCategory ?? '').split(',').map(s => s.trim()).filter(Boolean);
  });

  /**
   * The Scheme Category choices: the selected scheme's own categories (Scheme Master), plus any category the EOI
   * already has (an older EOI may hold one the scheme no longer lists).
   */
  readonly schemeCategoryChoices = computed(() => {
    this.formVersion();
    this.externalVersion();
    const own = schemeCategoriesOf(this.schemeMasterItems(), this.data()?.scheme ?? '', this.schemeCategoryOptions());
    const extra = this.selectedSchemeCategories().filter(c => !own.some(o => o.toLowerCase() === c.toLowerCase()));
    return [...own, ...extra];
  });

  /** Whether applicants must upload this document / annexure (ticked unless the admin unticked it). */
  protected isMandatoryOnEoi(name: string): boolean {
    this.formVersion();
    return isDocumentMandatory(this.data(), name);
  }

  protected setMandatoryOnEoi(name: string, mandatory: boolean): void {
    setDocumentMandatory(this.data(), name, mandatory);
    this.notifyMutation('documents');
  }

  onSchemeCategoriesChange(values: string[]): void {
    this.data().schemeCategory = values.join(', ');
    this.onFieldChange('schemeCategory');
  }

  /** Real-time form validation state using government standards. */
  readonly validation = computed(() => {
    this.formVersion();
    this.externalVersion();
    return validateEoiFormComplete(this.data(), {
      existingRefNos: this.existingRefNos(),
      currentRefNo: this.currentRefNo(),
      activeSchemeNames: this.schemeNameOptions(),
      activeEoiCategories: [...this.eoiCategoryOptions()],
      schemeMasterItems: this.schemeMasterItems(),
      isScheduled: true,
      keptDates: this.keptDates(),
      todayStr: this.todayKolkata,
      financeMissing: this.financeMissing()
    });
  });

  readonly availableDocumentOptions = computed(() => {
    this.formVersion();
    this.externalVersion();
    const set = new Set<string>();
    const masterList = this.docMasterItems();

    masterList.forEach(item => {
      const name = item.docName || item.documents;
      if (name) {
        name.split(',').forEach(d => {
          const trimmed = d.trim();
          if (trimmed) set.add(trimmed);
        });
      }
    });

    (this.data()?.documents || []).forEach(doc => {
      if (doc?.trim()) set.add(doc.trim());
    });

    return Array.from(set);
  });

  getAvailableOptionsForIndex(idx: number): string[] {
    const allOptions = this.availableDocumentOptions();
    const currentVal = (this.data().documents[idx] || '').trim().toLowerCase();
    const otherSelected = new Set(
      this.data()
        .documents.filter((d, i) => i !== idx && d && d.trim())
        .map(d => d.trim().toLowerCase())
    );
    return allOptions.filter(
      opt => opt.trim().toLowerCase() === currentVal || !otherSelected.has(opt.trim().toLowerCase())
    );
  }

  isDocMandatory(docName?: string): boolean {
    if (!docName) return false;
    const schemeName = this.data()?.scheme?.trim().toLowerCase();
    if (!schemeName) return false;
    const masterList = this.docMasterItems();
    return masterList.some(d => {
      const name = (d.docName || d.documents || '').trim().toLowerCase();
      if (!name || (name !== docName.trim().toLowerCase() && !name.includes(docName.trim().toLowerCase()))) return false;
      if (Array.isArray(d.schemes)) {
        return d.schemes.some(s => {
          const lower = s.trim().toLowerCase();
          return lower === schemeName || lower.includes(schemeName) || schemeName.includes(lower);
        });
      }
      const s = (d.schemeName || '').trim().toLowerCase();
      return s === schemeName || s.includes(schemeName) || schemeName.includes(s);
    });
  }

  readonly availableAnnexureOptions = computed(() => {
    this.formVersion();
    this.externalVersion();
    const set = new Set<string>();
    const masterList = this.annexureMasterItems();

    masterList.forEach(item => {
      const name = item.annexureName || item.annexures;
      if (name) {
        name.split(',').forEach(a => {
          const trimmed = a.trim();
          if (trimmed) set.add(trimmed);
        });
      }
    });

    (this.data()?.annexures || []).forEach(ann => {
      if (ann?.trim()) set.add(ann.trim());
    });

    return Array.from(set);
  });

  getAvailableAnnexureOptionsForIndex(idx: number): string[] {
    const allOptions = this.availableAnnexureOptions();
    const currentVal = (this.data().annexures?.[idx] || '').trim().toLowerCase();
    const otherSelected = new Set(
      (this.data().annexures || [])
        .filter((a, i) => i !== idx && a && a.trim())
        .map(a => a.trim().toLowerCase())
    );
    return allOptions.filter(
      opt => opt.trim().toLowerCase() === currentVal || !otherSelected.has(opt.trim().toLowerCase())
    );
  }

  isAnnexureMandatory(annexureName?: string): boolean {
    if (!annexureName) return false;
    const schemeName = this.data()?.scheme?.trim().toLowerCase();
    if (!schemeName) return false;
    const masterList = this.annexureMasterItems();
    return masterList.some(a => {
      const name = (a.annexureName || a.annexures || '').trim().toLowerCase();
      if (!name || (name !== annexureName.trim().toLowerCase() && !name.includes(annexureName.trim().toLowerCase()))) return false;
      if (Array.isArray(a.schemes)) {
        return a.schemes.some(s => {
          const lower = s.trim().toLowerCase();
          return lower === schemeName || lower.includes(schemeName) || schemeName.includes(lower);
        });
      }
      const s = (a.schemeName || '').trim().toLowerCase();
      return s === schemeName || s.includes(schemeName) || schemeName.includes(s);
    });
  }

  private notifyMutation(field?: string): void {
    if (field) {
      this.touchedFields.update(t => ({ ...t, [field]: true }));
    }
    this.formVersion.update(v => v + 1);
    this.formChange.emit();
  }

  onBlur(field: string): void {
    this.notifyMutation(field);
  }

  onRefNoBlur(): void {
    if (this.data()?.refNo) {
      this.data().refNo = this.data().refNo.trim();
    }
    this.notifyMutation('refNo');
  }

  filterFeeKey(event: KeyboardEvent): void {
    const allowedKeys = ['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'Enter', 'Home', 'End'];
    if (allowedKeys.includes(event.key) || event.ctrlKey || event.metaKey) {
      return;
    }
    if (!/^[0-9,.\u20B9]$/.test(event.key)) {
      event.preventDefault();
    }
  }

  onFeeInput(field: 'emdFee' | 'processFee', event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      const sanitized = input.value.replace(/[^0-9,.\u20B9]/g, '');
      if (sanitized !== input.value) {
        input.value = sanitized;
        this.data()[field] = sanitized;
      }
    }
  }

  onFeeBlur(field: 'emdFee' | 'processFee'): void {
    const current = this.data()[field];
    if (current) {
      const num = parseFeeNumber(current);
      if (!isNaN(num) && num >= 0) {
        this.data()[field] = formatInr(num);
      }
    }
    this.notifyMutation(field);
  }

  onFieldChange(field: string): void {
    this.notifyMutation(field);
  }

  onFinancialYearChange(year: string): void {
    this.data().financialYear = year;
    this.notifyMutation('financialYear');
  }

  /** The EMD and processing fee shown are the Scheme Finance's (blank while there is none). */
  private applyFinanceFees(): void {
    const f = this.finance();
    const d = this.data();
    const emd = f ? formatInr(f.emdAmount) : '';
    const fee = f ? formatInr(f.processFee) : '';
    if (d.emdFee !== emd || d.processFee !== fee) {
      d.emdFee = emd;
      d.processFee = fee;
      this.formChange.emit();
    }
  }

  onPublishFieldsChange(fields: DynamicFormField[]): void {
    this.data().publishFields = fields;
    this.notifyMutation('publishFields');
  }

  onUploadFieldsChange(fields: DynamicFormField[]): void {
    this.data().uploadFields = fields;
    this.notifyMutation('uploadFields');
  }

  onPublishedDateChange(date: string): void {
    // If submission date is now before or equal to publication date, mark touched to prompt correction
    if (this.data().submissionDate && this.data().submissionDate <= date) {
      this.touchedFields.update(t => ({ ...t, submissionDate: true }));
    }
    this.notifyMutation('publishedDate');
  }

  onDocChange(index: number): void {
    this.touchedDocFields.update(t => ({ ...t, [index]: true }));
    this.formVersion.update(v => v + 1);
    this.formChange.emit();
  }

  hasError(field: string): boolean {
    if (!this.submitted() && !this.touchedFields()[field]) return false;
    return !!this.validation().errors[field];
  }

  getError(field: string): string {
    if (!this.submitted() && !this.touchedFields()[field]) return '';
    return this.validation().errors[field] || '';
  }

  hasDocError(index: number): boolean {
    if (!this.submitted() && !this.touchedDocFields()[index]) return false;
    return !!this.validation().docErrors[index];
  }

  getDocError(index: number): string {
    if (!this.submitted() && !this.touchedDocFields()[index]) return '';
    return this.validation().docErrors[index] || '';
  }

  onAnnexureChange(index: number): void {
    this.touchedAnnexureFields.update(t => ({ ...t, [index]: true }));
    this.formVersion.update(v => v + 1);
    this.formChange.emit();
  }

  hasAnnexureError(index: number): boolean {
    if (!this.submitted() && !this.touchedAnnexureFields()[index]) return false;
    return !!this.validation().annexureErrors?.[index];
  }

  getAnnexureError(index: number): string {
    if (!this.submitted() && !this.touchedAnnexureFields()[index]) return '';
    return this.validation().annexureErrors?.[index] || '';
  }

  onDocFileUpload(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    const error = validateUploadFile(file);
    if (error) {
      this.docFileError.set(error);
      input.value = '';
      return;
    }

    this.docFileError.set('');
    if (!this.data().documentFiles) {
      this.data().documentFiles = {};
    }
    this.data().documentFiles![index] = {
      name: this.data().documents[index] || file.name,
      fileName: file.name,
      size: formatBytes(file.size),
      file
    };

    input.value = '';
  }

  removeDocFile(index: number): void {
    if (this.data()?.documentFiles) {
      delete this.data().documentFiles![index];
    }
  }

  onAttachFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    if (!this.data().attachments) {
      this.data().attachments = [];
    }

    const errors: string[] = [];
    Array.from(input.files).forEach((file) => {
      const error = validateUploadFile(file);
      if (error) {
        errors.push(`${file.name}: ${error}`);
        return;
      }
      const newAtt: EoiAttachment = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: file.name.replace(/\.[^/.]+$/, ''),
        fileName: file.name,
        size: formatBytes(file.size),
        file
      };
      this.data().attachments.push(newAtt);
    });

    if (errors.length > 0) {
      this.attachFileError.set(errors[0]);
    } else {
      this.attachFileError.set('');
    }

    this.formVersion.update(v => v + 1);
    this.formChange.emit();
    input.value = '';
  }

  isPdfFile(fileName?: string): boolean {
    if (!fileName) return true;
    const lower = fileName.toLowerCase().trim();
    return lower.endsWith('.pdf') || !lower.includes('.');
  }

  onReplaceFileSelected(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    const error = validateUploadFile(file);
    if (error) {
      this.attachFileError.set(error);
      input.value = '';
      return;
    }

    this.attachFileError.set('');
    if (this.data()?.attachments && this.data().attachments[index]) {
      this.data().attachments[index] = {
        ...this.data().attachments[index],
        title: file.name.replace(/\.[^/.]+$/, ''),
        fileName: file.name,
        size: formatBytes(file.size),
        file
      };
      this.formVersion.update(v => v + 1);
      this.formChange.emit();
    }
    input.value = '';
  }

  removeAttachmentItem(index: number): void {
    if (this.data()?.attachments) {
      this.data().attachments.splice(index, 1);
      this.formVersion.update(v => v + 1);
      this.formChange.emit();
    }
  }

  viewAttachment(att: EoiAttachment): void {
    if (att.file instanceof File && att.file.size > 0) {
      let url = this.objectUrls.get(att.file);
      if (!url) {
        url = URL.createObjectURL(att.file);
        this.objectUrls.set(att.file, url);
      }
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    this.docViewer.openDocument({
      title: att.title,
      fileName: att.fileName,
      fileSize: att.size
    });
  }


  onSchemeChange(schemeName: string): void {
    // The dropdown is one-way bound ([value]): keep the chosen scheme in the form model.
    this.data().scheme = schemeName ?? '';
    if (!schemeName) {
      // Clear the values that come from the scheme (fees and EOI Category are typed on the EOI).
      this.data().schemeCategory = '';
      this.data().optionalDocuments = [];
      this.data().documents = [];
      this.data().annexures = [];
      this.data().documentFiles = {};
      this.notifyMutation('scheme');
      this.schemeChange.emit(schemeName);
      return;
    }

    // Scheme Category: every category of the scheme, all ticked (the admin can untick some).
    this.data().schemeCategory = schemeCategoriesOf(this.schemeMasterItems(), schemeName, this.schemeCategoryOptions()).join(', ');
    // The new scheme's documents and annexures all start mandatory.
    this.data().optionalDocuments = [];
    // Documents and annexures start empty: the admin adds the ones this EOI needs from those linked to the scheme.
    this.data().documents = [];
    this.data().documentFiles = {};
    this.docFileError.set('');
    this.data().annexures = [];

    this.notifyMutation('scheme');
    this.schemeChange.emit(schemeName);
  }
}
