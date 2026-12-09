import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonComponent, ModalComponent, OtpInputComponent } from '../../../shared';
import { errorText } from '../../eoi/components/scheme-form/eoi-apply.util';
import type { SanctionOrderDetail, SanctionOtp } from '../sanction-orders.models';
import { SanctionOrdersService } from '../sanction-orders.service';
import { secondsUntil } from '../sanction-orders.util';

const OTP_LENGTH = 6;

/**
 * E-sign or publish a sanction order with an OTP to the signed-in user's own mobile: send it, enter it, confirm.
 * E-sign: only the chosen signing authority (the backend checks it, and that they did not edit the order).
 * Publish: releases the signed order; every agency on it is notified.
 */
@Component({
  selector: 'app-sanction-otp-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalComponent, ButtonComponent, OtpInputComponent],
  template: `
    <app-modal [title]="title()" [subtitle]="order().eoiRefNo + ' · ' + order().schemeName" size="sm" (close)="close.emit()">
      <div class="text-xs space-y-4">
        @if (!challenge()) {
          <div class="p-3.5 border-2 border-navy rounded-lg bg-slate-50 space-y-1">
            <span class="block text-[13px] font-semibold text-slate-900">{{ mode() === 'esign' ? 'Sign with OTP' : 'Publish with OTP' }}</span>
            <span class="block text-slate-600 leading-relaxed">
              @if (mode() === 'esign') {
                An OTP will be sent to the mobile number in your profile. Signing gives the order its number, puts your
                e-signature on every page and freezes the targets ({{ order().totalTarget }} candidates).
              } @else {
                An OTP will be sent to the mobile number in your profile. Publishing releases {{ order().orderNo }} and
                notifies every agency on it by SMS, email and portal notice. It cannot be undone.
              }
            </span>
          </div>
        } @else {
          <div class="space-y-2">
            <span class="block text-xs font-semibold text-slate-800">Enter OTP <span class="text-rose-600">*</span></span>
            <p class="m-0 text-slate-600 leading-relaxed">
              A {{ otpLength }}-digit OTP was sent to <span class="font-semibold text-slate-800">{{ challenge()!.destinationMasked }}</span>.
              @if (challenge()!.demoOtp) { <span class="block text-amber-700">Development OTP: {{ challenge()!.demoOtp }}</span> }
            </p>
            <app-otp-input [length]="otpLength" [value]="otp()" (valueChange)="otp.set($event)" />
            <button appButton variant="ghost" size="sm" type="button" [disabled]="busy() || wait() > 0" (click)="sendOtp()">
              {{ wait() > 0 ? 'Resend OTP in ' + wait() + ' s' : 'Resend OTP' }}
            </button>
          </div>
        }
        @if (error()) {
          <p class="m-0 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">{{ error() }}</p>
        }
      </div>
      <ng-container modalFooter>
        @if (!challenge()) {
          <button appButton type="button" [disabled]="busy()" (click)="sendOtp()">{{ busy() ? 'Sending...' : 'Send OTP' }}</button>
        } @else {
          <button appButton type="button" [disabled]="busy() || otp().length !== otpLength" (click)="confirm()">
            {{ busy() ? 'Please wait...' : mode() === 'esign' ? 'E-Sign' : 'Publish' }}
          </button>
        }
      </ng-container>
    </app-modal>
  `
})
export class SanctionOtpModalComponent {
  private readonly api = inject(SanctionOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  readonly order = input.required<SanctionOrderDetail>();
  readonly mode = input.required<'esign' | 'publish'>();
  readonly done = output<SanctionOrderDetail>();
  readonly close = output<void>();

  protected readonly otpLength = OTP_LENGTH;
  protected readonly challenge = signal<SanctionOtp | null>(null);
  protected readonly otp = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly now = signal(Date.now());
  protected readonly wait = computed(() => secondsUntil(this.challenge()?.resendAllowedAt, this.now()));
  protected readonly title = computed(() => (this.mode() === 'esign' ? 'E-Sign Sanction Order' : 'Publish Sanction Order'));

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected sendOtp(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const id = this.order().id;
    const call = this.mode() === 'esign' ? this.api.requestESignOtp(id) : this.api.requestPublishOtp(id);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: c => {
        this.busy.set(false);
        this.otp.set('');
        this.challenge.set(c);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(e, 'The OTP could not be sent. Please try again.'));
      }
    });
  }

  protected confirm(): void {
    if (!this.challenge() || this.busy() || this.otp().length !== OTP_LENGTH) return;
    this.busy.set(true);
    this.error.set('');
    const id = this.order().id;
    const call = this.mode() === 'esign' ? this.api.eSign(id, this.otp()) : this.api.publish(id, this.otp());
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.busy.set(false);
        this.done.emit(order);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(e, 'The action could not be completed. Please try again.'));
      }
    });
  }
}
