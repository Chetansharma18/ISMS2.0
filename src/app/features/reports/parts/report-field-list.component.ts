import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, DropdownComponent, DropdownItem, IconComponent } from '../../../shared';

/**
 * An ordered list of fields (columns, group-by fields): add from a dropdown, move up / down, remove. The order is the
 * order of the report's columns or groups.
 */
@Component({
  selector: 'app-report-field-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, DropdownComponent, IconComponent],
  template: `
    @if (values().length) {
      <ol class="mb-2 space-y-1">
        @for (key of values(); track key; let i = $index; let first = $first; let last = $last) {
          <li class="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[13px]">
            <span class="w-5 text-[11px] text-slate-400 tabular-nums">{{ i + 1 }}</span>
            <span class="flex-1 truncate">{{ labelOf(key) }}</span>
            <button appButton variant="ghost" size="sm" iconOnly type="button" title="Move up" aria-label="Move up" [disabled]="first" (click)="move(i, -1)">
              <app-icon name="chevron-up" size="sm" />
            </button>
            <button appButton variant="ghost" size="sm" iconOnly type="button" title="Move down" aria-label="Move down" [disabled]="last" (click)="move(i, 1)">
              <app-icon name="chevron-down" size="sm" />
            </button>
            <button appButton variant="ghost" size="sm" iconOnly type="button" title="Remove" aria-label="Remove" (click)="remove(i)">
              <app-icon name="close" size="sm" />
            </button>
          </li>
        }
      </ol>
    }
    @if (!max() || values().length < max()!) {
      <app-dropdown size="sm" [inputId]="inputId()" [options]="remaining()" value="" [searchable]="true" [placeholder]="placeholder()"
        (valueChange)="add($event)" />
    } @else {
      <p class="text-[11px] text-slate-500">At most {{ max() }}.</p>
    }
  `
})
export class ReportFieldListComponent {
  readonly options = input<DropdownItem[]>([]);
  readonly values = input<string[]>([]);
  readonly max = input<number | null>(null);
  readonly placeholder = input('Add a field');
  readonly inputId = input('');
  readonly valuesChange = output<string[]>();

  readonly remaining = computed(() => this.options().filter(o => !this.values().includes(o.value)));

  labelOf(key: string): string {
    return this.options().find(o => o.value === key)?.label ?? `${key} (not available)`;
  }

  add(key: string): void {
    if (key && !this.values().includes(key)) this.valuesChange.emit([...this.values(), key]);
  }

  remove(i: number): void {
    this.valuesChange.emit(this.values().filter((_, n) => n !== i));
  }

  move(i: number, by: number): void {
    const list = [...this.values()];
    const j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.valuesChange.emit(list);
  }
}
