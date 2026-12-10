import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, InputDirective, ModalComponent } from '../../../shared';

/** Asks for a reason (leave an agency out, cancel the order) and returns it. The caller sends it and closes the dialog. */
@Component({
  selector: 'app-sanction-reason-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ModalComponent, ButtonComponent, InputDirective],
  template: `
    <app-modal [title]="title()" [subtitle]="subtitle()" size="sm" (close)="close.emit()">
      <div class="text-xs space-y-2">
        <label class="block font-semibold text-slate-800" for="sanction-reason">Reason <span class="text-rose-600">*</span></label>
        <textarea appInput id="sanction-reason" rows="4" maxlength="1000" [ngModel]="reason()" (ngModelChange)="reason.set($event)"></textarea>
        <span class="block text-[11px] text-slate-500">At least 5 characters. It is kept on the order's history.</span>
        @if (error()) {
          <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700" role="alert">{{ error() }}</p>
        }
      </div>
      <ng-container modalFooter>
        <button appButton variant="outline" type="button" (click)="close.emit()">Back</button>
        <button appButton [variant]="danger() ? 'danger' : 'primary'" type="button" [disabled]="busy() || reason().trim().length < 5" (click)="confirm.emit(reason().trim())">
          {{ busy() ? 'Please wait...' : confirmLabel() }}
        </button>
      </ng-container>
    </app-modal>
  `
})
export class SanctionReasonModalComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly confirmLabel = input('Confirm');
  readonly danger = input(false);
  readonly busy = input(false);
  readonly error = input('');
  readonly confirm = output<string>();
  readonly close = output<void>();
  protected readonly reason = signal('');
}
