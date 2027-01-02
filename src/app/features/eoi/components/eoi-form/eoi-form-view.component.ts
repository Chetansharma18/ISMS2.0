import { ChangeDetectionStrategy, Component, TemplateRef, computed, input, output, viewChild } from '@angular/core';
import { ButtonComponent, IconComponent, SectionCardComponent, TableColumn, TableComponent } from '../../../../shared';
import type { EoiApplicationForm, EoiFormField } from '../scheme-form/eoi-apply.model';
import { EoiFormRow, displayValue, eoiFormSections, fieldShown, fileById, filesOf, isFile, isHeading, isTable } from './eoi-form.util';

interface ViewItem {
  field: EoiFormField;
  wide: boolean;
}

interface ViewTable {
  field: EoiFormField;
  rows: EoiFormRow[];
  columns: TableColumn<EoiFormRow>[];
  templates: Record<string, TemplateRef<unknown>>;
}

interface ViewSection {
  title: string;
  items: ViewItem[];
  tables: ViewTable[];
}

/**
 * The EOI Form as submitted, read-only (wizard Preview, EOI Status, Scrutiny Desk). Sections, fields and tables come
 * from the form version the answers were saved on. Files are opened by the parent (`openFile`, the file id) with its
 * own endpoint.
 */
@Component({
  selector: 'app-eoi-form-view',
  standalone: true,
  imports: [ButtonComponent, IconComponent, SectionCardComponent, TableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-4' },
  template: `
    @if (!form() || !hasAnswers()) {
      <p class="text-xs text-slate-500 italic">{{ emptyText() }}</p>
    } @else {
      @for (section of sections(); track section.title) {
        <app-section-card [title]="section.title">
          @if (section.items.length) {
            <dl class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
              @for (item of section.items; track item.field.fieldKey) {
                <div class="min-w-0" [class.md:col-span-2]="item.wide">
                  <dt class="text-[11.5px] font-medium text-slate-500">{{ item.field.label }}</dt>
                  <dd class="mt-0.5 text-[13px] font-medium text-slate-900 whitespace-pre-line break-words"
                    [class.tabular-nums]="item.field.fieldType === 'number'">
                    @if (isFile(item.field)) {
                      @for (file of filesOfField(item.field); track file.id) {
                        <button appButton variant="ghost" size="sm" type="button" (click)="openFile.emit(file.id)">
                          <app-icon name="paperclip" size="sm" /><span class="truncate max-w-[220px]">{{ file.fileName }}</span>
                        </button>
                      } @empty { - }
                    } @else {
                      {{ text(item.field) }}
                    }
                  </dd>
                </div>
              }
            </dl>
          }
          @for (t of section.tables; track t.field.fieldKey) {
            <div [class.mt-4]="section.items.length || !$first">
              <p class="mb-2 text-xs font-semibold text-slate-700">{{ t.field.label }}</p>
              <app-table [columns]="t.columns" [data]="t.rows" [emptyMessage]="'No ' + t.field.label.toLowerCase() + ' entered.'"
                [customTemplates]="t.templates" />
            </div>
          }
        </app-section-card>
      }
    }

    <ng-template #fileTpl let-row let-col="column">
      @if (fileOf(row[col.key]); as file) {
        <button appButton variant="ghost" size="sm" type="button" (click)="openFile.emit(file.id)">
          <app-icon name="paperclip" size="sm" /><span class="truncate max-w-[200px]">{{ file.fileName }}</span>
        </button>
      } @else {
        <span class="text-slate-400">-</span>
      }
    </ng-template>
  `
})
export class EoiFormViewComponent {
  readonly form = input<EoiApplicationForm | null | undefined>(null);
  readonly emptyText = input('The EOI Form has not been filled in yet.');
  /** A file was clicked (its id); the parent opens it. */
  readonly openFile = output<number>();

  protected readonly isFile = isFile;
  private readonly fileTpl = viewChild<TemplateRef<unknown>>('fileTpl');

  private readonly answers = computed(() => this.form()?.answers ?? {});

  protected readonly hasAnswers = computed(() => Object.keys(this.answers()).length > 0 || (this.form()?.files.length ?? 0) > 0);

  protected readonly sections = computed<ViewSection[]>(() => {
    const form = this.form();
    if (!form) return [];
    const answers = this.answers();
    return eoiFormSections(form.fields)
      .map(s => {
        const shown = s.fields.filter(f => !isHeading(f) && fieldShown(f, answers));
        return {
          title: s.title,
          items: shown.filter(f => !isTable(f)).map(f => ({ field: f, wide: (f.colSpan ?? 12) >= 12 && (f.fieldType === 'textarea' || isFile(f)) })),
          tables: shown.filter(isTable).map(f => this.tableOf(f))
        };
      })
      .filter(s => s.items.length || s.tables.length);
  });

  private tableOf(f: EoiFormField): ViewTable {
    const raw = this.answers()[f.fieldKey];
    const rows = Array.isArray(raw) ? (raw.filter(r => r && typeof r === 'object') as EoiFormRow[]) : [];
    const files = this.form()?.files ?? [];
    const columns: TableColumn<EoiFormRow>[] = [
      { key: '$index', label: '#', align: 'center', width: 'w-10' },
      ...(f.columns ?? [])
        .filter(c => !isHeading(c) && !isTable(c))
        .map<TableColumn<EoiFormRow>>(c =>
          isFile(c)
            ? { key: c.fieldKey, label: c.label, type: 'custom' }
            : {
                key: c.fieldKey,
                label: c.label,
                align: c.fieldType === 'number' ? 'right' : undefined,
                cellClass: c.fieldType === 'number' ? 'whitespace-nowrap tabular-nums' : undefined,
                width: c.fieldType === 'textarea' ? 'min-w-[180px]' : undefined,
                format: (v, row) => (fieldShown(c, row) ? displayValue(c, v, files) : '-')
              }
        )
    ];
    const tpl = this.fileTpl();
    const templates: Record<string, TemplateRef<unknown>> = {};
    if (tpl) for (const c of f.columns ?? []) if (isFile(c)) templates[c.fieldKey] = tpl;
    return { field: f, rows, columns, templates };
  }

  protected text(f: EoiFormField): string {
    return displayValue(f, this.answers()[f.fieldKey], this.form()?.files ?? []);
  }

  protected filesOfField(f: EoiFormField) {
    return filesOf(this.form()?.files, f.fieldKey);
  }

  protected fileOf(id: unknown) {
    return fileById(this.form()?.files, id);
  }
}
