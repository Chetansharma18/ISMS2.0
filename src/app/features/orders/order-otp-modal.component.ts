import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActionModalComponent, ButtonComponent, InputDirective } from '../../shared';
import { ApiError } from '../../core/http/api-error';
import { OrderApi, OtpSent } from './order-api';

/**
 * Confirms an e-sign / publish with the OTP the backend sends to the signed-in user's own mobile
 * (POST /api/otp/send { action, id }). The code is handed to the caller, which sends it to the action's endpoint.
 *
 *   <app-order-otp-modal [isOpen]="signing()" title="E-sign Sanction Order" otpAction="sanction-sign" [otpId]="order.id"
 *                        [busy]="busy()" [error]="error()" (confirmed)="esign($event)" (closed)="signing.set(false)" />
 */
@Component({
  selector: 'app-order-otp-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, ActionModalComponent, ButtonComponent, InputDirective],
  template: `
    <app-action-modal
      [isOpen]="isOpen()"
      [title]="title()"
      [description]="description()"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      [primaryLabel]="confirmLabel()"
      [primaryLoading]="busy()"
      [disablePrimary]="busy() || sending() || code.trim().length < 4"
      secondaryLabel="Cancel"
      maxWidthClass="max-w-[460px]"
      (primaryAction)="confirm()"
      (secondaryAction)="close()"
      (close)="close()"
    >
      <div class="mt-4 space-y-3 text-left text-[13px]">
        @if (sent(); as s) {
          <p class="text-slate-600">
            An OTP was sent to <strong class="tabular-nums">{{ s.destinationMasked }}</strong>. It is valid until
            {{ s.expiresAt | date: 'hh:mm a' }}.
          </p>
          @if (s.demoOtp) {
            <p class="text-xs text-amber-700">Test system: the OTP is <strong class="tabular-nums">{{ s.demoOtp }}</strong>.</p>
          }
        } @else if (sending()) {
          <p class="text-slate-500">Sending the OTP to your mobile...</p>
        }
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="order-otp">OTP*</label>
          <input appInput id="order-otp" class="w-full tabular-nums" inputmode="numeric" maxlength="8" autocomplete="one-time-code" [(ngModel)]="code" />
        </div>
        <div class="flex justify-end">
          <button appButton variant="ghost" size="sm" type="button" [disabled]="sending()" (click)="send()">Resend OTP</button>
        </div>
        @if (sendError() || error()) {
          <p class="text-xs font-medium text-rose-700" role="alert">{{ error() || sendError() }}</p>
        }
      </div>
    </app-action-modal>
  `
})
export class OrderOtpModalComponent {
  private readonly api = inject(OrderApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly isOpen = input(false);
  readonly title = input('Confirm with OTP');
  readonly description = input('');
  readonly confirmLabel = input('Confirm');
  /** OTP action name, e.g. sanction-sign, sanction-publish, ipa-sign, ipa-publish. */
  readonly otpAction = input.required<string>();
  readonly otpId = input.required<number>();
  readonly busy = input(false);
  /** The action's own error (wrong OTP, not allowed ...), shown under the field. */
  readonly error = input('');

  readonly confirmed = output<string>();
  readonly closed = output<void>();

  readonly sent = signal<OtpSent | null>(null);
  readonly sending = signal(false);
  readonly sendError = signal('');
  code = '';

  constructor() {
    // A new OTP each time the dialog opens.
    effect(() => {
      if (this.isOpen()) untracked(() => this.send());
    });
  }

  send(): void {
    this.code = '';
    this.sendError.set('');
    this.sending.set(true);
    this.api
      .sendOtp(this.otpAction(), this.otpId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: sent => {
          this.sent.set(sent);
          this.sending.set(false);
        },
        error: (err: unknown) => {
          this.sending.set(false);
          this.sendError.set(err instanceof ApiError ? err.message : 'The OTP could not be sent.');
        }
      });
  }

  confirm(): void {
    const code = this.code.trim();
    if (code) this.confirmed.emit(code);
  }

  close(): void {
    if (this.busy()) return;
    this.sent.set(null);
    this.closed.emit();
  }
}
