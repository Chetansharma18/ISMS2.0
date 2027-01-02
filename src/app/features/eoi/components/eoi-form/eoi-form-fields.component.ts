import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ButtonComponent,
  DateInputComponent,
  DropdownComponent,
  DropdownItem,
  FormFileUploadComponent,
  IconComponent,
  InputDirective,
  SectionCardComponent,
  SectionCardStatus,
  SwitchComponent
} from '../../../../shared';
import { acceptOf, fileHint, sizeLabel, spanClass } from '../../../sdc/api/sdc-form.util';
import type { EoiApplicationForm, EoiFormField, EoiFormFile } from '../scheme-form/eoi-apply.model';
import {
  EoiFormErrors,
  EoiFormRow,
  EoiFormValues,
  FORM_ERROR,
  canAddRow,
  canRemoveRow,
  cellFileField,
  cellPath,
  eoiFormSections,
  fieldShown,
  fileById,
  filesOf,
  isHeading,
  isTable,
  maxRows,
  tableRows,
  withCell,
  withRowAdded,
  withRowRemoved,
  withoutTableErrors
} from './eoi-form.util';

/** An upload the parent sends to the backend: `field` is "key" or "table.column"; `row` for a table cell. */
export interface EoiFormUpload {
  field: string;
  path: string;
  table: EoiFormField | null;
  row: number | null;
  column: string | null;
  file: File;
}

/**
 * The EOI Form to fill in (the shared Form Manager form "eoi-application"). Sections, fields, tables, options, limits
 * and visibility all come from the backend; the backend checks the answers again on save. The values are owned by
 * the parent ([values] / (valuesChange)); files are uploaded by the parent, which owns the API calls.
 */
