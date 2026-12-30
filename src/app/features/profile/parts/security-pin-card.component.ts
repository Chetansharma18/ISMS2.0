import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthApiService } from '../../../core/auth/auth-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { PinStatusStore } from '../../../core/auth/pin-status.store';
import {
  PIN_LENGTH,
  PIN_RESET_OTP_LENGTH,
  isSequentialPin,
  newPinError,
  pinError,
  verificationError
} from '../../../core/auth/security-pin.util';
import { NotificationService } from '../../../core/services/notification.service';
import { ButtonComponent, IconComponent, ModalComponent, OtpInputComponent } from '../../../shared';

interface PinRuleStatus {
  label: string;
  state: 'pending' | 'valid' | 'invalid';
}

/**
 * Compact Security PIN settings section on the Profile page + centered Modal workflow.
 *
 * Syncs true server-side PIN status on init via `GET /auth/two-step/pin/status`.
 * Clicking "Reset security PIN" (or "Set security PIN") opens `<app-modal>` with the
 * two-step verification & PIN creation workflow, submitting atomically to `POST /auth/two-step/set?type=pin`.
 */
@Component({
  selector: 'app-security-pin-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent, ModalComponent, OtpInputComponent],
  host: { class: 'block', '[attr.title]': 'null' },
  template: `
    <!-- Compact Profile Settings Section -->
    <div class="w-full rounded-[12px] border border-[#E2E4E8] bg-white p-4 sm:p-6 font-sans">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div class="min-w-0">
          <h2 class="text-[16px] sm:text-[18px] font-semibold leading-6 tracking-[-0.01em] text-[#20242C]">
            Security PIN
          </h2>
          <p class="mt-1 text-[13.5px] leading-5 text-[#667085]">
            Manage your {{ pinLength }}-digit PIN used for two-step verification.
          </p>
        </div>

        <button
          #triggerBtn
          appButton
          size="sm"
          type="button"
          class="shrink-0 w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
          [variant]="status() === false ? 'primary' : 'outline'"
          (click)="open()"
        >
          {{ status() === false ? 'Set security PIN' : 'Reset security PIN' }}
        </button>
      </div>
    </div>

    <!-- Centered Security PIN Reset / Setup Modal -->
    @if (editing()) {
      <app-modal
        [title]="modalTitle()"
        [subtitle]="modalSubtitle()"
        size="md"
        [scrollBody]="true"
        [closeOnBackdrop]="false"
        [showClose]="false"
        (close)="cancel()"
      >
        <div class="flex flex-col gap-5 font-sans">
          @if (isReset()) {
            <!-- Compact Horizontal Step Indicator -->
            <div class="flex items-center gap-2 text-[12.5px] font-medium" aria-label="Reset PIN steps">
              <div class="flex items-center gap-2 shrink-0">
                <span
                  class="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors"
                  [class.bg-[#7B1049]]="step() === 1"
                  [class.text-white]="step() === 1 || step() === 2"
                  [class.bg-[#21834D]]="step() === 2"
                >
                  @if (step() === 2) {
                    <app-icon name="check" size="xs" />
                  } @else {
                    1
                  }
                </span>
                <span [class.text-[#20242C]]="step() === 1" [class.text-[#667085]]="step() !== 1">
                  Verify identity
                </span>
              </div>

              <div class="h-px flex-1 bg-[#E2E4E8]" aria-hidden="true"></div>

              <div class="flex items-center gap-2 shrink-0">
                <span
                  class="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors"
                  [class.bg-[#7B1049]]="step() === 2"
                  [class.text-white]="step() === 2"
                  [class.bg-[#F2F4F7]]="step() !== 2"
                  [class.text-[#667085]]="step() !== 2"
                >
                  2
                </span>
                <span [class.text-[#20242C]]="step() === 2" [class.text-[#667085]]="step() !== 2">
                  Create new PIN
                </span>
              </div>
            </div>
          }

          @if (isReset() && step() === 1) {
            <!-- STEP 1: Verify Identity -->
            <div class="flex flex-col gap-4">
              <!-- Compact Segmented Control -->
              <div class="grid grid-cols-2 gap-1 rounded-[10px] bg-[#F2F4F7] p-1" role="tablist" aria-label="Verification method">
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="!verifyWithOtp()"
                  [disabled]="saving() || sendingOtp()"
                  class="min-h-[38px] rounded-[8px] px-3 py-1.5 text-[13px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25 disabled:opacity-60"
                  [class.bg-white]="!verifyWithOtp()"
                  [class.text-[#7B1049]]="!verifyWithOtp()"
                  [class.font-semibold]="!verifyWithOtp()"
                  [class.shadow-xs]="!verifyWithOtp()"
                  [class.text-[#667085]]="verifyWithOtp()"
                  [class.hover:text-[#20242C]]="verifyWithOtp()"
                  [class.font-medium]="verifyWithOtp()"
                  (click)="selectMethod(false)"
                >
                  Current PIN
                </button>
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="verifyWithOtp()"
                  [disabled]="saving() || sendingOtp()"
                  class="min-h-[38px] rounded-[8px] px-3 py-1.5 text-[13px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25 disabled:opacity-60"
                  [class.bg-white]="verifyWithOtp()"
                  [class.text-[#7B1049]]="verifyWithOtp()"
                  [class.font-semibold]="verifyWithOtp()"
                  [class.shadow-xs]="verifyWithOtp()"
                  [class.text-[#667085]]="!verifyWithOtp()"
                  [class.hover:text-[#20242C]]="!verifyWithOtp()"
                  [class.font-medium]="!verifyWithOtp()"
                  (click)="selectMethod(true)"
                >
                  Mobile OTP
                </button>
              </div>

              @if (!verifyWithOtp()) {
                <!-- Current PIN -->
                <div class="flex flex-col items-center gap-3 pt-1">
                  <p class="text-[13.5px] font-medium text-[#344054] text-center">
                    Enter your current PIN
                  </p>
                  <div class="w-full max-w-[260px]">
                    <app-otp-input
                      [length]="pinLength"
                      masked
                      [revealed]="showCurrentPin()"
                      label="Current PIN"
                      [invalid]="!!visibleVerifyError() || !!step1ServerError()"
                      [value]="currentPin()"
                      (valueChange)="onCurrentPinChange($event)"
                    />
                  </div>
                  <div class="flex w-full max-w-[260px] items-center justify-between gap-3">
                    <button
                      type="button"
                      class="text-[12.5px] font-medium text-[#667085] hover:text-[#20242C] cursor-pointer"
                      (click)="showCurrentPin.set(!showCurrentPin())"
                    >
                      {{ showCurrentPin() ? 'Hide PIN' : 'Show PIN' }}
                    </button>
                    <button
                      type="button"
                      class="text-[12.5px] font-medium text-[#7B1049] hover:text-[#650C3C] cursor-pointer"
                      [disabled]="saving() || sendingOtp()"
                      (click)="toggleVerificationMethod()"
                    >
                      Forgot PIN?
                    </button>
                  </div>
                </div>
              } @else {
                <!-- Mobile OTP -->
                <div class="flex flex-col items-center gap-3 pt-1">
                  <p class="text-[13.5px] text-[#667085] text-center leading-5">
                    @if (!otpSent()) {
                      We will send a {{ otpLength }}-digit verification code to your registered mobile number.
                    } @else {
                      Enter the {{ otpLength }}-digit verification code sent to your registered mobile number.
                    }
                  </p>

                  @if (!otpSent()) {
                    <button
                      appButton
                      variant="outline"
                      size="sm"
                      type="button"
                      class="min-h-[40px]"
                      [loading]="sendingOtp()"
                      [disabled]="sendingOtp()"
                      (click)="sendResetOtp()"
                    >
                      {{ sendingOtp() ? 'Sending OTP...' : 'Send OTP' }}
                    </button>
                  } @else {
                    @if (tempOtp(); as demoOtp) {
                      <div class="flex w-full items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs">
                        <div class="flex items-center gap-2 text-emerald-900">
                          <span class="font-medium">OTP:</span>
                          <span class="tabular-nums text-sm font-bold tracking-widest text-emerald-800 select-all">{{ demoOtp }}</span>
                        </div>
                        <button appButton variant="outline" size="xs" type="button" (click)="onOtpChange(demoOtp)">
                          Fill OTP
                        </button>
                      </div>
                    }

                    <div class="w-full flex justify-center">
                      <app-otp-input
                        [length]="otpLength"
                        label="Verification OTP"
                        [invalid]="!!visibleVerifyError() || !!step1ServerError()"
                        [value]="otpCode()"
                        (valueChange)="onOtpChange($event)"
                      />
                    </div>

                    <button
                      type="button"
                      class="text-[12.5px] font-medium text-[#7B1049] hover:text-[#650C3C] disabled:opacity-50 cursor-pointer"
                      [disabled]="sendingOtp()"
                      (click)="sendResetOtp()"
                    >
                      {{ sendingOtp() ? 'Sending...' : 'Resend OTP' }}
                    </button>
                  }
                </div>
              }

              @if (visibleVerifyError() || step1ServerError(); as vErr) {
                <p class="text-center text-[13px] font-medium text-[#B42318]" role="alert">{{ vErr }}</p>
              }
            </div>
          } @else {
            <!-- STEP 2 (or initial PIN set): Create New PIN -->
            <div class="flex flex-col gap-4">
              @if (isReset()) {
                <p class="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#21834D]" role="status">
                  <app-icon name="check" size="xs" />
                  <span>Identity verified</span>
                </p>
              }

              <!-- New PIN (Vertical) -->
              <div class="flex flex-col items-center gap-2">
                <div class="flex w-full max-w-[260px] items-center justify-between gap-3">
                  <span class="text-[13.5px] font-medium text-[#344054]">New PIN</span>
                  <button
                    type="button"
                    class="text-[12.5px] font-medium text-[#667085] hover:text-[#20242C] cursor-pointer"
                    (click)="showNewPin.set(!showNewPin())"
                  >
                    {{ showNewPin() ? 'Hide PIN' : 'Show PIN' }}
                  </button>
                </div>
                <div class="w-full max-w-[260px]">
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    [revealed]="showNewPin()"
                    label="New PIN"
                    [autofocus]="true"
                    [invalid]="!!visibleNewPinError()"
                    [value]="pin()"
                    (valueChange)="onPinChange($event)"
                  />
                </div>
                @if (visibleNewPinError(); as pErr) {
                  <p class="text-[12.5px] font-medium text-[#B42318] text-center" role="alert">{{ pErr }}</p>
                }
              </div>

              <!-- Confirm new PIN (Vertical) -->
              <div class="flex flex-col items-center gap-2">
                <div class="flex w-full max-w-[260px] items-center justify-between gap-3">
                  <span class="text-[13.5px] font-medium text-[#344054]">Confirm new PIN</span>
                  <button
                    type="button"
                    class="text-[12.5px] font-medium text-[#667085] hover:text-[#20242C] cursor-pointer"
                    (click)="showConfirmPin.set(!showConfirmPin())"
                  >
                    {{ showConfirmPin() ? 'Hide PIN' : 'Show PIN' }}
                  </button>
                </div>
                <div class="w-full max-w-[260px]">
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    [revealed]="showConfirmPin()"
                    label="Confirm new PIN"
                    [autofocus]="false"
                    [invalid]="!!visibleConfirmError()"
                    [value]="confirm()"
                    (valueChange)="onConfirmChange($event)"
                  />
                </div>
                @if (visibleConfirmError(); as cErr) {
                  <p class="text-[12.5px] font-medium text-[#B42318] text-center" role="alert">{{ cErr }}</p>
                }
              </div>

              <!-- Compact PIN Requirements -->
              <div class="rounded-[10px] border border-[#EAECF0] bg-[#F8F9FA] px-3.5 py-2.5">
                <p class="text-[12px] font-semibold text-[#344054] mb-1">PIN requirements</p>
                <ul class="space-y-1 text-[12px]">
                  @for (rule of pinRules(); track rule.label) {
                    <li
                      class="flex items-center gap-2"
                      [class.text-[#21834D]]="rule.state === 'valid'"
                      [class.text-[#B42318]]="rule.state === 'invalid'"
                      [class.text-[#667085]]="rule.state === 'pending'"
                    >
                      @if (rule.state === 'valid') {
                        <app-icon name="check" size="xs" class="shrink-0" />
                      } @else {
                        <span class="inline-block h-1.5 w-1.5 rounded-full bg-current shrink-0 mx-0.5" aria-hidden="true"></span>
                      }
                      <span>{{ rule.label }}</span>
                    </li>
                  }
                </ul>
              </div>

              @if (serverError(); as srvErr) {
                <p class="text-center text-[13px] font-medium text-[#B42318]" role="alert">
                  {{ srvErr }}
                </p>
              }
            </div>
          }
        </div>

        <ng-container modalFooter>
          @if (isReset() && step() === 1) {
            <button
              appButton
              variant="outline"
              type="button"
              [disabled]="saving() || sendingOtp()"
              (click)="cancel()"
            >
              Cancel
            </button>
            <button
              appButton
              type="button"
              [disabled]="!canContinueStep1()"
              (click)="proceedToNewPin()"
            >
              Verify &amp; continue
            </button>
          } @else {
            @if (isReset()) {
              <button
                appButton
                variant="outline"
                type="button"
                [disabled]="saving()"
                (click)="backToStep1()"
              >
                Back
              </button>
            } @else {
              <button
                appButton
                variant="outline"
                type="button"
                [disabled]="saving()"
                (click)="cancel()"
              >
                Cancel
              </button>
            }
            <button
              appButton
              type="button"
              [loading]="saving()"
              [disabled]="!canSaveStep2()"
              (click)="save()"
            >
              {{ saving() ? 'Updating PIN...' : (isReset() ? 'Save new PIN' : 'Set PIN') }}
            </button>
          }
        </ng-container>
      </app-modal>
    }
  `
})
export class SecurityPinCardComponent implements OnInit {
  private readonly authApi = inject(AuthApiService);
  private readonly auth = inject(AuthService);
  private readonly pinStatus = inject(PinStatusStore);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly triggerBtn = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');

