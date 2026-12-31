import { ChangeDetectionStrategy, Component, booleanAttribute, input, model } from '@angular/core';
import { IconComponent } from '../../components/icon/icon.component';
import { StatusBadgeComponent } from '../../components/status-badge/status-badge.component';

/** A tag on the header of a section card ("Complete", "Incomplete", "2 to fix"). */
export interface SectionCardStatus {
  tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  label: string;
}

/**
 * A white bordered card with an optional title row. Use it for every grouped block of a page
 * (details, summaries, form sections) instead of writing the border and padding by hand.
 *
 *   <app-section-card title="Organisation" subtitle="As registered">
 *     <button actions appButton size="sm" variant="outline">Edit</button>
 *     ...content...
 *   </app-section-card>
 *
 * Collapsible (long forms split into sections): the header opens and closes the body, and `status` shows a tag.
 *   <app-section-card collapsible [(open)]="orgOpen" [status]="{ tone: 'warning', label: 'Incomplete' }" title="1. Organisation">
 * A closed body stays in the page (hidden), so its fields keep their values and can still be focused on an error.
 */
@Component({
  selector: 'app-section-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, StatusBadgeComponent],
  host: {
    class: 'block bg-white border border-[#EADCE2] rounded-[10px] shadow-2xs overflow-hidden',
    '[attr.title]': 'null'
  },
  template: `
    @if (title()) {
      <div
        class="px-4 sm:px-5 py-3 bg-[#F8E9EE] flex items-center justify-between gap-3"
        [class.border-b]="!collapsible() || open()"
        [class.border-[#EADCE2]]="!collapsible() || open()"
        [class.cursor-pointer]="collapsible()"
        [class.select-none]="collapsible()"
        [attr.role]="collapsible() ? 'button' : null"
        [attr.tabindex]="collapsible() ? 0 : null"
        [attr.aria-expanded]="collapsible() ? open() : null"
        (click)="toggle()"
        (keydown.enter)="toggle(); $event.preventDefault()"
        (keydown.space)="toggle(); $event.preventDefault()"
      >
        <div class="min-w-0 flex items-start gap-2">
          @if (collapsible()) {
            <app-icon [name]="open() ? 'chevron-down' : 'chevron-right'" size="sm" class="mt-0.5 text-[#7C0E44] shrink-0" />
          }
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-sm font-semibold text-[#7C0E44]">{{ title() }}</h3>
              @if (status(); as s) {
                <app-status-badge [variant]="s.tone">{{ s.label }}</app-status-badge>
              }
            </div>
            @if (subtitle()) {
              <p class="text-xs text-[#625663] mt-0.5">{{ subtitle() }}</p>
            }
          </div>
        </div>
        <!-- Buttons in the header do not open / close the card -->
        <div
          class="flex items-center gap-2 shrink-0 empty:hidden"
          [class.hidden]="collapsible() && !open()"
          (click)="$event.stopPropagation()"
          (keydown)="$event.stopPropagation()"
        >
          <ng-content select="[actions]" />
        </div>
      </div>
    }
    <div [class]="flush() ? '' : 'p-4 sm:p-5'" [class.hidden]="collapsible() && !open()">
      <ng-content />
    </div>
  `
})
export class SectionCardComponent {
  readonly title = input('');
  readonly subtitle = input('');
  /** Removes the body padding, for a table or list that should touch the card edges. */
  readonly flush = input(false);
  /** The header opens and closes the body. */
  readonly collapsible = input(false, { transform: booleanAttribute });
  /** Open (collapsible only); two-way: [(open)]. */
  readonly open = model(true);
  /** A tag beside the title. */
  readonly status = input<SectionCardStatus | null>(null);

  protected toggle(): void {
    if (this.collapsible()) this.open.update(v => !v);
  }
}
