import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { OtrDocument, OtrErrorMap, OtrFieldDef, OtrFormDef, OtrStepDef, OtrStepValues } from '../models/otr-api.model';
import { displayValue, formSteps, formatFileSize, isFieldVisible } from '../otr-form.util';

interface ReviewRow {
  field: OtrFieldDef;
  text: string;
  document?: OtrDocument;
  error?: string;
}

interface ReviewSection {
  title: string;
  rows: ReviewRow[];
}

interface ReviewStep {
  step: OtrStepDef;
  sections: ReviewSection[];
  errorCount: number;
}

/** "Preview & Submit": every answer of the form steps, the documents and the declaration. */
@Component({
  selector: 'app-otr-review',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent],
  template: `
    <div class="space-y-5">
      @for (item of review(); track item.step.key) {
        <section class="rounded-lg border border-[#D6E3F0] overflow-hidden">
          @if (showStepTitle()) {
          <div class="flex items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-b border-[#D6E3F0]">
            <h3 class="text-[15px] font-semibold text-[#1E3A5F]">
              {{ item.step.number }}. {{ item.step.title }}
              @if (item.errorCount > 0) {
                <span class="ml-2 text-xs font-semibold text-rose-600">{{ item.errorCount }} to correct</span>
              }
            </h3>
            <div class="flex items-center gap-1.5 shrink-0">
              @if (canEditStep(item.step.key)) {
                <button appButton variant="outline" size="sm" type="button" (click)="editStep.emit(item.step.number)">
                  <app-icon name="edit" size="sm" />
                  <span>Edit</span>
                </button>
              }
              @if (collapsible()) {
                <button
                  appButton
                  variant="ghost"
                  size="sm"
                  type="button"
                  [attr.aria-expanded]="!isStepCollapsed(item.step.key)"
                  (click)="toggleStep(item.step.key)"
                >
                  <app-icon [name]="isStepCollapsed(item.step.key) ? 'chevron-down' : 'chevron-up'" size="sm" />
                  <span>{{ isStepCollapsed(item.step.key) ? 'Show' : 'Hide' }}</span>
                </button>
              }
            </div>
          </div>
          }

          @if (!collapsible() || !isStepCollapsed(item.step.key)) {
          <div class="p-4 space-y-4">
            @for (section of item.sections; track section.title) {
              <div>
                <h4 class="text-[13px] font-semibold text-slate-700 mb-2">{{ section.title }}</h4>
                <dl class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5">
                  @for (row of section.rows; track row.field.key) {
                    <div class="min-w-0" [class.md:col-span-2]="(row.field.colSpan ?? 1) > 1">
                      <dt class="text-[11.5px] font-medium text-slate-500">{{ row.field.label }}</dt>
                      <dd class="text-[13px] text-slate-900 break-words">
                        @if (row.field.type === 'file') {
                          @let staged = stagedFiles()[row.field.key];
                          @let replaceErr = replaceErrors()[row.field.key];
                          @if (staged || row.document) {
                            <div class="mt-1 flex flex-wrap items-center justify-between gap-2.5 rounded-lg border px-3 py-2"
                                 [class.border-amber-300]="!!staged"
                                 [class.bg-amber-50/50]="!!staged"
                                 [class.border-[#D6E3F0]]="!staged"
                                 [class.bg-slate-50/70]="!staged">
                              <div class="flex items-center gap-2.5 min-w-0 flex-1 basis-[180px]">
                                @switch (fileKind(staged ? staged.name : row.document!.fileName)) {
                                  @case ('pdf') {
                                    <span class="w-8 h-8 rounded-md bg-rose-50 flex items-center justify-center shrink-0" title="PDF Document">
                                      <app-icon name="pdf-badge" solid size="auto" class="w-5 h-5 text-[#E5252A] select-none" />
                                    </span>
                                  }
                                  @case ('image') {
                                    <span class="w-8 h-8 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center shrink-0" title="Image Document">
                                      <app-icon name="camera" size="sm" />
                                    </span>
                                  }
                                  @default {
                                    <span class="w-8 h-8 rounded-md bg-[#FDF2F8] text-[#7C0E44] flex items-center justify-center shrink-0" title="Document">
                                      <app-icon name="document" size="sm" />
                                    </span>
                                  }
                                }
                                <div class="min-w-0">
                                  <div class="text-[12.5px] font-medium text-slate-900 truncate" [title]="staged ? staged.name : row.document!.fileName">
                                    {{ staged ? staged.name : row.document!.fileName }}
                                  </div>
                                  @if (staged) {
                                    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                                      <span class="text-[11px] text-amber-800 font-medium tabular-nums">{{ size(staged.size) }} · Pending replacement</span>
                                      <button appButton variant="ghost" size="sm" type="button" [disabled]="replaceDisabled()" (click)="undoReplaceDocument.emit(row.field.key)">
                                        Undo
                                      </button>
                                    </div>
                                  } @else if (row.document?.sizeBytes; as bytes) {
                                    <div class="text-[11px] text-slate-500 tabular-nums">{{ size(bytes) }}</div>
                                  }
                                </div>
                              </div>
                              <div class="flex items-center gap-1.5 shrink-0">
                                @if (allowDocumentReplace()) {
                                  <input #otrReplaceInput type="file" class="hidden" [accept]="row.field.accept || '.pdf,.jpg,.jpeg,.png'" (change)="onReplaceFile($event, row.field.key)" />
                                  <button appButton variant="outline" size="sm" type="button" [disabled]="replaceDisabled()" (click)="otrReplaceInput.click()">
                                    <app-icon name="refresh" size="sm" />
                                    <span>Replace</span>
                                  </button>
                                }
                                @if (staged || row.document) {
                                  <button appButton variant="outline" size="sm" type="button" (click)="viewDocument.emit(row.field.key)">
                                    <app-icon name="eye" size="sm" />
                                    <span>View</span>
                                  </button>
                                }
                              </div>
                            </div>
                          } @else {
                            <div class="mt-1 flex items-center gap-2 flex-wrap">
                              <span class="inline-flex items-center gap-1.5 rounded-md border border-dashed border-slate-200 bg-slate-50 px-2.5 py-1 text-[12px] text-slate-400">
                                <app-icon name="document" size="sm" />
                                <span>Not uploaded</span>
                              </span>
                              @if (allowDocumentReplace()) {
                                <input #otrUploadInput type="file" class="hidden" [accept]="row.field.accept || '.pdf,.jpg,.jpeg,.png'" (change)="onReplaceFile($event, row.field.key)" />
                                <button appButton variant="outline" size="sm" type="button" [disabled]="replaceDisabled()" (click)="otrUploadInput.click()">
                                  <app-icon name="refresh" size="sm" />
                                  <span>Replace</span>
                                </button>
                              }
                            </div>
                          }
                          @if (replaceErr) {
                            <p class="text-[11px] text-rose-600 font-medium mt-1 mb-0" role="alert">{{ replaceErr }}</p>
                          }
                        } @else {
                          {{ row.text || '-' }}
                        }
                      </dd>
                      @if (row.error) {
                        <p class="text-[11px] text-rose-600 font-medium mt-0.5 mb-0">{{ row.error }}</p>
                      }
                    </div>
                  }
                </dl>
              </div>
            }
          </div>
          }
        </section>
      }

      @if (declaration()) {
        <div class="p-4 rounded-lg border border-[#D6E3F0] bg-slate-50/70">
          <label class="flex items-start gap-2.5 text-[13px] text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              class="mt-0.5 w-4.5 h-4.5 accent-[#8B104D] cursor-pointer shrink-0"
              [checked]="accepted()"
              [disabled]="readOnly()"
              (change)="acceptedChange.emit($any($event.target).checked)"
            />
            <span>{{ declaration() }}</span>
          </label>
          @if (declarationError()) {
            <p class="text-[11px] text-rose-600 font-medium mt-1.5 mb-0">{{ declarationError() }}</p>
          }
        </div>
      }
    </div>
  `
})
export class OtrReviewComponent {
  readonly form = input.required<OtrFormDef>();
  /** Answers per step key. */
  readonly values = input.required<Record<string, OtrStepValues>>();
  readonly documents = input<Record<string, OtrDocument>>({});
  readonly errors = input<OtrErrorMap>({});
  readonly declaration = input<string | undefined>(undefined);
  readonly accepted = input(false);
  readonly declarationError = input<string | undefined>(undefined);
  readonly readOnly = input(false);
  /** Optional explicit list of step keys that can show the Edit button (overrides !readOnly when provided). */
  readonly editableStepKeys = input<readonly string[] | null>(null);
  /** Show only these steps (by step key); null shows every step. */
  readonly stepKeys = input<readonly string[] | null>(null);
  /** The "1. Organisation Details" bar above each step; off when the page already titles the step. */
  readonly showStepTitle = input(true);
  /** Allow collapsing/hiding each step card (Organisation Details, Authorized Person, Bank Details). */
  readonly collapsible = input(false);
  /** Show a Replace button before View on file fields (used in submitted EOI preview edit mode). */
  readonly allowDocumentReplace = input(false);
  readonly replaceDisabled = input(false);
  readonly stagedFiles = input<Record<string, File>>({});
  readonly replaceErrors = input<Record<string, string>>({});

