import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, DetailFieldComponent, IconComponent } from '../../../shared';
import { SdcAnswers, SdcField, SdcFile } from '../api/sdc-api.models';
import { isFileField, sectionsOf, sizeLabel, spanClass, textOf } from '../api/sdc-form.util';

/**
 * Answers of an SDC form as submitted (read-only): each section with its fields, the backend's display text of each
 * answer and the files of file / photo fields. Opening a file is left to the parent (it knows the file's endpoint).
 */
@Component({
  selector: 'app-sdc-answers-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, DetailFieldComponent, IconComponent],
  template: `
    @if (answers(); as a) {
      <div class="space-y-5">
        @for (section of sections(); track section.title) {
          <div>
            <h3 class="text-sm font-semibold text-slate-800 pb-1 mb-3 border-b border-slate-200">{{ section.title }}</h3>
            <div class="grid grid-cols-12 gap-x-6 gap-y-4">
              @for (f of section.fields; track f.fieldKey) {
                @if (f.fieldType === 'heading') {
                  <p class="col-span-12 text-xs font-semibold text-slate-600">{{ f.label }}</p>
                } @else if (isFile(f)) {
                  <div [class]="span(f)">
                    <p class="text-xs font-semibold text-slate-500">{{ f.label }}</p>
                    @if ((a.files[f.fieldKey] ?? []).length) {
                      <ul class="mt-1 space-y-1">
                        @for (file of a.files[f.fieldKey] ?? []; track file.id) {
                          <li class="flex items-center gap-2 text-[13px]">
                            <app-icon [name]="f.fieldType === 'photo' ? 'camera' : 'document'" size="sm" />
                            <span class="truncate">{{ file.fileName }}</span>
                            <span class="text-[11px] text-slate-400">{{ size(file.sizeBytes) }}</span>
                            <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View file" (click)="viewFile.emit(file)">
                              <app-icon name="eye" size="sm" />
                            </button>
                          </li>
                        }
                      </ul>
                    } @else {
                      <p class="text-[13px] text-slate-400">-</p>
                    }
                  </div>
                } @else if (shown(f)) {
                  <div [class]="span(f)">
                    <app-detail-field [label]="f.label" [value]="valueOf(f)" />
                  </div>
                }
              }
            </div>
          </div>
        }
      </div>
    }
  `
})
export class SdcAnswersViewComponent {
  readonly answers = input<SdcAnswers | null>(null);
  /** Hide fields that have no answer (a hidden field of the form has none). */
  readonly hideEmpty = input(true);
  readonly viewFile = output<SdcFile>();

  readonly sections = computed(() => sectionsOf(this.answers()?.form.fields ?? []));

  isFile(f: SdcField): boolean {
    return isFileField(f);
  }

  span(f: SdcField): string {
    return spanClass(f);
  }

  size(bytes: number): string {
    return sizeLabel(bytes);
  }

  valueOf(f: SdcField): string {
    const a = this.answers();
    if (!a) return '-';
    const shown = a.display[f.fieldKey];
    if (shown !== undefined && shown !== null && shown !== '') return shown;
    const raw = a.values[f.fieldKey];
    if (f.fieldType === 'checkbox') return raw === true ? 'Yes' : 'No';
    return textOf(raw) ?? '-';
  }

  shown(f: SdcField): boolean {
    if (!this.hideEmpty()) return true;
    const a = this.answers();
    if (!a) return false;
    return (a.display[f.fieldKey] ?? '') !== '' || textOf(a.values[f.fieldKey]) !== null;
  }
}
