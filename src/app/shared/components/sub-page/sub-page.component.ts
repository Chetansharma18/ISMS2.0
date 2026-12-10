import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { PageShellComponent } from '../../templates/page-shell/page-shell.component';

/**
 * Single source of truth for when an Add, Edit, or View flow opens as a full
 * in-screen page instead of a modal dialog.
 */
export const FULL_PAGE_FIELD_THRESHOLD = 6;

/** Returns true when a form or detail view has more fields than fit cleanly in a modal. */
export function shouldOpenAsPage(fieldCount: number): boolean {
  return fieldCount > FULL_PAGE_FIELD_THRESHOLD;
}

/**
 * Shared full-page layout for Add / Edit / View sub-pages opened from a list screen
 * (used automatically whenever a flow has more than 6 fields).
 *
 * Slots:
 * - `[headerActions]`: optional top-right buttons (e.g. Edit, Verify, Download Receipt)
 * - default: main card body
 * - `[pageFooter]`: optional bottom action bar (Cancel / Save)
 */
@Component({
  selector: 'app-sub-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, ButtonComponent, IconComponent, PageShellComponent],
  styles: [
    `
      .sub-page-footer:empty {
        display: none;
      }
    `
  ],
  template: `
    @if (wrapped()) {
      <app-page-shell>
        <ng-container *ngTemplateOutlet="content" />
      </app-page-shell>
    } @else {
      <ng-container *ngTemplateOutlet="content" />
    }

    <ng-template #content>
      <div class="space-y-5 animate-in fade-in duration-150 font-sans">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <button
            appButton
            variant="outline"
            size="sm"
            type="button"
            [disabled]="backDisabled()"
            (click)="back.emit()"
            class="inline-flex items-center gap-2"
          >
            <app-icon name="back" size="sm" />
            <span>{{ backLabel() }}</span>
          </button>

          <div class="flex items-center gap-2 flex-wrap">
            <ng-content select="[headerActions]" />
          </div>
        </div>

        <div>
          <h1 class="text-2xl sm:text-[28px] font-bold text-[#7C0E44] tracking-tight m-0" [class.tabular-nums]="tabularTitle()">
            {{ title() }}
          </h1>
          @if (subtitle()) {
            <p class="mt-1 mb-0 text-sm text-slate-500" [class.tabular-nums]="tabularSubtitle()">{{ subtitle() }}</p>
          }
        </div>

        <div class="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 sm:p-7 space-y-6 text-[13px]">
          <ng-content />

          <div class="sub-page-footer flex items-center justify-end gap-3 pt-5 border-t border-slate-200"><ng-content select="[pageFooter]" /></div>
        </div>
      </div>
    </ng-template>
  `
})
export class SubPageComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly backLabel = input<string>('Back');
  readonly backDisabled = input<boolean>(false);
  /** Set false when already rendered inside an outer <app-page-shell>. */
  readonly wrapped = input<boolean>(true);
  readonly tabularTitle = input<boolean>(false);
  readonly tabularSubtitle = input<boolean>(false);

  readonly back = output<void>();
}
