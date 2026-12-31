import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  FormFileUploadComponent,
  IconComponent,
  InputDirective,
  DateInputComponent,
  SwitchComponent
} from '../../../shared';
import { SdcField, SdcFile, SdcFiles, SdcForm, SdcValues } from '../api/sdc-api.models';
import { acceptOf, canAddFile, fileHint, gpsOf, isFileField, isVisible, sectionsOf, sizeLabel, spanClass } from '../api/sdc-form.util';

/**
 * An SDC form (Form Manager "sdc-registration" / "sdc-inspection") to fill in. Every field, its section, order, width,
 * options, limits and visibility come from the backend schema; the backend checks the answers again on save / submit
 * and its blockers are passed back in as `errors`. Files are uploaded one at a time by the parent (`upload`), which
 * owns the API calls; this component only renders and emits.
 */
@Component({
  selector: 'app-sdc-answers-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, FormsModule, ButtonComponent, DropdownComponent, FormFileUploadComponent, IconComponent, InputDirective, DateInputComponent, SwitchComponent],
  template: `
    <div class="space-y-6">
      @for (section of sections(); track section.title) {
        <div>
          <h3 class="text-sm font-semibold text-slate-800 pb-1 mb-3 border-b border-slate-200">{{ section.title }}</h3>
          <div class="grid grid-cols-12 gap-x-5 gap-y-4 items-start">
            @for (f of section.fields; track f.fieldKey) {
              @if (shown(f)) {
                @if (f.fieldType === 'heading') {
                  <p class="col-span-12 text-xs font-semibold text-slate-600">{{ f.label }}</p>
                } @else {
                  <div [class]="span(f)">
                    @if (f.fieldType !== 'checkbox') {
                      <label class="block mb-1 text-xs font-semibold text-slate-700" [attr.for]="'sdc-' + f.fieldKey">
                        {{ f.label }}@if (f.isRequired && !f.readOnly) {<span class="text-rose-600">*</span>}
                      </label>
                    }

                    @switch (f.fieldType) {
                      @case ('textarea') {
                        <textarea appInput [id]="'sdc-' + f.fieldKey" rows="3" class="w-full" [invalid]="!!error(f)"
                          [disabled]="locked(f)" [placeholder]="f.placeholder || ''" [maxlength]="f.validation?.maxLength ?? 4000"
                          [ngModel]="text(f)" (ngModelChange)="set(f, $event)"></textarea>
                      }
                      @case ('select') {
                        <app-dropdown size="sm" [inputId]="'sdc-' + f.fieldKey" [options]="options(f)" [value]="text(f)" [invalid]="!!error(f)"
                          [disabled]="locked(f)" [searchable]="options(f).length > 8" [clearable]="!f.isRequired" (valueChange)="set(f, $event)" />
                      }
                      @case ('master-select') {
                        <app-dropdown size="sm" [inputId]="'sdc-' + f.fieldKey" [options]="options(f)" [value]="text(f)" [invalid]="!!error(f)"
                          [disabled]="locked(f)" [searchable]="true" [clearable]="!f.isRequired" (valueChange)="set(f, $event)" />
                      }
                      @case ('radio') {
                        <app-dropdown size="sm" [inputId]="'sdc-' + f.fieldKey" [options]="options(f)" [value]="text(f)" [invalid]="!!error(f)"
                          [disabled]="locked(f)" (valueChange)="set(f, $event)" />
                      }
                      @case ('multiselect') {
                        <app-dropdown multiple size="sm" [inputId]="'sdc-' + f.fieldKey" [options]="options(f)" [values]="list(f)" [invalid]="!!error(f)"
                          [disabled]="locked(f)" [searchable]="true" (valuesChange)="set(f, $event)" />
                      }
                      @case ('checkbox') {
                        <div class="flex items-start gap-3 pt-1">
                          <app-switch color="navy" [checked]="values()[f.fieldKey] === true" [disabled]="locked(f)" [label]="f.label"
                            (toggled)="set(f, $event)" />
                          <span class="text-[13px] text-slate-700">
                            {{ f.label }}@if (f.isRequired) {<span class="text-rose-600">*</span>}
                          </span>
                        </div>
                      }
                      @case ('gps') {
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input appInput size="sm" type="number" step="0.000001" class="w-full tabular-nums" [id]="'sdc-' + f.fieldKey"
                            placeholder="Latitude" [disabled]="locked(f)" [invalid]="!!error(f)" [ngModel]="gps(f)?.latitude ?? null"
                            (ngModelChange)="setGps(f, 'latitude', $event)" />
                          <input appInput size="sm" type="number" step="0.000001" class="w-full tabular-nums" placeholder="Longitude"
                            [disabled]="locked(f)" [invalid]="!!error(f)" [ngModel]="gps(f)?.longitude ?? null"
                            (ngModelChange)="setGps(f, 'longitude', $event)" />
                        </div>
                        @if (!locked(f)) {
                          <div class="mt-1.5 flex items-center gap-2">
                            <button appButton variant="outline" size="sm" type="button" [disabled]="locating()" (click)="locate(f)">
                              <app-icon name="map-pin" size="sm" />
                              {{ locating() ? 'Finding location...' : 'Use my current location' }}
                            </button>
                            @if (locateError()) { <span class="text-[11px] text-rose-700">{{ locateError() }}</span> }
                          </div>
                        }
                      }
                      @case ('file') {
                        <ng-container [ngTemplateOutlet]="filesTpl" [ngTemplateOutletContext]="{ $implicit: f }" />
                      }
                      @case ('photo') {
                        <ng-container [ngTemplateOutlet]="filesTpl" [ngTemplateOutletContext]="{ $implicit: f }" />
                      }
                      @default {
                        @if (f.fieldType === 'date') {
                          <app-date-input size="sm" [inputId]="'sdc-' + f.fieldKey" [ariaLabel]="f.label" [invalid]="!!error(f)"
                            [disabled]="locked(f)" [min]="dateLimit(f.minDate)" [max]="dateLimit(f.maxDate)"
                            [ngModel]="text(f)" (ngModelChange)="set(f, $event)" />
                        } @else {
                        <input appInput size="sm" class="w-full" [id]="'sdc-' + f.fieldKey" [type]="inputType(f)" [invalid]="!!error(f)"
                          [class.tabular-nums]="f.fieldType === 'number' || f.fieldType === 'phone'"
                          [disabled]="locked(f)" [placeholder]="f.placeholder || ''" [maxlength]="maxLength(f)"
                          [min]="f.fieldType === 'date' ? dateLimit(f.minDate) : (f.validation?.minValue ?? null)"
                          [max]="f.fieldType === 'date' ? dateLimit(f.maxDate) : (f.validation?.maxValue ?? null)"
                          [ngModel]="text(f)" (ngModelChange)="set(f, $event)" />
                        }
                      }
                    }

                    @if (error(f); as e) {
                      <p class="mt-1 text-[11px] font-medium text-rose-700">{{ e }}</p>
                    } @else if (f.tooltip) {
                      <p class="mt-1 text-[11px] text-slate-500">{{ f.tooltip }}</p>
                    }
                  </div>
                }
              }
            }
          </div>
        </div>
      }
    </div>

    <ng-template #filesTpl let-f>
      @if ((files()[f.fieldKey] ?? []).length) {
        <ul class="mb-2 space-y-1">
          @for (file of files()[f.fieldKey] ?? []; track file.id) {
            <li class="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[13px]">
              <app-icon [name]="f.fieldType === 'photo' ? 'camera' : 'document'" size="sm" />
              <span class="flex-1 truncate">{{ file.fileName }}</span>
              <span class="text-[11px] text-slate-400">{{ size(file.sizeBytes) }}</span>
              <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View file" (click)="viewFile.emit(file)">
                <app-icon name="eye" size="sm" />
              </button>
              @if (!disabled()) {
                <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove file" [disabled]="busyField() !== null"
                  (click)="removeFile.emit(file)">
                  <app-icon name="trash" size="sm" />
                </button>
              }
            </li>
          }
        </ul>
      }
      @if (!disabled() && canAdd(f)) {
        <app-form-file-upload [serverUpload]="true" [dropzoneStyle]="true" [accept]="accept(f)"
          [maxSizeMb]="f.validation?.maxFileSizeMb ?? 10" [uploading]="busyField() === f.fieldKey" [disabled]="busyField() !== null"
          [hint]="hint(f)" [error]="error(f) || undefined" (fileSelected)="upload.emit({ field: f.fieldKey, file: $event })" />
      } @else if (!disabled()) {
        <p class="text-[11px] text-slate-500">{{ hint(f) }}</p>
      }
    </ng-template>
  `
})
export class SdcAnswersFormComponent {
  readonly form = input.required<SdcForm>();
  /** The saved answers; the component keeps its own copy while the user types. */
  readonly initialValues = input<SdcValues>({});
  readonly files = input<SdcFiles>({});
  /** ctx.* values the conditions read (e.g. { hasResidential: true }). */
  readonly ctx = input<Record<string, unknown>>({});
  /** Field key -> message (the backend's blockers / save errors). */
  readonly errors = input<Record<string, string>>({});
  readonly disabled = input(false);
  /** The field whose file is being uploaded / removed, if any. */
  readonly busyField = input<string | null>(null);