  protected readonly pinLength = PIN_LENGTH;
  protected readonly otpLength = PIN_RESET_OTP_LENGTH;
  /** true / false as last reported by backend. */
  protected readonly status = computed(() => this.pinStatus.statusOf(this.auth.currentUser()?.ssoId));
  protected readonly isReset = computed(() => this.status() === true);

  protected readonly editing = signal(false);
  protected readonly step = signal<1 | 2>(1);

  protected readonly currentPin = signal('');
  protected readonly otpCode = signal('');
  protected readonly verifyWithOtp = signal(false);
  protected readonly otpSent = signal(false);
  protected readonly sendingOtp = signal(false);
  protected readonly tempOtp = signal<string | null>(null);

  protected readonly showCurrentPin = signal(false);
  protected readonly showNewPin = signal(false);
  protected readonly showConfirmPin = signal(false);

  protected readonly pin = signal('');
  protected readonly confirm = signal('');
  protected readonly saving = signal(false);

  private readonly attempted = signal(false);
  private readonly verifyTouched = signal(false);
  private readonly pinTouched = signal(false);
  private readonly confirmTouched = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly step1ServerError = signal<string | null>(null);

  protected readonly modalTitle = computed(() => (this.isReset() ? 'Reset security PIN' : 'Set security PIN'));