@Component({
  selector: 'app-eoi-form-fields',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    ButtonComponent,
    DateInputComponent,
    DropdownComponent,
    FormFileUploadComponent,
    IconComponent,
    InputDirective,
    SectionCardComponent,
    SwitchComponent
  ],
  host: { class: 'block space-y-4' },
  template: `
    @for (section of sections(); track section.title; let s = $index) {
      <app-section-card collapsible [open]="isOpen(section.title, s)" (openChange)="setOpen(section.title, $event)"
        [status]="statusOf(section.fields)" [title]="section.title">
        <div class="grid grid-cols-12 gap-x-5 gap-y-4 items-start">
          @for (f of section.fields; track f.fieldKey) {
            @if (shown(f, values())) {
              @if (isHeading(f)) {
                <p class="col-span-12 text-xs font-semibold text-slate-600">{{ f.label }}</p>
              } @else if (isTable(f)) {
                <div class="col-span-12 space-y-3">
                  @let rows = rowsOf(f);
                  <div class="flex items-center justify-between gap-3">
                    <p class="text-xs font-semibold text-slate-700">
                      {{ f.label }}@if (f.isRequired || (f.minRows ?? 0) > 0) {<span class="text-rose-600">*</span>}
                    </p>
                    @if (!disabled() && !f.fixedRows) {
                      <button appButton variant="outline" size="sm" type="button" [disabled]="!canAdd(f, rows)" (click)="addRow(f)">
                        <app-icon name="plus" size="sm" /><span>Add row</span>
                      </button>
                    }
                  </div>
                  @if (f.tooltip) { <p class="text-[11px] text-slate-500">{{ f.tooltip }}</p> }
                  @if (error(f.fieldKey); as e) {
                    <p class="text-[11px] font-medium text-rose-700" role="alert">{{ e }}</p>
                  }
                  @for (row of rows; track $index; let i = $index) {
                    <div class="rounded-lg border border-slate-200 p-3 sm:p-4">
                      <div class="flex items-center justify-between gap-3 mb-2">
                        <h4 class="text-xs font-semibold text-slate-700">Row {{ i + 1 }}</h4>
                        @if (!disabled() && canRemove(f, rows)) {
                          <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove row" aria-label="Remove row" (click)="removeRow(f, i)">
                            <app-icon name="trash" size="sm" />
                          </button>
                        }
                      </div>
                      <div class="grid grid-cols-12 gap-x-4 gap-y-3 items-start">
                        @for (c of f.columns ?? []; track c.fieldKey) {
                          @if (shown(c, row)) {
                            @if (isHeading(c)) {
                              <p class="col-span-12 text-[11.5px] font-semibold text-slate-600">{{ c.label }}</p>
                            } @else {
                              <div [class]="span(c)">
                                <ng-container [ngTemplateOutlet]="control" [ngTemplateOutletContext]="{ $implicit: c, table: f, row: i }" />
                              </div>
                            }
                          }
                        }
                      </div>
                    </div>
                  }
                  @if (!disabled() && !f.fixedRows && rows.length >= maxRowsOf(f)) {
                    <p class="text-[11px] text-slate-500">At most {{ maxRowsOf(f) }} rows.</p>
                  }
                </div>
              } @else {
                <div [class]="span(f)">
                  <ng-container [ngTemplateOutlet]="control" [ngTemplateOutletContext]="{ $implicit: f, table: null, row: null }" />
                </div>
              }
            }
          }
        </div>
      </app-section-card>
    }

    <!-- One field: a top-level field (table = null) or a cell of a table row -->
    <ng-template #control let-f let-table="table" let-row="row">
      @let id = idOf(f, table, row);
      @let err = errorAt(f, table, row);
      @if (f.fieldType !== 'checkbox') {
        <label class="block mb-1 text-xs font-semibold text-slate-700" [attr.for]="id">
          {{ f.label }}@if (f.isRequired && !f.readOnly) {<span class="text-rose-600">*</span>}
        </label>
      }
      @switch (f.fieldType) {
        @case ('textarea') {
          <textarea appInput [id]="id" rows="3" class="w-full" [invalid]="!!err" [disabled]="locked(f)"
            [placeholder]="f.placeholder || ''" [maxlength]="f.validation?.maxLength ?? 4000"
            [ngModel]="text(f, table, row)" (ngModelChange)="set(f, table, row, $event)"></textarea>
        }
        @case ('select') {
          <app-dropdown size="sm" [inputId]="id" [options]="options(f)" [value]="text(f, table, row)" [invalid]="!!err"
            [disabled]="locked(f)" [searchable]="options(f).length > 8" [clearable]="!f.isRequired" (valueChange)="set(f, table, row, $event)" />
        }
        @case ('master-select') {
          <app-dropdown size="sm" [inputId]="id" [options]="options(f)" [value]="text(f, table, row)" [invalid]="!!err"
            [disabled]="locked(f)" [searchable]="true" [clearable]="!f.isRequired" (valueChange)="set(f, table, row, $event)" />
        }
        @case ('radio') {
          <app-dropdown size="sm" [inputId]="id" [options]="options(f)" [value]="text(f, table, row)" [invalid]="!!err"
            [disabled]="locked(f)" (valueChange)="set(f, table, row, $event)" />
        }
        @case ('multiselect') {
          <app-dropdown multiple size="sm" [inputId]="id" [options]="options(f)" [values]="list(f, table, row)" [invalid]="!!err"
            [disabled]="locked(f)" [searchable]="true" (valuesChange)="set(f, table, row, $event)" />
        }
        @case ('checkbox') {
          <div class="flex items-start gap-3 pt-1">
            <app-switch color="navy" [checked]="raw(f, table, row) === true" [disabled]="locked(f)" [label]="f.label"
              (toggled)="set(f, table, row, $event)" />
            <span class="text-[13px] text-slate-700">{{ f.label }}@if (f.isRequired) {<span class="text-rose-600">*</span>}</span>
          </div>
        }
        @case ('file') {
          <ng-container [ngTemplateOutlet]="table ? cellFile : fieldFiles" [ngTemplateOutletContext]="{ $implicit: f, table: table, row: row, err: err }" />
        }
        @case ('photo') {
          <ng-container [ngTemplateOutlet]="table ? cellFile : fieldFiles" [ngTemplateOutletContext]="{ $implicit: f, table: table, row: row, err: err }" />
        }
        @case ('date') {
          <app-date-input size="sm" [inputId]="id" [ariaLabel]="f.label" [invalid]="!!err" [disabled]="locked(f)"
            [min]="dateLimit(f.minDate)" [max]="dateLimit(f.maxDate)" [ngModel]="text(f, table, row)" (ngModelChange)="set(f, table, row, $event)" />
        }
        @default {
          <input appInput size="sm" class="w-full" [id]="id" [type]="inputType(f)" [invalid]="!!err"
            [class.tabular-nums]="f.fieldType === 'number' || f.fieldType === 'phone'" [disabled]="locked(f)"
            [placeholder]="f.placeholder || ''" [maxlength]="maxLength(f)"
            [min]="f.validation?.minValue ?? null" [max]="f.validation?.maxValue ?? null"
            [ngModel]="text(f, table, row)" (ngModelChange)="set(f, table, row, $event)" />
        }
      }
      @if (err) {
        <p class="mt-1 text-[11px] font-medium text-rose-700">{{ err }}</p>
      } @else if (f.tooltip) {
        <p class="mt-1 text-[11px] text-slate-500">{{ f.tooltip }}</p>
      }
    </ng-template>

    <!-- A file cell of a table row: holds one file id -->
    <ng-template #cellFile let-f let-table="table" let-row="row" let-err="err">
      @let file = cellFileOf(f, table, row);
      @if (file) {
        <div class="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[13px]">
          <app-icon name="document" size="sm" />
          <span class="flex-1 truncate">{{ file.fileName }}</span>
          <span class="text-[11px] text-slate-400">{{ size(file.sizeBytes) }}</span>
          <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View file" (click)="viewFile.emit(file.id)">
            <app-icon name="eye" size="sm" />
          </button>
          @if (!disabled()) {
            <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove file" [disabled]="busyField() !== null"
              (click)="set(f, table, row, null)">
              <app-icon name="trash" size="sm" />
            </button>
          }
        </div>
      } @else if (!disabled()) {
        <app-form-file-upload [serverUpload]="true" [accept]="accept(f)" [maxSizeMb]="f.validation?.maxFileSizeMb ?? 25"
          [uploading]="busyField() === pathOf(f, table, row)" [disabled]="busyField() !== null" [hint]="hint(f)" [error]="err || undefined"
          (fileSelected)="emitUpload(f, table, row, $event)" />
      } @else {
        <p class="text-[13px] text-slate-400">-</p>
      }
    </ng-template>

    <!-- A top-level file field: its uploaded files -->
    <ng-template #fieldFiles let-f let-err="err">
      @let list = filesOfField(f);
      @if (list.length) {
        <ul class="mb-2 space-y-1">
          @for (file of list; track file.id) {
            <li class="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[13px]">
              <app-icon [name]="f.fieldType === 'photo' ? 'camera' : 'document'" size="sm" />
              <span class="flex-1 truncate">{{ file.fileName }}</span>
              <span class="text-[11px] text-slate-400">{{ size(file.sizeBytes) }}</span>
              <button appButton variant="ghost" size="sm" iconOnly type="button" title="View" aria-label="View file" (click)="viewFile.emit(file.id)">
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
      @if (!disabled() && canAddFileTo(f, list)) {
        <app-form-file-upload [serverUpload]="true" [dropzoneStyle]="true" [accept]="accept(f)" [maxSizeMb]="f.validation?.maxFileSizeMb ?? 25"
          [uploading]="busyField() === f.fieldKey" [disabled]="busyField() !== null" [hint]="hint(f)" [error]="err || undefined"
          (fileSelected)="emitUpload(f, null, null, $event)" />
      }
    </ng-template>
  `
})
export class EoiFormFieldsComponent {
  readonly form = input.required<EoiApplicationForm>();
  readonly values = input<EoiFormValues>({});
  /** ctx.* values the conditions read. */
  readonly ctx = input<Record<string, unknown>>({});
  /** By the backend's field path ("trainingCentres[0].district"). */
  readonly errors = input<EoiFormErrors>({});
  readonly disabled = input(false);
  /** The path whose file is being uploaded ("key" or "table[0].column"), if any. */
  readonly busyField = input<string | null>(null);

