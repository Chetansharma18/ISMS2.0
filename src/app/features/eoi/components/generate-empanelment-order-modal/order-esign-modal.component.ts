import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { ButtonComponent, ModalComponent, OtpInputComponent } from '../../../../shared';
import { errorText } from '../scheme-form/eoi-apply.util';
import { ResultOrdersService } from './result-orders.service';
import { ESIGN_LABEL, ESignChallengeDto, ORDER_TITLE, OrderDto, OrderType, PublishResultDto, secondsUntil } from './result-orders.util';

const OTP_LENGTH = 6;

/**
 * OTP to the signed-in user's mobile, as for the sanction order: send it, enter it, confirm.
 *
 * With `order`: e-signs that one order. Only its own signing authority (the Empanelment and the Rejection Order have
 * different ones) may do it; every page of that order gets the e-signature and it becomes Signed. The other order is
 * signed separately. Without `order`: publishes (releases) the e-signed orders to the applicants.
 */
@Component({
  selector: 'app-order-esign-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalComponent, ButtonComponent, OtpInputComponent],
  template: `
    <app-modal [title]="title()" [subtitle]="subtitle()" size="sm" (close)="close.emit()">
      <div class="text-xs space-y-4">
        @if (!challenge()) {
          <p class="text-[13px] text-slate-700">An OTP will be sent to your Aadhaar-registered mobile number.</p>
        } @else {
          <div class="space-y-2">
            <span class="block text-xs font-semibold text-slate-800">Enter OTP <span class="text-rose-600">*</span></span>
<<<<<<< HEAD
            <p class="text-slate-600">Enter the {{ otpLength }}-digit OTP sent to your Aadhaar-registered mobile number.</p>
=======
            <p class="m-0 text-slate-600 leading-relaxed">A {{ otpLength }}-digit OTP was sent to {{ challenge()!.mobileMasked }}.</p>
            @if (challenge()!.tempOtp; as code) {
              <!-- [TEMP TESTING] Shown only while the backend has no SMS gateway, as on the sign-in OTP -->
              <div class="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs">
                <span class="text-emerald-900"><span class="font-medium">OTP (testing):</span> <span class="font-bold tabular-nums tracking-widest">{{ code }}</span></span>
                <button appButton variant="ghost" size="xs" type="button" (click)="otp.set(code)">Fill in</button>
              </div>
            }
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            <app-otp-input [length]="otpLength" [value]="otp()" (valueChange)="otp.set($event)" />
            @if (challenge()?.tempOtp; as code) {
              <p class="text-xs text-amber-700">Test system (no SMS gateway): the OTP is <strong class="tabular-nums">{{ code }}</strong>.</p>
            }
            <div class="flex items-center justify-between text-[11px]">
              <button appButton variant="ghost" size="sm" type="button" [disabled]="busy() || wait() > 0" (click)="sendOtp()">
                {{ wait() > 0 ? 'Resend OTP in ' + wait() + ' s' : 'Resend OTP' }}
              </button>
            </div>
          </div>
        }
        @if (error()) {
          <p class="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700" role="alert">{{ error() }}</p>
        }
      </div>

      <ng-container modalFooter>
        @if (!challenge()) {
          <button appButton type="button" [disabled]="busy()" (click)="sendOtp()">{{ busy() ? 'Sending...' : 'Send OTP' }}</button>
        } @else {
          <button appButton type="button" [disabled]="busy() || otp().length !== otpLength" (click)="confirm()">
            {{ busy() ? (order() ? 'Signing...' : 'Publishing...') : order() ? 'E-Sign' : 'Publish' }}
          </button>
        }
      </ng-container>
    </app-modal>
  `
})
export class OrderEsignModalComponent {
  private readonly api = inject(ResultOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  readonly eoiId = input.required<number>();
  /** The order to e-sign; null = publish the e-signed orders. */
  readonly order = input<OrderDto | null>(null);
  /** Publish mode: e.g. "Final Empanelment Order and Final Rejection Order". */
  readonly orderNames = input('result orders');

  /** The order was e-signed (order mode). */
  readonly signed = output<OrderDto>();
  /** The orders were released (publish mode). */
  readonly published = output<PublishResultDto>();
  readonly close = output<void>();

  protected readonly otpLength = OTP_LENGTH;
  protected readonly challenge = signal<ESignChallengeDto | null>(null);
  protected readonly otp = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly now = signal(Date.now());
  protected readonly wait = computed(() => secondsUntil(this.challenge()?.resendAvailableAt, this.now()));

  protected readonly orderTitle = computed(() => {
    const o = this.order();
    return o ? (ORDER_TITLE[o.type as OrderType] ?? `${o.type} Order`) : '';
  });
  protected readonly title = computed(() => {
    const o = this.order();
    return o ? (ESIGN_LABEL[o.type as OrderType] ?? 'E-Sign Order') : 'Publish Results';
  });
  protected readonly subtitle = computed(() => (this.order() ? `Sign the ${this.orderTitle()}.` : `Release the ${this.orderNames()}.`));

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected sendOtp(): void {
    if (this.busy()) return;
    const o = this.order();
    this.busy.set(true);
    this.error.set('');
    const call: Observable<ESignChallengeDto> = o ? this.api.requestOrderESignOtp(this.eoiId(), o.id) : this.api.requestPublishOtp(this.eoiId());
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: c => {
        this.busy.set(false);
        // [TEMP TESTING] The backend returns the OTP while it has no SMS gateway: fill it in for the tester.
        this.otp.set(c.tempOtp?.trim() ?? '');
        this.challenge.set(c);
        // Test systems only: the backend returns the code when no real SMS gateway is configured (null otherwise).
        if (c.tempOtp) console.info(`[OTP] ${o ? 'E-sign' : 'Publish'} OTP for EOI ${this.eoiId()} (sent to ${c.mobileMasked}): ${c.tempOtp}`);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.error.set(errorText(e, 'The OTP could not be sent. Please try again.'));
      }
    });
  }

  /**
   * Shows the e-signed PDF in the tab opened at the click (or a new one). Not tied to this dialog's lifetime: the
   * dialog closes as soon as the order is signed, while the PDF is still downloading.
   */
  private showSignedPdf(tab: Window | null, orderId: number): void {
    this.api.file(this.eoiId(), orderId, true).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (tab && !tab.closed) {
          tab.opener = null;
          tab.location.href = url;
        } else {
          window.open(url, '_blank', 'noopener');
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => tab?.close()
    });
  }

  protected confirm(): void {
    const c = this.challenge();
    if (!c || this.busy() || this.otp().length !== OTP_LENGTH) return;
    const o = this.order();
    this.busy.set(true);
    this.error.set('');
    if (o) {
      // Opened now, during the click, so the browser does not block it; it shows the signed PDF once it is ready.
      const tab = window.open('', '_blank');
      this.api
        .eSignOrder(this.eoiId(), o.id, c.challengeId, this.otp())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: order => {
            this.busy.set(false);
            this.showSignedPdf(tab, order.id);
            this.signed.emit(order);
          },
          error: (e: unknown) => {
            this.busy.set(false);
            tab?.close();
            this.error.set(errorText(e, 'The order could not be signed. Please try again.'));
          }
        });
      return;
    }
    this.api
      .publish(this.eoiId(), this.otp())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.busy.set(false);
          this.published.emit(result);
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.error.set(errorText(e, 'The orders could not be published. Please try again.'));
        }
      });
  }
}