  protected readonly modalSubtitle = computed(() => {
    if (!this.isReset()) {
      return `Choose a ${this.pinLength}-digit security PIN for two-step verification.`;
    }
    return this.step() === 1
      ? 'Verify your identity to continue.'
      : `Choose a new ${this.pinLength}-digit security PIN.`;
  });

  protected readonly canContinueStep1 = computed(() => {
    if (this.saving() || this.sendingOtp()) return false;
    return !verificationError({
      requireCurrentPin: !this.verifyWithOtp(),
      currentPin: this.currentPin(),
      verifyWithOtp: this.verifyWithOtp(),
      otpCode: this.otpCode()
    });
  });

  protected readonly canSaveStep2 = computed(() => {
    if (this.saving()) return false;
    return !pinError(this.pin(), this.confirm(), {
      requireCurrentPin: this.isReset() && !this.verifyWithOtp(),
      currentPin: this.currentPin(),
      verifyWithOtp: this.isReset() && this.verifyWithOtp(),
      otpCode: this.otpCode()
    });
  });

  protected readonly visibleVerifyError = computed<string | null>(() => {
    if (!this.isReset()) return null;
    if (!this.attempted() && !this.verifyTouched()) return null;
    return verificationError({
      requireCurrentPin: !this.verifyWithOtp(),
      currentPin: this.currentPin(),
      verifyWithOtp: this.verifyWithOtp(),
      otpCode: this.otpCode()
    });
  });

