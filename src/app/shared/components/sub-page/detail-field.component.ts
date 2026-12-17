import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Uniform read-only field item for detail sub-pages: bold uppercase heading,
 * regular-weight detail value, and a subtle bottom divider (no boxed card).
 */
@Component({
  selector: 'app-detail-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex flex-col gap-1 pb-3 border-b border-slate-100',
    '[class.sm:col-span-2]': 'span() === 2 || span() === 3',
    '[class.lg:col-span-3]': 'span() === 3'
  },
  template: `
    <span
      class="text-xs font-bold uppercase tracking-wider"
      [class.text-slate-700]="tone() === 'default'"
      [class.text-rose-700]="tone() === 'danger'"
    >
      {{ label() }}
    </span>
    @if (value() !== undefined) {
      <!-- whitespace-pre-line: line breaks in the value (numbered steps, addresses) are kept -->
      <span
        class="text-sm font-normal break-words leading-relaxed whitespace-pre-line"
        [class.text-slate-800]="tone() === 'default'"
        [class.text-rose-900]="tone() === 'danger'"
        [class.tabular-nums]="tabular()"
        [class.select-all]="selectAll()"
      >
        {{ value() || '-' }}
      </span>
    } @else {
      <ng-content />
    }
  `
})
export class DetailFieldComponent {
  readonly label = input.required<string>();
  /** Plain text value; omit to project custom content (badges, links, tags). */
  readonly value = input<string | number | null | undefined>(undefined);
  /** Column span in a 3-column detail grid (1, 2, or 3). */
  readonly span = input<1 | 2 | 3>(1);
  readonly tabular = input<boolean>(false);
  readonly selectAll = input<boolean>(false);
  readonly tone = input<'default' | 'danger'>('default');
}
