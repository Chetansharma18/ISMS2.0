import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { ApiError } from '../../../core/http/api-error';
import { ActionOtpService, OtpAction, OtpSent } from '../../../core/services/action-otp.service';
import { ButtonComponent } from '../button/button.component';
import { ModalComponent } from '../modal/modal.component';
import { OtpInputComponent } from '../otp-input/otp-input.component';

const OTP_LENGTH = 6;

const messageOf = (error: unknown, fallback: string): string =>
  error instanceof ApiError ? (error.fieldErrors[0]?.message ?? error.message) || fallback : fallback;

/**
 * Confirms an action with an OTP to the signed-in user's own mobile, for every module: send (one backend call for all
 * actions), enter the code, confirm. `submit` is the action's own call with the code; its result is emitted as `done`.
 *
 *   <app-otp-dialog title="Sign IPAs" action="ipa-sign" [refId]="eoiId" [submit]="sign" confirmLabel="E-Sign"
 *     (done)="afterSign($event)" (close)="closeOtp()">Signing gives each IPA its number.</app-otp-dialog>
 */
@Component({
  selector: 'app-otp-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalComponent, ButtonComponent, OtpInputComponent],
  template: `
    <app-modal [title]="title()" [subtitle]="subtitle()" size="sm" (close)="close.emit()">
      <div class="text-xs space-y-4">
        @if (!sent()) {
          <div class="p-3.5 border-2 border-navy rounded-lg bg-slate-50 space-y-1">
            <span class="block text-[13px] font-semibold text-slate-900">Confirm with OTP</span>
            <span class="block text-slate-600 leading-relaxed">
              An OTP will be sent to the mobile number in your profile. <ng-content />
            </span>
          </div>
        } @else {
          <div class="space-y-2">
            <span class="block text-xs font-semibold text-slate-800">Enter OTP <span class="text-rose-600">*</span></span>
            <p class="m-0 text-slate-600 leading-relaxed">
              A {{ otpLength }}-digit OTP was sent to <span class="font-semibold text-slate-800">{{ sent()!.destinationMasked }}</span>.
              @if (sent()!.demoOtp) { <span class="block text-amber-700">Development OTP: {{ sent()!.demoOtp }}</span> }
            </p>
            <app-otp-input [length]="otpLength" [value]="otp()" [invalid]="!!error()" (valueChange)="otp.set($event)" />
            <button appButton variant="ghost" size="sm" type="button" [disabled]="busy() || wait() > 0" (click)="send()">
              {{ wait() > 0 ? 'Resend OTP in ' + wait() + ' s' : 'Resend OTP' }}
            </button>
          </div>
        }
        @if (error()) {
          <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">{{ error() }}</p>
        }
      </div>
      <ng-container modalFooter>
        @if (!sent()) {
          <button appButton type="button" [disabled]="busy()" (click)="send()">{{ busy() ? 'Sending...' : 'Send OTP' }}</button>
        } @else {
          <button appButton type="button" [disabled]="busy() || otp().length !== otpLength" (click)="confirm()">
            {{ busy() ? 'Please wait...' : confirmLabel() }}
          </button>
        }
      </ng-container>
    </app-modal>
  `
})
export class OtpDialogComponent {
  private readonly otpApi = inject(ActionOtpService);
  private readonly destroyRef = inject(DestroyRef);

  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly action = input.required<OtpAction>();
  /** The record the action is for (sanction order id, EOI id). */
  readonly refId = input.required<number>();
  /** The action's own call with the entered code. */
  readonly submit = input.required<(otp: string) => Observable<unknown>>();
  readonly confirmLabel = input('Confirm');
  readonly done = output<unknown>();
  readonly close = output<void>();

  protected readonly otpLength = OTP_LENGTH;
  protected readonly sent = signal<OtpSent | null>(null);
  protected readonly otp = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly now = signal(Date.now());
  protected readonly wait = computed(() => {
    const at = this.sent()?.resendAllowedAt;
    return at ? Math.max(0, Math.ceil((Date.parse(at) - this.now()) / 1000)) : 0;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected send(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.otpApi.send(this.action(), this.refId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sent => {
        this.busy.set(false);
        this.otp.set('');
        this.sent.set(sent);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(messageOf(e, 'The OTP could not be sent. Please try again.'));
      }
    });
  }

  protected confirm(): void {
    if (!this.sent() || this.busy() || this.otp().length !== OTP_LENGTH) return;
    this.busy.set(true);
    this.error.set('');
    this.submit()(this.otp()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.busy.set(false);
        this.done.emit(result);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(messageOf(e, 'The action could not be completed. Please try again.'));
      }
    });
  }
}
