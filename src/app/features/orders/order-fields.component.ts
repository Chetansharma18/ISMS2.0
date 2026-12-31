import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, DropdownComponent, IconComponent, InputDirective, SwitchComponent } from '../../shared';
import type { FormField } from './order-api';

/**
 * Draws the fields of a backend form schema (`{ fields }` of /sanction-order-templates/form, /mou/template/form,
 * /ipa/form ...) and edits one values object. Types: text, textarea, number, select, multiselect, boolean, info,
 * list (texts, one per line) and group (a list of objects with `items` as their fields).
 *
 *   <app-order-fields [fields]="schema.fields" [values]="content" (valuesChange)="content = $event" />
 */
@Component({
  selector: 'app-order-fields',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent, DropdownComponent, IconComponent, InputDirective, SwitchComponent],
  template: `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4 text-[13px]">
      @for (field of fields(); track field.key) {
        <div [class.sm:col-span-2]="wide(field)">
          @if (field.type !== 'boolean') {
            <label class="block mb-1 font-semibold text-slate-700" [attr.for]="idOf(field)">
              {{ field.label }}@if (field.required) {<span class="text-rose-600 font-bold ml-0.5">*</span>}
            </label>
          }
          @switch (field.type) {
            @case ('textarea') {
              <textarea appInput [id]="idOf(field)" rows="4" class="w-full" [disabled]="disabled() || !!field.readOnly"
                [attr.maxlength]="field.maxLength ?? null" [ngModel]="text(field)" (ngModelChange)="set(field, $event)"></textarea>
            }
            @case ('number') {
              <input appInput [id]="idOf(field)" type="number" class="w-full tabular-nums" [disabled]="disabled() || !!field.readOnly"
                [attr.min]="field.min ?? null" [attr.max]="field.max ?? null" [ngModel]="values()[field.key]" (ngModelChange)="set(field, $event === '' ? null : +$event)" />
            }
            @case ('select') {
              <app-dropdown [inputId]="idOf(field)" [options]="optionsOf(field)" [disabled]="disabled() || !!field.readOnly"
                [value]="text(field)" (valueChange)="set(field, $event)" [placeholder]="field.placeholder || 'Select'" />
            }
            @case ('multiselect') {
              <app-dropdown multiple [options]="optionsOf(field)" [disabled]="disabled() || !!field.readOnly"
                [values]="listOf(field)" (valuesChange)="set(field, $event)" [placeholder]="field.placeholder || 'Select'" />
            }
            @case ('boolean') {
              <app-switch [checked]="!!values()[field.key]" [label]="field.label" [disabled]="disabled() || !!field.readOnly"
                (toggled)="set(field, $event)" />
            }
            @case ('info') {
              <p class="text-xs text-slate-500">{{ field.hint || text(field) }}</p>
            }
            @case ('list') {
              <textarea appInput [id]="idOf(field)" rows="4" class="w-full" [disabled]="disabled() || !!field.readOnly"
                placeholder="One per line" [ngModel]="listOf(field).join('\n')" (ngModelChange)="setList(field, $event)"></textarea>
            }
            @case ('group') {
              <div class="space-y-3">
                @for (item of groupOf(field); track $index; let i = $index) {
                  <div class="rounded-lg border border-slate-200 p-3 space-y-3">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-semibold text-slate-600">{{ field.label }} {{ i + 1 }}</span>
                      @if (!disabled() && !field.readOnly) {
                        <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove" (click)="removeItem(field, i)">
                          <app-icon name="trash" size="sm" />
                        </button>
                      }
                    </div>
                    <app-order-fields [fields]="field.items ?? []" [values]="item" [disabled]="disabled() || !!field.readOnly"
                      (valuesChange)="setItem(field, i, $event)" />
                  </div>
                }
                @if (!disabled() && !field.readOnly && (!field.maxItems || groupOf(field).length < field.maxItems)) {
                  <button appButton variant="outline" size="sm" type="button" (click)="addItem(field)">
                    <app-icon name="plus" size="sm" />
                    <span>Add {{ field.label }}</span>
                  </button>
                }
              </div>
            }
            @default {
              <input appInput [id]="idOf(field)" class="w-full" [disabled]="disabled() || !!field.readOnly"
                [attr.maxlength]="field.maxLength ?? null" [placeholder]="field.placeholder || ''" [ngModel]="text(field)" (ngModelChange)="set(field, $event)" />
            }
          }
          @if (field.hint && field.type !== 'info') {
            <p class="mt-1 text-[11px] text-slate-500">{{ field.hint }}</p>
          }
        </div>
      }
    </div>
  `
})
export class OrderFieldsComponent {
  readonly fields = input<FormField[]>([]);
  readonly values = input<Record<string, unknown>>({});
  readonly disabled = input(false);
  readonly valuesChange = output<Record<string, unknown>>();

  private static seq = 0;
  private readonly prefix = `of-${++OrderFieldsComponent.seq}`;

  idOf(field: FormField): string {
    return `${this.prefix}-${field.key}`;
  }

  wide(field: FormField): boolean {
    return field.type === 'textarea' || field.type === 'list' || field.type === 'group' || field.type === 'info';
  }

  text(field: FormField): string {
    const v = this.values()[field.key];
    return v === null || v === undefined ? '' : String(v);
  }

  listOf(field: FormField): string[] {
    const v = this.values()[field.key];
    return Array.isArray(v) ? v.map(String) : [];
  }

  groupOf(field: FormField): Record<string, unknown>[] {
    const v = this.values()[field.key];
    return Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  }

  optionsOf(field: FormField): { value: string; label: string }[] {
    return (field.options ?? []).map(o => ({ value: String(o.value), label: o.label }));
  }

  set(field: FormField, value: unknown): void {
    this.valuesChange.emit({ ...this.values(), [field.key]: value });
  }

  setList(field: FormField, text: string): void {
    this.set(field, String(text ?? '').split('\n').map(s => s.trimEnd()).filter(s => s.trim().length > 0));
  }

  setItem(field: FormField, index: number, item: Record<string, unknown>): void {
    const list = [...this.groupOf(field)];
    list[index] = item;
    this.set(field, list);
  }

  addItem(field: FormField): void {
    this.set(field, [...this.groupOf(field), {}]);
  }

  removeItem(field: FormField, index: number): void {
    this.set(field, this.groupOf(field).filter((_, i) => i !== index));
  }
}
