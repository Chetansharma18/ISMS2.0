import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, IconComponent, TableColumn, TableComponent } from '../../../../../shared';
import { OtrReviewComponent } from '../../../../registration/parts/otr-review.component';
import { ProposalDetailsViewComponent } from '../../proposal-details-view/proposal-details-view.component';
import { SchemeFormState } from '../scheme-form.state';
import { EoiApplyDocument, EoiCustomField } from '../eoi-apply.model';
import { acceptOf, answerText, formatBytes, formatsOf } from '../eoi-apply.util';
import { otrPersonName } from '../proposal-details.util';

/**
 * Complete Preview: everything the application holds on the backend (profile from the OTR, answers to the
 * EOI's questions, uploaded documents and annexures) and what is still missing before the fee steps.
 */
@Component({
  selector: 'app-step4-complete-preview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent, IconComponent, TableComponent, OtrReviewComponent, ProposalDetailsViewComponent],
  host: { class: 'block' },
  template: `
    <div class="space-y-6">

      @if (!state.isSubmittedEditMode() && state.pendingBeforeFees().length > 0) {
        <div class="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900" role="alert">
          <p class="font-semibold mb-1">Complete these before paying the processing fee:</p>
          <ul class="pl-4 list-disc space-y-0.5">
            @for (item of state.pendingBeforeFees(); track item) { <li>{{ item }}</li> }
          </ul>
        </div>
      }

      <div class="flex items-center justify-end">
        <button appButton variant="outline" size="sm" type="button" (click)="allCollapsed() ? expandAll() : collapseAll()">
          <app-icon [name]="allCollapsed() ? 'chevron-down' : 'chevron-up'" size="sm" />
          <span>{{ allCollapsed() ? 'Expand All Sections' : 'Collapse All Sections' }}</span>
        </button>
      </div>

      <!-- 1. Registration profile (from the OTR) -->
      <section class="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
        <div class="bg-slate-50/90 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2 class="text-sm sm:text-base font-bold text-slate-900">Registration Profile</h2>
          <button
            appButton
            variant="ghost"
            size="sm"
            type="button"
            [attr.aria-expanded]="!isCollapsed('profile')"
            (click)="toggleSection('profile')"
          >
            <app-icon [name]="isCollapsed('profile') ? 'chevron-down' : 'chevron-up'" size="sm" />
            <span>{{ isCollapsed('profile') ? 'Show' : 'Hide' }}</span>
          </button>
        </div>
        @if (!isCollapsed('profile')) {
          <div class="p-4 sm:p-5">
            @if (state.otrForm(); as form) {
              <app-otr-review
                [form]="form"
                [values]="state.profileValues()"
                [documents]="state.profileDocuments()"
                [readOnly]="true"
                [collapsible]="true"
                [allowDocumentReplace]="state.isSubmittedEditMode()"
                [replaceDisabled]="state.savingSubmittedEdit() || state.remainingEdits() === 0"
                [stagedFiles]="state.pendingProfileReplacements()"
                [replaceErrors]="state.profileDocErrors()"
                (viewDocument)="state.viewProfileDocument($event)"
                (replaceDocument)="state.stageProfileDocumentReplacement($event.fieldKey, $event.file)"
                (undoReplaceDocument)="state.clearStagedProfileReplacement($event)"
              />
            } @else {
              <p class="text-xs text-slate-500 italic">The Organization Registration Form could not be loaded, so the profile cannot be shown.</p>
            }
          </div>
        }
      </section>

      <!-- 2. EOI Form: the built-in sections, then the answers to the EOI's own questions -->
      <section class="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
        <div class="bg-slate-50/90 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2 class="text-sm sm:text-base font-bold text-slate-900">EOI Form</h2>
          <div class="flex items-center gap-1.5 shrink-0">
            @if (!state.isSubmittedEditMode()) {
              <button appButton variant="outline" size="sm" type="button" (click)="state.goToStep(state.stepIndexCustomFields())">
                <app-icon name="edit" size="sm" />
                <span>Edit</span>
              </button>
            }
            <button
              appButton
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-expanded]="!isCollapsed('eoiForm')"
              (click)="toggleSection('eoiForm')"
            >
              <app-icon [name]="isCollapsed('eoiForm') ? 'chevron-down' : 'chevron-up'" size="sm" />
              <span>{{ isCollapsed('eoiForm') ? 'Show' : 'Hide' }}</span>
            </button>
          </div>
        </div>
        @if (!isCollapsed('eoiForm')) {
          <div class="p-4 sm:p-5">
            <app-proposal-details-view [details]="state.application()?.proposalDetails" [otrPersonName]="otrPersonName()"
              (openProof)="state.viewProposalFile($event)" />
          </div>
        }
      </section>

      @if (state.hasCustomFields()) {
        <section class="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
          <div class="bg-slate-50/90 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
            <h2 class="text-sm sm:text-base font-bold text-slate-900">Details Required by this EOI</h2>
            <button
              appButton
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-expanded]="!isCollapsed('customFields')"
              (click)="toggleSection('customFields')"
            >
              <app-icon [name]="isCollapsed('customFields') ? 'chevron-down' : 'chevron-up'" size="sm" />
              <span>{{ isCollapsed('customFields') ? 'Show' : 'Hide' }}</span>
            </button>
          </div>
          @if (!isCollapsed('customFields')) {
            <div class="p-4 sm:p-5">
              <dl class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
                @for (field of state.schemeCustomFields(); track field.key) {
                  <div class="min-w-0" [class.md:col-span-2]="field.type === 'textarea'">
                    <dt class="text-[11.5px] font-medium text-slate-500">
                      {{ field.label }}@if (field.mandatory) { <span class="text-red-600"> *</span> }
                    </dt>
                    <dd class="mt-0.5 text-[13px] font-medium text-slate-900 break-words">{{ answer(field) }}</dd>
                  </div>
                }
              </dl>
            </div>
          }
        </section>
      }

      <!-- 3. Documents and annexures -->
      <section class="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
        <div class="bg-slate-50/90 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2 class="text-sm sm:text-base font-bold text-slate-900">Documents ({{ uploadedCount() }} / {{ totalCount() }} Uploaded)</h2>
          <div class="flex items-center gap-2 shrink-0">
            @if (!state.isSubmittedEditMode()) {
              <button appButton variant="outline" size="sm" type="button" (click)="state.goToStep(state.stepIndexDocuments())">
                <app-icon name="edit" size="sm" />
                <span>Edit</span>
              </button>
            } @else if (state.pendingReplacementCount() > 0) {
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                {{ state.pendingReplacementCount() }} document{{ state.pendingReplacementCount() === 1 ? '' : 's' }} ready to replace
              </span>
            }
            <button
              appButton
              variant="ghost"
              size="sm"
              type="button"
              [attr.aria-expanded]="!isCollapsed('documents')"
              (click)="toggleSection('documents')"
            >
              <app-icon [name]="isCollapsed('documents') ? 'chevron-down' : 'chevron-up'" size="sm" />
              <span>{{ isCollapsed('documents') ? 'Show' : 'Hide' }}</span>
            </button>
          </div>
        </div>
        @if (!isCollapsed('documents')) {
          <div class="p-4 sm:p-5 space-y-5">
            @if (state.applyDocuments().supporting.length > 0) {
              <div class="space-y-2">
                <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-600">Supporting Documents</h3>
                <app-table
                  [columns]="documentColumns()"
                  [data]="state.applyDocuments().supporting"
                  [customTemplates]="{ name: nameTemplate, file: fileTemplate, comment: commentTemplate, status: statusTemplate, action: actionTemplate }"
                />
              </div>
            }
            @if (state.applyDocuments().annexures.length > 0) {
              <div class="space-y-2">
                <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-600">Prescribed Annexures</h3>
                <app-table
                  [columns]="annexureColumns()"
                  [data]="state.applyDocuments().annexures"
                  [customTemplates]="{ name: nameTemplate, file: fileTemplate, comment: commentTemplate, status: statusTemplate, action: actionTemplate }"
                />
              </div>
            }
            @if (totalCount() === 0) {
              <p class="text-xs text-slate-500 italic">No documents are required for this EOI.</p>
            }
          </div>
        }
      </section>

      <ng-template #nameTemplate let-doc>
        <span class="text-[12.5px] font-medium text-slate-900 leading-snug block">{{ doc.name }}@if (doc.isMandatory) { <span class="text-red-600 font-bold"> *</span> }</span>
        @if (state.isSubmittedEditMode()) {
          <span class="block text-[11px] text-slate-500 mt-0.5">
            Supported: {{ formats(doc) }} &nbsp;|&nbsp; Max: {{ doc.maxFileSizeMb }} MB
          </span>
        }
        @if (errorOf(doc); as message) {
          <p class="text-[11px] text-rose-600 mt-1" role="alert">{{ message }}</p>
        }
      </ng-template>
      <ng-template #fileTemplate let-doc>
        @if (state.stagedReplacementFor(doc); as staged) {
          <div class="space-y-1 min-w-0 max-w-[260px]">
            <div class="flex items-center gap-1.5 min-w-0" [title]="staged.name">
              <app-icon name="refresh" size="xs" class="text-amber-600 shrink-0" />
              <span class="text-[12px] text-amber-900 font-semibold truncate">{{ staged.name }}</span>
              <span class="text-[11px] text-amber-700 tabular-nums shrink-0">({{ size(staged.size) }})</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                Pending replacement
              </span>
              <button appButton variant="ghost" size="sm" type="button" [disabled]="state.savingSubmittedEdit()" (click)="state.clearStagedReplacement(doc)">
                Undo
              </button>
            </div>
          </div>
        } @else if (doc.file; as file) {
          <div class="flex items-center gap-1.5 min-w-0 max-w-[230px]" [title]="file.fileName">
            <app-icon name="check-circle" size="xs" class="text-emerald-600 shrink-0" />
            <span class="text-[12px] text-slate-800 font-medium truncate">{{ file.fileName }}</span>
            <span class="text-[11px] text-slate-400 tabular-nums shrink-0">({{ size(file.sizeBytes) }})</span>
          </div>
        } @else {
          <span class="text-[12px] text-slate-400">-</span>
        }
      </ng-template>
      <ng-template #commentTemplate let-doc>
        <span class="text-[12px] break-words" [class.text-slate-700]="!!doc.comment?.trim()" [class.text-slate-400]="!doc.comment?.trim()">
          {{ doc.comment?.trim() || '-' }}
        </span>
      </ng-template>
      <ng-template #statusTemplate let-doc>
        @if (state.stagedReplacementFor(doc)) {
          <span class="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold whitespace-nowrap">Replaced</span>
        } @else if (doc.file) {
          <span class="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold whitespace-nowrap">Uploaded</span>
        } @else if (doc.isMandatory) {
          <span class="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold whitespace-nowrap">Missing</span>
        } @else {
          <span class="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-500 text-[11px] font-medium whitespace-nowrap">Optional</span>
        }
      </ng-template>
      <ng-template #actionTemplate let-doc>
        <div class="flex items-center justify-center gap-1.5 flex-nowrap whitespace-nowrap">
          @if (state.isSubmittedEditMode() && doc.requiredDocumentId !== null) {
            <input #replaceInput type="file" class="hidden" [accept]="accept(doc)" (change)="onReplaceFile($event, doc)" />
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              [disabled]="state.savingSubmittedEdit() || state.remainingEdits() === 0"
              (click)="replaceInput.click()"
            >
              <app-icon name="refresh" size="xs" />
              <span>{{ doc.file ? 'Replace' : 'Upload' }}</span>
            </button>
          }
          @if (state.stagedReplacementFor(doc) || doc.file) {
            <button appButton variant="ghost" size="sm" iconOnly type="button" (click)="state.viewApplyDocument(doc)" title="View Document" aria-label="View Document">
              <app-icon name="eye" size="sm" />
            </button>
          } @else if (!state.isSubmittedEditMode()) {
            <span class="text-[12px] text-slate-400">-</span>
          }
        </div>
      </ng-template>

      @if (state.isSubmittedEditMode()) {
        @if (state.editCompletedMessage(); as doneMsg) {
          <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5" role="status">
            <div class="flex items-center gap-2 font-bold text-emerald-900">
              <app-icon name="check-circle" size="sm" class="text-emerald-600 shrink-0" />
              <span>Document Changes Saved</span>
            </div>
            <p class="leading-relaxed text-emerald-900 pl-6">{{ doneMsg }}</p>
          </div>
        }

        @if (state.editSaveError(); as saveErr) {
          <div class="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800" role="alert">
            {{ saveErr }}
          </div>
        }

        @if (state.remainingEdits() === 0) {
          <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 space-y-1" role="status">
            <p class="font-bold text-slate-900">All Edit Attempts Completed ({{ state.maxEdits() }} of {{ state.maxEdits() }} Used)</p>
            <p class="text-slate-600 leading-relaxed">
              You have used all {{ state.maxEdits() }} allowed edit attempts for this EOI application. Further document replacements are no longer available.
            </p>
          </div>
        } @else {
          <!-- Statutory Self-Declaration & Undertaking (kept for document replacement confirmation) -->
          <div class="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2 text-xs text-amber-900">
            <label class="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                [ngModel]="state.declarationAgreed()"
                (ngModelChange)="state.declarationAgreed.set($event)"
                [disabled]="state.savingSubmittedEdit()"
                class="mt-1 w-4 h-4 text-navy border-amber-300 rounded focus:ring-navy accent-navy"
              />
              <div class="leading-relaxed">
                <span class="font-bold text-slate-900 block mb-0.5">Statutory Self-Declaration &amp; Undertaking:</span>
                <span class="text-slate-700">
                  I/We hereby declare that all information furnished and documents submitted are true, authentic, and correct to the best of my knowledge and belief. I understand that any deliberate misrepresentation shall lead to immediate disqualification of the EOI application and forfeiture of the Earnest Money Deposit (EMD).
                </span>
              </div>
            </label>
          </div>

          <div class="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-1.5">
            <p class="font-bold text-slate-900">Edit Attempt Notice</p>
            <p class="text-slate-700 leading-relaxed">
              Only documents can be replaced here; all other registration profile and EOI form particulars remain read-only.
              @if (state.remainingAfterCurrentEdit() > 0) {
                Once you save your changes, <strong>1 edit attempt will be over</strong> (Attempt <strong>{{ state.nextEditAttempt() }} of {{ state.maxEdits() }}</strong> — <strong>{{ state.remainingAfterCurrentEdit() }}</strong> edit attempt{{ state.remainingAfterCurrentEdit() === 1 ? '' : 's' }} remaining{{ state.schemeClosingDate() ? ' till ' + state.schemeClosingDate() : '' }}).
              } @else {
                Once you save your changes, <strong>your final edit attempt ({{ state.maxEdits() }} of {{ state.maxEdits() }}) will be over</strong> and no further edits will be permitted for this application.
              }
            </p>
          </div>
        }

        <div class="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button appButton variant="outline" size="lg" type="button" [disabled]="state.savingSubmittedEdit()" (click)="state.goToTenderStatus()">
            &larr; Back to EOI Status
          </button>
          @if (state.remainingEdits() > 0) {
            <button
              appButton
              size="lg"
              type="button"
              [loading]="state.savingSubmittedEdit()"
              [disabled]="state.pendingReplacementCount() === 0 || !state.declarationAgreed() || state.savingSubmittedEdit()"
              (click)="state.saveSubmittedEdit()"
            >
              Save Changes{{ state.pendingReplacementCount() > 0 ? ' (' + state.pendingReplacementCount() + ' Document' + (state.pendingReplacementCount() === 1 ? '' : 's') + ')' : '' }}
            </button>
          }
        </div>
      } @else {
        <!-- Declaration (sent with Submit Application) -->
        <div class="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2 text-xs text-amber-900">
          <label class="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              [ngModel]="state.declarationAgreed()"
              (ngModelChange)="state.declarationAgreed.set($event)"
              class="mt-1 w-4 h-4 text-navy border-amber-300 rounded focus:ring-navy accent-navy"
            />
            <div class="leading-relaxed">
              <span class="font-bold text-slate-900 block mb-0.5">Statutory Self-Declaration &amp; Undertaking:</span>
              <span class="text-slate-700">
                I/We hereby declare that all information furnished and documents submitted are true, authentic, and correct to the best of my knowledge and belief. I understand that any deliberate misrepresentation shall lead to immediate disqualification of the EOI application and forfeiture of the Earnest Money Deposit (EMD).
              </span>
            </div>
          </label>
        </div>

        <div class="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <button appButton variant="outline" size="lg" (click)="state.goToStep(state.stepIndexDocuments())">
            &larr; Back
          </button>
          <button appButton size="lg" (click)="state.goToStep(state.stepIndexProcFee())" [disabled]="!canProceed()">
            Proceed to Processing Fee Payment ({{ state.formattedProcessFee() }}) &rarr;
          </button>
        </div>
      }
    </div>
  `
})
export class Step4CompletePreviewComponent {
  protected readonly state = inject(SchemeFormState);