  readonly valuesChange = output<EoiFormValues>();
  /** The errors after a change (the edited path's message is dropped; a table's when its rows move). */
  readonly errorsChange = output<EoiFormErrors>();
  readonly upload = output<EoiFormUpload>();
  readonly removeFile = output<EoiFormFile>();
  readonly viewFile = output<number>();

  protected readonly sections = computed(() => eoiFormSections(this.form().fields));
  protected readonly isHeading = isHeading;
  protected readonly isTable = isTable;

  /** Sections opened / closed by the user; the others: the first one and those with errors are open. */
  private readonly opened = signal<ReadonlyMap<string, boolean>>(new Map());

  constructor() {
    // New errors (a save) open their sections again.
    effect(() => {
      this.errors();
      untracked(() => this.opened.set(new Map()));
    });
  }

  protected isOpen(title: string, index: number): boolean {
    const chosen = this.opened().get(title);
    if (chosen !== undefined) return chosen;
    const section = this.sections()[index];
    return index === 0 || (!!section && this.errorCount(section.fields) > 0);
  }

  protected setOpen(title: string, open: boolean): void {
    this.opened.update(m => new Map(m).set(title, open));
  }

  private errorCount(fields: readonly EoiFormField[]): number {
    const keys = new Set(fields.map(f => f.fieldKey.toLowerCase()));
    return Object.keys(this.errors()).filter(p => p !== FORM_ERROR && keys.has(p.replace(/[[.].*$/, '').toLowerCase())).length;
  }

  protected statusOf(fields: readonly EoiFormField[]): SectionCardStatus | null {
    const n = this.errorCount(fields);
    return n ? { tone: 'danger', label: n === 1 ? '1 to fix' : `${n} to fix` } : null;
  }

  protected shown(f: EoiFormField, values: EoiFormValues | EoiFormRow): boolean {
    return fieldShown(f, values, this.ctx());
  }

  protected span(f: EoiFormField): string {
    return spanClass(f);
  }

  protected rowsOf(f: EoiFormField): EoiFormRow[] {
    return tableRows(f, this.values()[f.fieldKey]);
  }

  protected canAdd(f: EoiFormField, rows: readonly EoiFormRow[]): boolean {
    return canAddRow(f, rows);
  }

  protected canRemove(f: EoiFormField, rows: readonly EoiFormRow[]): boolean {
    return canRemoveRow(f, rows);
  }

  protected maxRowsOf(f: EoiFormField): number {
    return maxRows(f);
  }

  protected addRow(f: EoiFormField): void {
    this.valuesChange.emit(withRowAdded(this.values(), f));
    this.errorsChange.emit(withoutTableErrors(this.errors(), f.fieldKey));
  }

  protected removeRow(f: EoiFormField, index: number): void {
    this.valuesChange.emit(withRowRemoved(this.values(), f, index));
    this.errorsChange.emit(withoutTableErrors(this.errors(), f.fieldKey));
  }

  protected locked(f: EoiFormField): boolean {
    return this.disabled() || !!f.readOnly;
  }

  protected pathOf(f: EoiFormField, table: EoiFormField | null, row: number | null): string {
    return table && row !== null ? cellPath(table, row, f) : f.fieldKey;
  }

  protected idOf(f: EoiFormField, table: EoiFormField | null, row: number | null): string {
    return 'eoi-' + this.pathOf(f, table, row).replace(/[^A-Za-z0-9_-]/g, '-');
  }

  protected error(path: string): string {
    return this.errors()[path] ?? '';
  }

  protected errorAt(f: EoiFormField, table: EoiFormField | null, row: number | null): string {
    return this.error(this.pathOf(f, table, row));
  }

  protected raw(f: EoiFormField, table: EoiFormField | null, row: number | null): unknown {
    if (table && row !== null) return this.rowsOf(table)[row]?.[f.fieldKey];
    return this.values()[f.fieldKey];
  }

  protected text(f: EoiFormField, table: EoiFormField | null, row: number | null): string {
    const v = this.raw(f, table, row);
    return v === null || v === undefined ? '' : String(v);
  }

  protected list(f: EoiFormField, table: EoiFormField | null, row: number | null): string[] {
    const v = this.raw(f, table, row);
    return Array.isArray(v) ? v.map(String) : [];
  }

  protected options(f: EoiFormField): DropdownItem[] {
    return (f.options ?? []).map(o => ({ value: String(o.value), label: o.label }));
  }

  protected set(f: EoiFormField, table: EoiFormField | null, row: number | null, value: unknown): void {
    const next = table && row !== null ? withCell(this.values(), table, row, f.fieldKey, value) : { ...this.values(), [f.fieldKey]: value };
    this.valuesChange.emit(next);
    const path = this.pathOf(f, table, row);
    const errors = this.errors();
    if (errors[path] || errors[FORM_ERROR]) {
      const rest = { ...errors };
      delete rest[path];
      delete rest[FORM_ERROR];
      this.errorsChange.emit(rest);
    }
  }

  protected inputType(f: EoiFormField): string {
    switch (f.fieldType) {
      case 'number':
        return 'number';
      case 'email':
        return 'email';
      case 'phone':
        return 'tel';
      default:
        return 'text';
    }
  }

  protected maxLength(f: EoiFormField): number | null {
    if (f.fieldType === 'phone') return 10;
    if (f.fieldType === 'number') return null;
    return f.validation?.maxLength ?? 1000;
  }

  /** "today" -> today's date; a yyyy-mm-dd date as it is; anything else is checked by the backend only. */
  protected dateLimit(limit: string | null | undefined): string | null {
    if (!limit) return null;
    if (limit.toLowerCase() === 'today') {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return /^\d{4}-\d{2}-\d{2}$/.test(limit) ? limit : null;
  }

  protected accept(f: EoiFormField): string {
    return acceptOf(f) || '.pdf,.jpg,.jpeg,.png';
  }

  protected hint(f: EoiFormField): string {
    return fileHint(f);
  }

  protected size(bytes: number): string {
    return sizeLabel(bytes);
  }

  protected filesOfField(f: EoiFormField): EoiFormFile[] {
    return filesOf(this.form().files, f.fieldKey);
  }

  protected canAddFileTo(f: EoiFormField, list: readonly EoiFormFile[]): boolean {
    return f.maxFiles === null || f.maxFiles === undefined || list.length < f.maxFiles;
  }

  protected cellFileOf(f: EoiFormField, table: EoiFormField, row: number): EoiFormFile | null {
    return fileById(this.form().files, this.raw(f, table, row));
  }

  protected emitUpload(f: EoiFormField, table: EoiFormField | null, row: number | null, file: File): void {
    this.upload.emit({
      field: table ? cellFileField(table, f) : f.fieldKey,
      path: this.pathOf(f, table, row),
      table,
      row,
      column: table ? f.fieldKey : null,
      file
    });
  }
}