  readonly editStep = output<number>();
  readonly viewDocument = output<string>();
  readonly replaceDocument = output<{ fieldKey: string; file: File }>();
  readonly undoReplaceDocument = output<string>();
  readonly acceptedChange = output<boolean>();

  readonly review = computed<ReviewStep[]>(() => {
    const all = this.values();
    const docs = this.documents();
    const errors = this.errors();
    const only = this.stepKeys();
    return formSteps(this.form()).filter(step => !only || only.includes(step.key)).map(step => {
      const values = all[step.key] ?? {};
      const stepErrors = errors[step.key] ?? {};
      const sections = step.sections
        .map(section => ({
          title: section.group ? `${section.group} - ${section.title}` : section.title,
          rows: section.fields
            .filter(f => isFieldVisible(f, values))
            .map(field => ({
              field,
              text: field.type === 'file' ? '' : displayValue(field, values[field.key], values),
              document: field.type === 'file' ? docs[field.key] : undefined,
              error: stepErrors[field.key]
            }))
        }))
        .filter(s => s.rows.length > 0);
      return { step, sections, errorCount: Object.keys(stepErrors).length };
    });
  });

  private readonly collapsedSteps = signal<ReadonlySet<string>>(new Set());

  isStepCollapsed(stepKey: string): boolean {
    return this.collapsedSteps().has(stepKey);
  }

  toggleStep(stepKey: string): void {
    this.collapsedSteps.update(curr => {
      const next = new Set(curr);
      if (next.has(stepKey)) next.delete(stepKey);
      else next.add(stepKey);
      return next;
    });
  }

  canEditStep(stepKey: string): boolean {
    const editable = this.editableStepKeys();
    return editable !== null ? editable.includes(stepKey) : !this.readOnly();
  }

  size(bytes: number): string {
    return formatFileSize(bytes);
  }

  onReplaceFile(event: Event, fieldKey: string): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.replaceDocument.emit({ fieldKey, file });
  }

  fileKind(fileName: string): 'pdf' | 'image' | 'other' {
    const ext = fileName.trim().toLowerCase().split('.').pop();
    if (ext === 'pdf') return 'pdf';
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return 'image';
    return 'other';
  }
}
