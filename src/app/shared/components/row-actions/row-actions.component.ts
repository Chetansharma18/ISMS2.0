import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import type { IconName } from '../icon/icons';

/** One button of a table row's Action cell. */
export interface RowAction {
  /** Emitted on click (`(action)`), e.g. 'view'. */
  key: string;
  /** Icon name (Lucide, see AGENTS.md). The table's "Actions:" legend names it by `label`. */
  icon: IconName;
  /** Tooltip, screen-reader name and legend entry, e.g. "View". */
  label: string;
  /** Shown but not clickable; `disabledReason` becomes the tooltip. */
  disabled?: boolean;
  disabledReason?: string;
  /** A destructive action (Delete, Revoke): red icon. */
  danger?: boolean;
  /** A small count on the icon (e.g. committee members). */
  badge?: number | null;
}

/**
 * The Action cell of a table row: icon-only buttons with tooltips, one look for every list screen. The table under it
 * lists what each icon means ("Actions:" legend), so no words are needed on the buttons. Leave out the actions the
 * user may not take (the backend's row actions decide); disable, with a reason, the ones that are not possible now.
 *
 *   <app-row-actions [actions]="[{ key: 'view', icon: 'eye', label: 'View' }, { key: 'addRole', icon: 'plus', label: 'Add Role' }]"
 *                    (action)="onRowAction(row, $event)" />
 */
@Component({
  selector: 'app-row-actions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent],
  host: { class: 'block' },
  template: `
    <div class="flex items-center justify-center gap-1 whitespace-nowrap" (click)="$event.stopPropagation()">
      @for (a of actions(); track a.key; let last = $last) {
        <button
          appButton
          variant="ghost"
          size="sm"
          iconOnly
          type="button"
          class="relative"
          [disabled]="a.disabled"
          [attr.title]="a.disabled && a.disabledReason ? a.disabledReason : a.label"
          [attr.aria-label]="a.label"
          (click)="action.emit(a.key)"
        >
          <app-icon [name]="a.icon" size="sm" [class.text-rose-600]="a.danger" />
          @if (a.badge) {
            <span class="absolute -top-1 -right-1 px-1 min-w-[14px] h-[14px] leading-[14px] text-center rounded-full text-[9px] font-bold bg-brand text-white">
              {{ a.badge }}
            </span>
          }
        </button>
        @if (!last) {
          <span class="h-3.5 w-px bg-slate-200 shrink-0" aria-hidden="true"></span>
        }
      }
    </div>
  `
})
export class RowActionsComponent {
  readonly actions = input<readonly RowAction[]>([]);
  readonly action = output<string>();
}
