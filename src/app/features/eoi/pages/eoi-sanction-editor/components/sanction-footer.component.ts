import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, IconComponent, InputDirective } from '../../../../../shared';

/** RSLDC's contact lines, printed when the letter passes none of its own. */
export const RSLDC_CONTACT_LINES: readonly string[] = [
  'Website: https://livelihoods.rajasthan.gov.in/rsldc',
  'E-mail: md.rsldc-rj@gov.in',
  'Telephone: 0141-2701174'
];

/**
 * Foot of the printed RSLDC letters (sanction order, IPA): a rule, then the contact lines (website, e-mail,
 * telephone). The lines come from the letter's text on the backend; with `editable` they are edited in place
 * (the parent owns the list), so this block stays on default change detection.
 */
@Component({
  selector: 'app-sanction-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [FormsModule, ButtonComponent, IconComponent, InputDirective],
  host: { class: 'block' },
  template: `
    <div class="mt-8 pt-2 border-t border-slate-700 text-center font-sans text-[11px] font-bold leading-snug text-slate-800">
      @for (line of lines(); track $index; let i = $index) {
        @if (editable()) {
          <div class="group flex items-center justify-center gap-1">
            <input appInput variant="plain" class="w-full max-w-md text-center font-bold" [attr.aria-label]="'Footer line ' + (i + 1)"
              [ngModel]="lines()[i]" (ngModelChange)="lines()[i] = $event" />
            <button appButton variant="ghost" size="sm" iconOnly type="button" class="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 print:hidden"
              title="Remove line" aria-label="Remove footer line" (click)="lines().splice(i, 1)">
              <app-icon name="close" size="sm" />
            </button>
          </div>
        } @else {
          <div>{{ line }}</div>
        }
      }
      @if (editable() && lines().length < 6) {
        <button appButton variant="outline" size="sm" type="button" class="mt-1 print:hidden" (click)="lines().push('')">
          <app-icon name="plus" size="sm" />
          <span>Add footer line</span>
        </button>
      }
    </div>
  `
})
export class SanctionFooterComponent {
  /** The browser-only letters pass no lines: they print RSLDC's contact lines. */
  readonly lines = input<string[]>([...RSLDC_CONTACT_LINES]);
  readonly editable = input(false);
}
