import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormInputComponent } from '../../../shared/components/form-controls/form-input/form-input.component';
import { FormSelectComponent, SelectItem } from '../../../shared/components/form-controls/form-select/form-select.component';
import { FormTextareaComponent } from '../../../shared/components/form-controls/form-textarea/form-textarea.component';
import { FormFileUploadComponent } from '../../../shared/components/form-controls/form-file-upload/form-file-upload.component';
import { OtrDocument, OtrFieldDef, OtrStepValues, OtrValue } from '../models/otr-api.model';
import { fieldOptions, isFieldCopied, isFieldRequired, resolveOtrDateBound, toFileDoc } from '../otr-form.util';

/**
 * One field of the backend's OTR form definition, drawn with the kit form controls. It shows the value, the "*"
 * marker and the backend's error message; it never checks the value itself.
 */
@Component({
  selector: 'app-otr-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormInputComponent, FormSelectComponent, FormTextareaComponent, FormFileUploadComponent],
  template: `
    @let f = field();
    @switch (f.type) {
      @case ('textarea') {
        <app-form-textarea
          [label]="f.label"
          [value]="text()"
          (valueChange)="valueChange.emit($event)"
          [placeholder]="f.placeholder ?? ''"
          [required]="required()"
          [disabled]="locked()"
          [maxLength]="f.rules?.maxLength"
          [hint]="f.hint"
          [rows]="2"
          [error]="error()"
        />
      }
      @case ('select') {
        @if (freeText()) {
          <!-- No master list for the chosen parent (e.g. districts of a state not in the District Master): type it. -->
          <app-form-input
            [label]="f.label"
            [value]="text()"
            (valueChange)="valueChange.emit($event)"
            [placeholder]="'Enter ' + f.label.toLowerCase()"
            [required]="required()"
            [disabled]="locked()"
            [error]="error()"
          />
        } @else {
        <app-form-select
          [label]="f.label"
          [value]="text()"
          (valueChange)="valueChange.emit($event)"
          [items]="items()"
          [placeholder]="f.placeholder ?? 'Please select'"
          [required]="required()"
          [disabled]="locked()"
          [error]="error()"
        />
        }
      }
      @case ('multiselect') {
        <app-form-select
          [label]="f.label"
          [multiple]="true"
          [values]="list()"
          (valuesChange)="valueChange.emit($event)"
          [items]="items()"
          [placeholder]="f.placeholder ?? 'Please select'"
          [required]="required()"
          [disabled]="locked()"
          [error]="error()"
        />
      }
      @case ('checkbox') {
        <div class="py-3 px-4 bg-slate-50/70 border border-[#D6E3F0] rounded-lg">
          <label class="inline-flex items-center gap-2.5 text-sm font-medium text-[#334155] cursor-pointer select-none">
            <input
              type="checkbox"
              [checked]="value() === true"
              [disabled]="locked()"
              (change)="valueChange.emit($any($event.target).checked)"
              class="w-4.5 h-4.5 accent-[#8B104D] cursor-pointer"
            />
            <span>{{ f.label }}</span>
          </label>
          @if (error()) {
            <p class="text-[11px] text-rose-600 font-medium mt-1 mb-0">{{ error() }}</p>
          }
        </div>
      }
      @case ('file') {
        <app-form-file-upload
          [label]="f.label"
          [fileDoc]="fileDoc()"
          [accept]="f.accept || '.pdf,.jpg,.jpeg,.png'"
          [maxSizeMb]="f.maxSizeMb ?? 25"
          [required]="required()"
          [disabled]="disabled() || uploading()"
          [uploading]="uploading()"
          [identifying]="f.documentType === 'identity-document'"
          [dropzoneStyle]="true"
          [uploadPrompt]="fileUploadPrompt()"
          [hint]="f.hint"
          [serverUpload]="true"
          [error]="error()"
          (fileSelected)="fileSelected.emit($event)"
          (removeRequested)="fileRemoved.emit()"
          (viewRequested)="fileViewed.emit()"
        />
      }
      @default {
        <app-form-input
          [label]="label()"
          [value]="text()"
          (valueChange)="valueChange.emit($event)"
          [type]="inputType()"
          [placeholder]="placeholder()"
          [required]="required()"
          [disabled]="locked()"
          [numericOnly]="isNumericOnly()"
          [uppercase]="f.transform === 'upper'"
          [maxLength]="maxLength()"
          [min]="minInputAttr()"
          [max]="maxInputAttr()"
          [hint]="f.hint"
          [error]="displayError()"
        />
      }
    }
  `
})
export class OtrFieldComponent {
  readonly field = input.required<OtrFieldDef>();
  /** All values of the step (conditions and dependent options read them). */
  readonly values = input.required<OtrStepValues>();
  readonly error = input<string | undefined>(undefined);
  readonly document = input<OtrDocument | undefined>(undefined);
  readonly disabled = input(false);
  readonly uploading = input(false);