  private readonly sectionKeys = computed(() =>
    this.state.hasCustomFields()
      ? ['profile', 'eoiForm', 'customFields', 'documents']
      : ['profile', 'eoiForm', 'documents']
  );
  private readonly collapsed = signal<ReadonlySet<string>>(new Set());
  protected readonly allCollapsed = computed(() => this.sectionKeys().every(k => this.collapsed().has(k)));

  protected isCollapsed(key: string): boolean {
    return this.collapsed().has(key);
  }

  protected toggleSection(key: string): void {
    this.collapsed.update(curr => {
      const next = new Set(curr);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected collapseAll(): void {
    this.collapsed.set(new Set(this.sectionKeys()));
  }

  protected expandAll(): void {
    this.collapsed.set(new Set());
  }

  protected readonly documentColumns = computed<TableColumn<EoiApplyDocument>[]>(() => [
    { key: '$index', label: '#', align: 'center', width: 'w-12' },
    { key: 'name', label: 'Supporting Document', type: 'custom', width: 'min-w-[240px]' },
    { key: 'file', label: 'File', type: 'custom', width: 'min-w-[200px]' },
    { key: 'comment', label: 'Comment', type: 'custom', width: 'min-w-[140px]' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center', width: 'w-28 whitespace-nowrap' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: this.state.isSubmittedEditMode() ? 'w-44 whitespace-nowrap' : 'w-20 whitespace-nowrap' }
  ]);

  protected readonly annexureColumns = computed<TableColumn<EoiApplyDocument>[]>(() => [
    { key: '$index', label: '#', align: 'center', width: 'w-12' },
    { key: 'name', label: 'Annexure Name', type: 'custom', width: 'min-w-[240px]' },
    { key: 'file', label: 'File', type: 'custom', width: 'min-w-[200px]' },
    { key: 'comment', label: 'Comment', type: 'custom', width: 'min-w-[140px]' },
    { key: 'status', label: 'Status', type: 'custom', align: 'center', width: 'w-28 whitespace-nowrap' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: this.state.isSubmittedEditMode() ? 'w-44 whitespace-nowrap' : 'w-20 whitespace-nowrap' }
  ]);

  protected readonly totalCount = computed(() => this.state.application()?.documents.length ?? 0);
  protected readonly uploadedCount = computed(() => (this.state.application()?.documents ?? []).filter(d => !!d.file).length);

  /** The fee steps open once the backend has everything for steps 1-3 and the declaration is ticked. */
  protected readonly canProceed = computed(() => this.state.declarationAgreed() && this.state.pendingBeforeFees().length === 0);

  protected readonly otrPersonName = computed(() => otrPersonName(this.state.application()?.profile));

  protected answer(field: EoiCustomField): string {
    return answerText(field, this.state.customFieldAnswers()[field.key]);
  }

  protected accept(doc: EoiApplyDocument): string {
    return acceptOf(doc);
  }

  protected formats(doc: EoiApplyDocument): string {
    return formatsOf(doc);
  }

  protected errorOf(doc: EoiApplyDocument): string {
    return doc.requiredDocumentId === null ? '' : this.state.docErrors()[doc.requiredDocumentId] ?? '';
  }

  protected onReplaceFile(event: Event, doc: EoiApplyDocument): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.state.stageDocumentReplacement(doc, file);
  }

  protected size(bytes: number): string {
    return formatBytes(bytes);
  }
}