  readonly valuesChange = output<SdcValues>();
  readonly upload = output<{ field: string; file: File }>();
  readonly removeFile = output<SdcFile>();
  readonly viewFile = output<SdcFile>();

  readonly values = signal<SdcValues>({});
  readonly locating = signal(false);
  readonly locateError = signal('');
  /** Fields edited since the errors came: their old message is hidden. */
  private readonly edited = signal<ReadonlySet<string>>(new Set());

  readonly sections = computed(() => sectionsOf(this.form().fields));

  constructor() {
    effect(() => {
      const initial = this.initialValues();
      untracked(() => this.values.set({ ...(initial ?? {}) }));
    });
    effect(() => {
      this.errors();
      untracked(() => this.edited.set(new Set()));
    });
  }

  shown(f: SdcField): boolean {
    return isVisible(f.visibilityCondition, this.values(), this.ctx());
  }

  span(f: SdcField): string {
    return spanClass(f);
  }

  locked(f: SdcField): boolean {
    return this.disabled() || !!f.readOnly;
  }

  error(f: SdcField): string {
    return this.edited().has(f.fieldKey) ? '' : (this.errors()[f.fieldKey] ?? '');
  }

  options(f: SdcField): DropdownItem[] {
    return (f.options ?? []).map(o => ({ value: String(o.value), label: o.label }));
  }