  readonly valueChange = output<OtrValue>();
  readonly fileSelected = output<File>();
  readonly fileRemoved = output<void>();
  readonly fileViewed = output<void>();

  readonly value = computed(() => this.values()[this.field().key]);
  readonly text = computed(() => {
    const v = this.value();
    return typeof v === 'string' ? v : '';
  });
  readonly list = computed(() => {
    const v = this.value();
    return Array.isArray(v) ? v : [];
  });
  readonly required = computed(() => isFieldRequired(this.field(), this.values()));
  /** Read-only while it mirrors another field ("same as registered address"), or when the form is locked. */
  readonly locked = computed(() => this.disabled() || isFieldCopied(this.field(), this.values()));
  readonly items = computed<SelectItem[]>(() => fieldOptions(this.field(), this.values()));
  readonly freeText = computed(() => {
    const f = this.field();
    return !!f.optionsByParent && !!f.dependsOn && !!this.values()[f.dependsOn] && this.items().length === 0;
  });
  readonly fileDoc = computed(() => toFileDoc(this.document()));
  readonly inputType = computed<'text' | 'email' | 'date' | 'tel' | 'number'>(() => {
    switch (this.field().type) {
      case 'email': return 'email';
      case 'date': return 'date';
      case 'tel': return 'tel';
      case 'number': return 'number';
      default: return 'text';
    }
  });

  readonly label = computed(() => {
    const f = this.field();
    if (f.key === 'identityDocumentNumber') {
      const selectedType = String(this.values()['identityDocumentType'] ?? '').trim();
      return selectedType ? `${selectedType} Number` : 'Document Number';
    }
    return f.label;
  });

  readonly placeholder = computed(() => {
    const f = this.field();
    if (f.key === 'identityDocumentNumber') {
      const selectedType = String(this.values()['identityDocumentType'] ?? '').trim();
      return selectedType ? `Enter ${selectedType} number` : (f.placeholder ?? 'Enter document number');
    }
    return f.placeholder ?? '';
  });

  readonly fileUploadPrompt = computed(() => {
    const f = this.field();
    if (this.uploading()) {
      return f.documentType === 'identity-document' ? 'Identifying document...' : 'Validating & uploading...';
    }
    if (f.key === 'identityDocumentDoc') {
      const selectedType = String(this.values()['identityDocumentType'] ?? '').trim();
      return selectedType ? `Upload ${selectedType}` : (f.placeholder ?? 'Upload Authorized Person Identity Document');
    }
    return f.placeholder ?? `Upload ${f.label.replace(/^Upload\s+/i, '')}`;
  });

  readonly isNumericOnly = computed(() => {
    const f = this.field();
    if (f.key === 'identityDocumentNumber') {
      const selectedType = String(this.values()['identityDocumentType'] ?? '').trim().toLowerCase();
      // Aadhaar Card is digits only (12 digits)
      if (selectedType === 'aadhaar card') return true;
    }
    return !!f.numericOnly;
  });

  readonly displayError = computed(() => {
    const err = this.error();
    if (!err) return undefined;
    const f = this.field();
    if (f.key === 'identityDocumentNumber') {
      const lbl = this.label();
      return err.replace(/Aadhaar \/ Document Number|Identity document number/gi, lbl);
    }
    return err;
  });

  readonly maxLength = computed<number | undefined>(() => {
    const f = this.field();
    if (f.key === 'identityDocumentNumber') {
      const selectedType = String(this.values()['identityDocumentType'] ?? '').trim().toLowerCase();
      switch (selectedType) {
        case 'aadhaar card': return 12;
        case 'pan card': return 10;
        case 'voter id card': return 10;
        case 'jan aadhaar card': return 10;
        case 'passport': return 8;
        default: return 50;
      }
    }
    if (f.type === 'number') return undefined;
    if (f.rules?.maxLength) return f.rules.maxLength;
    if (f.type === 'tel') return 10;
    return undefined;
  });

  readonly minInputAttr = computed<string | undefined>(() => {
    const f = this.field();
    if (f.type === 'date') return resolveOtrDateBound(f.minDate);
    if (f.type === 'number') return this.numberText(f.rules?.min);
    return undefined;
  });

  readonly maxInputAttr = computed<string | undefined>(() => {
    const f = this.field();
    if (f.type === 'date') return resolveOtrDateBound(f.maxDate);
    if (f.type === 'number') return this.numberText(f.rules?.max);
    return undefined;
  });

  numberText(value: number | undefined): string | undefined {
    return value === undefined ? undefined : String(value);
  }
}