  protected readonly visibleNewPinError = computed<string | null>(() => {
    if (!this.attempted() && !this.pinTouched()) return null;
    return newPinError(this.pin(), {
      requireCurrentPin: this.isReset() && !this.verifyWithOtp(),
      currentPin: this.currentPin(),
      verifyWithOtp: this.verifyWithOtp()
    });
  });

  protected readonly visibleConfirmError = computed<string | null>(() => {
    if (!this.attempted() && !this.confirmTouched()) return null;
    const c = this.confirm();
    const p = this.pin();
    if (!c) return this.attempted() ? 'Confirm your new PIN.' : null;
    if (c.length < PIN_LENGTH && !this.attempted()) return null;
    return c !== p ? 'PINs do not match.' : null;
  });

  protected readonly pinRules = computed<PinRuleStatus[]>(() => {
    const p = this.pin();
    const c = this.confirm();
    const hasPin = p.length > 0;
    const hasFullPin = p.length === PIN_LENGTH && /^\d+$/.test(p);

    const rules: PinRuleStatus[] = [
      {
        label: `Exactly ${PIN_LENGTH} numeric digits`,
        state: !hasPin ? 'pending' : hasFullPin ? 'valid' : this.pinTouched() || this.attempted() ? 'invalid' : 'pending'
      },
      {
        label: 'Avoid repeating digits, such as 1111',
        state: !hasFullPin ? 'pending' : /^(\d)\1+$/.test(p) ? 'invalid' : 'valid'
      },
      {
        label: 'Avoid sequential digits, such as 1234',
        state: !hasFullPin ? 'pending' : isSequentialPin(p) ? 'invalid' : 'valid'
      }
    ];

    if (this.isReset() && !this.verifyWithOtp()) {
      const cur = this.currentPin();
      rules.push({
        label: 'Different from your current PIN',
        state: !hasFullPin || cur.length !== PIN_LENGTH ? 'pending' : p === cur ? 'invalid' : 'valid'
      });
    }

    rules.push({
      label: 'Both PINs must match',
      state: c.length < PIN_LENGTH ? 'pending' : c === p && hasFullPin ? 'valid' : 'invalid'
    });

    return rules;
  });