  text(f: SdcField): string {
    const v = this.values()[f.fieldKey];
    return v === null || v === undefined ? '' : String(v);
  }

  list(f: SdcField): string[] {
    const v = this.values()[f.fieldKey];
    return Array.isArray(v) ? v.map(String) : [];
  }

  gps(f: SdcField) {
    return gpsOf(this.values()[f.fieldKey]);
  }

  inputType(f: SdcField): string {
    switch (f.fieldType) {
      case 'number':
        return 'number';
      case 'date':
        return 'date';
      case 'email':
        return 'email';
      case 'phone':
        return 'tel';
      default:
        return 'text';
    }
  }

  maxLength(f: SdcField): number | null {
    if (f.fieldType === 'phone') return 10;
    if (f.fieldType === 'number' || f.fieldType === 'date') return null;
    return f.validation?.maxLength ?? 1000;
  }

  /** "today" -> today's date; a yyyy-mm-dd date as it is; anything else (a value the backend supplies) is not enforced here. */
  dateLimit(limit: string | null | undefined): string | null {
    if (!limit) return null;
    if (limit.toLowerCase() === 'today') {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return /^\d{4}-\d{2}-\d{2}$/.test(limit) ? limit : null;
  }

  isFile(f: SdcField): boolean {
    return isFileField(f);
  }

  accept(f: SdcField): string {
    return acceptOf(f);
  }

  hint(f: SdcField): string {
    return fileHint(f);
  }

  canAdd(f: SdcField): boolean {
    return canAddFile(f, this.files()[f.fieldKey]);
  }

  size(bytes: number): string {
    return sizeLabel(bytes);
  }

  set(f: SdcField, value: unknown): void {
    this.values.update(v => ({ ...v, [f.fieldKey]: value }));
    this.edited.update(s => new Set(s).add(f.fieldKey));
    this.valuesChange.emit(this.values());
  }

  setGps(f: SdcField, part: 'latitude' | 'longitude', value: unknown): void {
    const current = (this.values()[f.fieldKey] as Record<string, unknown> | null) ?? {};
    this.set(f, { ...current, [part]: value === '' || value === null ? null : Number(value) });
  }

  locate(f: SdcField): void {
    this.locateError.set('');
    if (!navigator.geolocation) {
      this.locateError.set('This browser cannot read the location. Enter it by hand.');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        this.locating.set(false);
        this.set(f, { latitude: Number(pos.coords.latitude.toFixed(6)), longitude: Number(pos.coords.longitude.toFixed(6)) });
      },
      () => {
        this.locating.set(false);
        this.locateError.set('The location could not be read. Allow location access or enter it by hand.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }
}
