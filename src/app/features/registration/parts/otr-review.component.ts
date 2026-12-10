import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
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
            <h3 class="text-[15px] font-semibold text-[#1E3A5F] m-0">
              {{ item.step.number }}. {{ item.step.title }}
              @if (item.errorCount > 0) {
                <span class="ml-2 text-xs font-semibold text-rose-600">{{ item.errorCount }} to correct</span>
              }
            </h3>
            @if (canEditStep(item.step.key)) {
              <button appButton variant="outline" size="sm" type="button" (click)="editStep.emit(item.step.number)">
                <app-icon name="edit" size="sm" />
                <span>Edit</span>
              </button>
            }
          </div>
          }

          <div class="p-4 space-y-4">
            @for (section of item.sections; track section.title) {
              <div>
                <h4 class="text-[13px] font-semibold text-slate-700 m-0 mb-2">{{ section.title }}</h4>
                <dl class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 m-0">
                  @for (row of section.rows; track row.field.key) {
                    <div class="min-w-0" [class.md:col-span-2]="(row.field.colSpan ?? 1) > 1">
                      <dt class="text-[11.5px] font-medium text-slate-500">{{ row.field.label }}</dt>
                      <dd class="m-0 text-[13px] text-slate-900 break-words">
                        @if (row.field.type === 'file') {
                          @if (row.document; as doc) {
                            <div class="mt-1 flex items-center justify-between gap-3 rounded-lg border border-[#D6E3F0] bg-slate-50/70 px-3 py-2">
                              <div class="flex items-center gap-2.5 min-w-0">
                                @switch (fileKind(doc.fileName)) {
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
                                    <span class="w-8 h-8 rounded-md bg-[#FDF2F8] text-[#0B3D91] flex items-center justify-center shrink-0" title="Document">
                                      <app-icon name="document" size="sm" />
                                    </span>
                                  }
                                }
                                <div class="min-w-0">
                                  <div class="text-[12.5px] font-medium text-slate-900 truncate" [title]="doc.fileName">{{ doc.fileName }}</div>
                                  @if (doc.sizeBytes) {
                                    <div class="text-[11px] text-slate-500 tabular-nums">{{ size(doc.sizeBytes) }}</div>
                                  }
                                </div>
                              </div>
                              <button appButton variant="outline" size="sm" type="button" (click)="viewDocument.emit(row.field.key)">
                                <app-icon name="eye" size="sm" />
                                <span>View</span>
                              </button>
                            </div>
                          } @else {
                            <span class="mt-1 inline-flex items-center gap-1.5 rounded-md border border-dashed border-slate-200 bg-slate-50 px-2.5 py-1 text-[12px] text-slate-400">
                              <app-icon name="document" size="sm" />
                              <span>Not uploaded</span>
                            </span>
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

  readonly editStep = output<number>();
  readonly viewDocument = output<string>();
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

  canEditStep(stepKey: string): boolean {
    const editable = this.editableStepKeys();
    return editable !== null ? editable.includes(stepKey) : !this.readOnly();
  }

  size(bytes: number): string {
    return formatFileSize(bytes);
  }

  fileKind(fileName: string): 'pdf' | 'image' | 'other' {
    const ext = fileName.trim().toLowerCase().split('.').pop();
    if (ext === 'pdf') return 'pdf';
    if (ext === 'png' || ext === 'jpg' || ext === 'jpeg') return 'image';
    return 'other';
  }
}