  ngOnInit(): void {
    const ssoId = this.auth.currentUser()?.ssoId;
    if (!ssoId) return;
    this.authApi
      .getPinStatus()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          if (typeof res?.isPinSet === 'boolean') {
            this.pinStatus.record(ssoId, res.isPinSet);
          }
        },
        error: () => undefined
      });
  }

  protected open(): void {
    this.clear();
    this.step.set(this.isReset() ? 1 : 2);
    this.editing.set(true);
  }

  protected cancel(): void {
    if (this.saving()) return;
    this.clear();
    this.editing.set(false);
    queueMicrotask(() => this.triggerBtn()?.nativeElement?.focus());
  }

  protected selectMethod(useOtp: boolean): void {
    if (this.verifyWithOtp() === useOtp) return;
    this.verifyWithOtp.set(useOtp);
    this.currentPin.set('');
    this.otpCode.set('');
    this.showCurrentPin.set(false);
    this.otpSent.set(false);
    this.tempOtp.set(null);
    this.verifyTouched.set(false);
    this.serverError.set(null);
    this.step1ServerError.set(null);
  }

  protected toggleVerificationMethod(): void {
    const next = !this.verifyWithOtp();
    this.selectMethod(next);
    if (next) {
      this.sendResetOtp();
    }
  }

  protected proceedToNewPin(): void {
    this.verifyTouched.set(true);
    this.step1ServerError.set(null);
    if (!this.canContinueStep1()) return;
    this.step.set(2);
  }

  protected backToStep1(): void {
    this.pin.set('');
    this.confirm.set('');
    this.showNewPin.set(false);
    this.showConfirmPin.set(false);
    this.pinTouched.set(false);
    this.confirmTouched.set(false);
    this.attempted.set(false);
    this.serverError.set(null);
    this.step1ServerError.set(null);
    this.step.set(1);
  }

  protected sendResetOtp(): void {
    if (this.sendingOtp()) return;
    this.sendingOtp.set(true);
    this.serverError.set(null);
    this.step1ServerError.set(null);
    this.authApi
      .sendPinResetOtp()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.sendingOtp.set(false);
          if (res?.success === false) {
            this.step1ServerError.set(res.message ?? 'Could not send verification OTP.');
            return;
          }
          this.otpSent.set(true);
          this.tempOtp.set(res?.tempOtp ?? null);
          this.notifications.info(res?.message ?? 'Verification OTP sent.');
        },
        error: err => {
          this.sendingOtp.set(false);
          this.step1ServerError.set(err?.message ?? 'Failed to send verification OTP.');
        }
      });
  }

  protected onCurrentPinChange(value: string): void {
    this.currentPin.set(value);
    this.serverError.set(null);
    this.step1ServerError.set(null);
    if (value.length === PIN_LENGTH || this.attempted()) {
      this.verifyTouched.set(true);
    }
  }

  protected onOtpChange(value: string): void {
    this.otpCode.set(value);
    this.serverError.set(null);
    this.step1ServerError.set(null);
    if (value.length === PIN_RESET_OTP_LENGTH || this.attempted()) {
      this.verifyTouched.set(true);
    }
  }

  protected onPinChange(value: string): void {
    this.pin.set(value);
    this.serverError.set(null);
    if (value.length === PIN_LENGTH || this.attempted()) {
      this.pinTouched.set(true);
    }
  }

  protected onConfirmChange(value: string): void {
    this.confirm.set(value);
    this.serverError.set(null);
    if (value.length === PIN_LENGTH || this.attempted()) {
      this.confirmTouched.set(true);
    }
  }

  protected save(): void {
    this.attempted.set(true);
    this.verifyTouched.set(true);
    this.pinTouched.set(true);
    this.confirmTouched.set(true);
    this.serverError.set(null);
    this.step1ServerError.set(null);

    const err = pinError(this.pin(), this.confirm(), {
      requireCurrentPin: this.isReset() && !this.verifyWithOtp(),
      currentPin: this.currentPin(),
      verifyWithOtp: this.isReset() && this.verifyWithOtp(),
      otpCode: this.otpCode()
    });
    if (err) return;

    const hadPin = this.isReset();
    this.saving.set(true);
    this.authApi
      .setPin(this.pin(), {
        confirmPin: this.confirm(),
        currentPin: hadPin && !this.verifyWithOtp() ? this.currentPin() : undefined,
        otpCode: hadPin && this.verifyWithOtp() ? this.otpCode() : undefined
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.saving.set(false);
          if (res?.success === false) {
            this.handleSaveError(res.message ?? 'Unable to update your PIN. Please try again.', hadPin);
            return;
          }
          this.pinStatus.record(this.auth.currentUser()?.ssoId, true);
          this.cancel();
          this.notifications.success(
            res?.message ?? (hadPin ? 'Security PIN updated successfully.' : 'Security PIN set successfully.'),
            hadPin ? 'PIN updated' : 'PIN set'
          );
        },
        error: err => {
          this.saving.set(false);
          this.handleSaveError(err?.message ?? 'Unable to update your PIN. Please try again.', hadPin);
        }
      });
  }

  private handleSaveError(message: string, hadPin: boolean): void {
    if (hadPin && /(current\s*pin|invalid\s*pin|incorrect.*pin|otp|expired|verification\s*code)/i.test(message)) {
      this.step1ServerError.set(message);
      this.step.set(1);
      return;
    }
    this.serverError.set(message);
  }

  private clear(): void {
    this.step.set(1);
    this.currentPin.set('');
    this.otpCode.set('');
    this.verifyWithOtp.set(false);
    this.otpSent.set(false);
    this.tempOtp.set(null);
    this.showCurrentPin.set(false);
    this.showNewPin.set(false);
    this.showConfirmPin.set(false);
    this.pin.set('');
    this.confirm.set('');
    this.attempted.set(false);
    this.verifyTouched.set(false);
    this.pinTouched.set(false);
    this.confirmTouched.set(false);
    this.serverError.set(null);
    this.step1ServerError.set(null);
  }
}
