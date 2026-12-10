import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, IconComponent, InputDirective } from '../../../shared';
import { SanctionFooterComponent } from '../../eoi/pages/eoi-sanction-editor/components/sanction-footer.component';
import { ContentForm, isSubClause } from '../sanction-orders.util';

/**
 * Bottom of the sanction order sheet: terms and conditions, signatory, dispatch line and "Copy to". Edits go straight
 * into `form` (shared with the parent). Used by the order editor and the template screen.
 */
@Component({
  selector: 'app-sanction-letter-tail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [FormsModule, ButtonComponent, IconComponent, InputDirective, SanctionFooterComponent],
  template: `
    @let f = form();
    <p class="m-0 mt-5 mb-1.5 font-bold">Terms and Conditions:</p>
    <div class="space-y-1">
      @for (term of f.terms; track $index; let i = $index) {
        <div class="group flex items-start gap-1" [class.pl-6]="subClause(term.text)">
          <textarea appInput variant="plain" rows="2" class="w-full text-justify resize-y" [attr.aria-label]="'Term ' + (i + 1)" [readonly]="!editable()" [(ngModel)]="term.text"></textarea>
          @if (editable()) {
            <button appButton variant="ghost" size="sm" iconOnly class="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 print:hidden" title="Remove term" aria-label="Remove term" (click)="f.terms.splice(i, 1)">
              <app-icon name="close" size="sm" />
            </button>
          }
        </div>
      }
      @if (editable()) {
        <button appButton variant="outline" size="sm" class="print:hidden" (click)="f.terms.push({ text: '' })">
          <app-icon name="plus" size="sm" />
          <span>Add Term</span>
        </button>
      }
    </div>

    <div class="mt-12 flex flex-col items-end gap-0.5">
      <input appInput variant="plain" type="text" aria-label="Signatory name" placeholder="Signatory name (default: the e-signing officer)" class="w-80 text-right font-bold" [readonly]="!editable()" [(ngModel)]="f.signatoryName" />
      <input appInput variant="plain" type="text" aria-label="Signatory designation" placeholder="Designation" class="w-80 text-right" [readonly]="!editable()" [(ngModel)]="f.signatoryDesignation" />
    </div>
    <div class="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-bold">
      <div class="flex items-center gap-1 w-full sm:w-auto">
        <span class="shrink-0">File No.-</span>
        <input appInput variant="plain" type="text" aria-label="Dispatch file number" placeholder="Dispatch (optional)" class="w-full sm:w-[26rem] font-bold" [readonly]="!editable()" [(ngModel)]="f.dispatchFileNo" />
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <span>Dated</span>
        <input appInput variant="plain" type="text" aria-label="Dispatch date" class="w-32 font-bold" [readonly]="!editable()" [(ngModel)]="f.dispatchDated" />
      </div>
    </div>
    <div class="mt-6">
      <p class="m-0 mb-1.5">Copy to:-</p>
      <ol class="list-none m-0 p-0 pl-10 space-y-1">
        @for (item of f.copyTo; track $index; let i = $index) {
          <li class="group flex items-center gap-1.5">
            <span class="shrink-0 w-6 text-right">{{ i + 1 }}.</span>
            <input appInput variant="plain" type="text" class="w-full" [attr.aria-label]="'Copy to ' + (i + 1)" [readonly]="!editable()" [(ngModel)]="item.text" />
            @if (editable()) {
              <button appButton variant="ghost" size="sm" iconOnly class="shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 print:hidden" title="Remove row" aria-label="Remove row" (click)="f.copyTo.splice(i, 1)">
                <app-icon name="close" size="sm" />
              </button>
            }
          </li>
        }
      </ol>
      @if (editable()) {
        <button appButton variant="outline" size="sm" class="mt-2 print:hidden" (click)="f.copyTo.push({ text: '' })">
          <app-icon name="plus" size="sm" />
          <span>Add Row</span>
        </button>
      }
    </div>
    <app-sanction-footer [lines]="f.footerLines" [editable]="editable()" />
  `
})
export class SanctionLetterTailComponent {
  readonly form = input.required<ContentForm>();
  readonly editable = input(false);

  protected subClause(text: string): boolean {
    return isSubClause(text);
  }
}
