import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputDirective } from '../../../shared';
import { DEFAULT_LEFT_LOGO_URL, DEFAULT_RIGHT_LOGO_URL } from '../../eoi/components/document-editor/document-editor.util';
import type { ContentForm } from '../sanction-orders.util';

/**
 * Top of the sanction order sheet: letterhead, File No. and date, order number, title, subject, reference and
 * preamble. Edits go straight into `form` (shared with the parent). Used by the order editor and the template screen.
 */
@Component({
  selector: 'app-sanction-letter-head',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [FormsModule, InputDirective],
  template: `
    @let f = form();
    <div class="flex items-center justify-between gap-4">
      <img [src]="leftLogo" alt="RSLDC" class="w-16 h-16 object-contain shrink-0" />
      <div class="flex-1 min-w-0 text-center">
        <input appInput variant="plain" type="text" aria-label="Letterhead name" class="w-full text-center text-base sm:text-xl font-bold leading-tight" [readonly]="!editable()" [(ngModel)]="f.headerTitle" />
        <input appInput variant="plain" type="text" aria-label="Letterhead subtitle" class="w-full text-center text-[11px] sm:text-xs" [readonly]="!editable()" [(ngModel)]="f.headerSubtitle" />
        <input appInput variant="plain" type="text" aria-label="Letterhead address" class="w-full text-center text-[11px] sm:text-xs" [readonly]="!editable()" [(ngModel)]="f.headerAddress" />
      </div>
      <img [src]="rightLogo" alt="Government of Rajasthan" class="w-14 h-14 object-contain shrink-0" />
    </div>
    <div class="mt-2 mb-3 border-b border-slate-900"></div>
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-bold">
      <div class="flex items-center gap-1 w-full sm:w-auto">
        <span class="shrink-0">File No.-</span>
        <input appInput variant="plain" type="text" aria-label="File number" class="w-full sm:w-[26rem] font-bold" [readonly]="!editable()" [(ngModel)]="f.fileNo" />
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <span>Dated</span>
        <input appInput variant="plain" type="text" aria-label="Date" placeholder="e-sign date" class="w-32 font-bold" [readonly]="!editable()" [(ngModel)]="f.dated" />
      </div>
    </div>
    @if (orderNo()) { <p class="m-0 mt-1 font-bold">Order No.: {{ orderNo() }}</p> }
    <input appInput variant="plain" type="text" aria-label="Order title" class="w-full mt-5 mb-4 text-center font-bold underline underline-offset-4" [readonly]="!editable()" [(ngModel)]="f.title" />
    <div class="flex items-start gap-1 mb-1">
      <span class="shrink-0 pt-1 font-bold">Subject:</span>
      <textarea appInput variant="plain" rows="2" aria-label="Subject" class="w-full text-justify resize-y font-bold" [readonly]="!editable()" [(ngModel)]="f.subject"></textarea>
    </div>
    <div class="flex items-start gap-1 mb-1">
      <span class="shrink-0 pt-1 font-bold">Reference:</span>
      <textarea appInput variant="plain" rows="2" aria-label="Reference" class="w-full text-justify resize-y" [readonly]="!editable()" [(ngModel)]="f.reference"></textarea>
    </div>
    <textarea appInput variant="plain" rows="4" aria-label="Preamble" class="w-full text-justify resize-y" [readonly]="!editable()" [(ngModel)]="f.preamble"></textarea>
    @if (editable() && placeholders().length) {
      <p class="m-0 mt-1 mb-2 font-sans text-[11px] text-slate-500 print:hidden">
        Filled in on the PDF: {{ placeholders().join(', ') }}.
      </p>
    }
  `
})
export class SanctionLetterHeadComponent {
  readonly form = input.required<ContentForm>();
  readonly editable = input(false);
  readonly orderNo = input<string | null>(null);
  protected readonly leftLogo = DEFAULT_LEFT_LOGO_URL;
  protected readonly rightLogo = DEFAULT_RIGHT_LOGO_URL;
  /** What the text may hold, as the backend fills it in (from the order or the template). */
  readonly placeholders = input<string[]>([]);
}
