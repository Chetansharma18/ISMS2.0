import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthApiService } from '../../../core/auth/auth-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { PinStatusStore } from '../../../core/auth/pin-status.store';
import {
  PIN_LENGTH,
  PIN_RESET_OTP_LENGTH,
  newPinError,
  pinError,
  verificationError
} from '../../../core/auth/security-pin.util';
import { NotificationService } from '../../../core/services/notification.service';
import { ButtonComponent, IconComponent, OtpInputComponent, SectionCardComponent, StatusBadgeComponent } from '../../../shared';

/**
 * Security PIN of the signed-in user (PIN sign-in, backend `two-step/set?type=pin`).
 *
 * Syncs true server-side PIN status on init via `GET /auth/two-step/pin/status`.
 * When resetting an existing PIN, verifies either the user's Current PIN or a 6-digit OTP
 * (`POST /auth/two-step/pin/send-otp`), while validating strength (digits only, no repeated or
 * sequential patterns, distinct from current PIN) and confirmation live at input time.
 */
@Component({
  selector: 'app-security-pin-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent, OtpInputComponent, SectionCardComponent, StatusBadgeComponent],
  // Block, so the page's vertical spacing applies (a custom element is inline by default).
  host: { class: 'block' },
  template: `
    <app-section-card title="Security PIN" subtitle="Used for two-step verification during sign-in.">
      <div class="flex flex-col gap-5">
        @if (!editing()) {
          <div class="flex items-start justify-between gap-4 flex-wrap">
            <div class="flex items-start gap-3 min-w-0">
              <span
                class="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                [class.bg-emerald-50]="status() === true" [class.text-emerald-700]="status() === true"
                [class.bg-amber-50]="status() !== true" [class.text-amber-700]="status() !== true"
              >
                <app-icon [name]="status() === true ? 'shield-check' : 'lock'" size="sm" />
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <p class="m-0 text-sm font-semibold text-slate-900">
                    @switch (status()) {
                      @case (true) { Security PIN Configured }
                      @case (false) { Security PIN Not Set }
                      @default { Security PIN }
                    }
                  </p>
                  @switch (status()) {
                    @case (true) { <app-status-badge variant="success">Configured</app-status-badge> }
                    @case (false) { <app-status-badge variant="warning">Not Set</app-status-badge> }
                    @default { <app-status-badge variant="neutral">Manage PIN</app-status-badge> }
                  }
                </div>
                <p class="m-0 mt-1 text-[13px] leading-5 text-slate-600">
                  @switch (status()) {
                    @case (true) {
                      You can use your {{ pinLength }}-digit Security PIN for two-step verification during sign-in. Verification is required to reset it.
                    }
                    @case (false) {
                      Set a {{ pinLength }}-digit Security PIN to enable PIN-based two-step verification during sign-in.
                    }
                    @default {
                      Set or update a {{ pinLength }}-digit Security PIN for two-step verification when required by your role.
                    }
                  }
                </p>
              </div>
            </div>
            <button appButton size="sm" type="button" [variant]="status() === true ? 'outline' : 'primary'" (click)="open()">
              <app-icon [name]="status() === true ? 'refresh' : 'plus'" size="sm" />
              <span>{{ status() === true ? 'Reset PIN' : 'Set Security PIN' }}</span>
            </button>
          </div>
        } @else {
          <div class="w-full max-w-2xl mx-auto flex flex-col items-center gap-5 py-2">
            <div class="text-center space-y-1">
              <p class="m-0 text-sm font-semibold text-slate-900">{{ isReset() ? 'Reset Security PIN' : 'Set Security PIN' }}</p>
              <p class="m-0 text-[13px] leading-5 text-slate-600">
                @if (isReset()) {
                  Verify your identity and choose a new {{ pinLength }}-digit PIN (avoid repeating digits like 1111 or sequences like 1234).
                } @else {
                  Enter a {{ pinLength }}-digit Security PIN and re-enter it to confirm (avoid repeating digits like 1111 or sequences like 1234).
                }
              </p>
            </div>

            @if (isReset()) {
              <div class="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col items-center gap-3">
                <div class="w-full flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-semibold text-slate-700">
                    {{ verifyWithOtp() ? 'Step 1: Verify with OTP' : 'Step 1: Verify Current PIN' }}
                  </span>
                  <button
                    appButton
                    variant="ghost"
                    size="xs"
                    type="button"
                    [disabled]="saving() || sendingOtp()"
                    (click)="toggleVerificationMethod()"
                  >
                    <span>{{ verifyWithOtp() ? 'Use Current PIN instead' : 'Forgot current PIN? Verify with OTP' }}</span>
                  </button>
                </div>

                @if (!verifyWithOtp()) {
                  <div class="w-full max-w-[240px] flex flex-col items-center gap-1.5">
                    <app-otp-input
                      [length]="pinLength"
                      masked
                      label="Current PIN"
                      [invalid]="!!visibleVerifyError()"
                      [value]="currentPin()"
                      (valueChange)="onCurrentPinChange($event)"
                    />
                  </div>
                } @else {
                  <div class="w-full flex flex-col items-center gap-2.5">
                    @if (!otpSent()) {
                      <button
                        appButton
                        variant="outline"
                        size="sm"
                        type="button"
                        [loading]="sendingOtp()"
                        [disabled]="sendingOtp()"
                        (click)="sendResetOtp()"
                      >
                        <span>{{ sendingOtp() ? 'Sending OTP...' : 'Send Verification OTP' }}</span>
                      </button>
                    } @else {
                      @if (demoOtp(); as code) {
                        <div class="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs">
                          <span class="text-emerald-900 font-medium">OTP:</span>
                          <span class="tabular-nums font-bold tracking-widest text-emerald-800 select-all">{{ code }}</span>
                          <button appButton variant="outline" size="xs" type="button" (click)="onOtpChange(code)">
                            Fill OTP
                          </button>
                        </div>
                      }
                      <div class="w-full max-w-[280px]">
                        <app-otp-input
                          [length]="otpLength"
                          label="Verification OTP"
                          [autofocus]="false"
                          [invalid]="!!visibleVerifyError()"
                          [value]="otpCode()"
                          (valueChange)="onOtpChange($event)"
                        />
                      </div>
                      <button
                        appButton
                        variant="ghost"
                        size="xs"
                        type="button"
                        [disabled]="sendingOtp()"
                        (click)="sendResetOtp()"
                      >
                        <span>{{ sendingOtp() ? 'Sending...' : 'Resend OTP' }}</span>
                      </button>
                    }
                  </div>
                }

                @if (visibleVerifyError(); as vErr) {
                  <p class="m-0 text-xs font-medium text-rose-700 text-center" role="alert">{{ vErr }}</p>
                }
              </div>
            }

            <div class="w-full grid gap-6 sm:grid-cols-2 sm:gap-12">
              <div class="flex flex-col items-center gap-2">
                <span class="text-[13px] font-semibold text-slate-700">{{ isReset() ? 'New PIN' : 'Enter PIN' }}</span>
                <div class="w-full max-w-[240px]">
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    label="New PIN"
                    [autofocus]="!isReset()"
                    [invalid]="!!visibleNewPinError()"
                    [value]="pin()"
                    (valueChange)="onPinChange($event)"
                  />
                </div>
                @if (visibleNewPinError(); as pErr) {
                  <p class="m-0 text-xs font-medium text-rose-700 text-center" role="alert">{{ pErr }}</p>
                }
              </div>

              <div class="flex flex-col items-center gap-2">
                <span class="text-[13px] font-semibold text-slate-700">Confirm PIN</span>
                <div class="w-full max-w-[240px]">
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    label="Confirm PIN"
                    [autofocus]="false"
                    [invalid]="!!visibleConfirmError()"
                    [value]="confirm()"
                    (valueChange)="onConfirmChange($event)"
                  />
                </div>
                @if (visibleConfirmError(); as cErr) {
                  <p class="m-0 text-xs font-medium text-rose-700 text-center" role="alert">{{ cErr }}</p>
                }
              </div>
            </div>

            @if (serverError(); as srvErr) {
              <div class="w-full max-w-md rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700 text-center" role="alert">
                {{ srvErr }}
              </div>
            }

            <div class="flex items-center justify-center gap-3 pt-1">
              <button appButton variant="outline" type="button" [disabled]="saving()" (click)="cancel()">Cancel</button>
              <button appButton type="button" [loading]="saving()" [disabled]="saving()" (click)="save()">
                {{ isReset() ? 'Save New PIN' : 'Set PIN' }}
              </button>
            </div>
          </div>
        }
      </div>
    </app-section-card>
  `
})
export class SecurityPinCardComponent implements OnInit {
  private readonly authApi = inject(AuthApiService);
  private readonly auth = inject(AuthService);
  private readonly pinStatus = inject(PinStatusStore);
  private readonly notifications = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pinLength = PIN_LENGTH;
  protected readonly otpLength = PIN_RESET_OTP_LENGTH;
  /** true / false as last reported by backend. */
  protected readonly status = computed(() => this.pinStatus.statusOf(this.auth.currentUser()?.ssoId));
  protected readonly isReset = computed(() => this.status() === true);

  protected readonly editing = signal(false);
  protected readonly currentPin = signal('');
  protected readonly otpCode = signal('');
  protected readonly verifyWithOtp = signal(false);
  protected readonly otpSent = signal(false);
  protected readonly sendingOtp = signal(false);
  // Shown only when the backend returns demoOtp (Development without an SMS gateway).
  protected readonly demoOtp = signal<string | null>(null);
  protected readonly pin = signal('');
  protected readonly confirm = signal('');
  protected readonly saving = signal(false);

  private readonly attempted = signal(false);
  private readonly verifyTouched = signal(false);
  private readonly pinTouched = signal(false);
  private readonly confirmTouched = signal(false);
  protected readonly serverError = signal<string | null>(null);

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
    return c !== p ? 'The two PINs do not match.' : null;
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
    this.editing.set(true);
  }

  protected cancel(): void {
    this.clear();
    this.editing.set(false);
  }

  protected toggleVerificationMethod(): void {
    const next = !this.verifyWithOtp();
    this.verifyWithOtp.set(next);
    this.currentPin.set('');
    this.otpCode.set('');
    this.otpSent.set(false);
    this.demoOtp.set(null);
    this.verifyTouched.set(false);
    this.serverError.set(null);
    if (next) {
      this.sendResetOtp();
    }
  }

  protected sendResetOtp(): void {
    if (this.sendingOtp()) return;
    this.sendingOtp.set(true);
    this.serverError.set(null);
    this.authApi
      .sendPinResetOtp()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.sendingOtp.set(false);
          if (res?.success === false) {
            this.serverError.set(res.message ?? 'Could not send verification OTP.');
            return;
          }
          this.otpSent.set(true);
          this.demoOtp.set(res?.demoOtp ?? null);
          this.notifications.info(res?.message ?? 'Verification OTP sent.');
        },
        error: err => {
          this.sendingOtp.set(false);
          this.serverError.set(err?.message ?? 'Failed to send verification OTP.');
        }
      });
  }

  protected onCurrentPinChange(value: string): void {
    this.currentPin.set(value);
    this.serverError.set(null);
    if (value.length === PIN_LENGTH || this.attempted()) {
      this.verifyTouched.set(true);
    }
  }

  protected onOtpChange(value: string): void {
    this.otpCode.set(value);
    this.serverError.set(null);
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
            this.serverError.set(res.message ?? 'The PIN could not be saved.');
            return;
          }
          this.pinStatus.record(this.auth.currentUser()?.ssoId, true);
          this.cancel();
          this.notifications.success(
            res?.message ?? (hadPin ? 'Your security PIN has been reset.' : 'Your security PIN has been set.'),
            hadPin ? 'PIN reset' : 'PIN set'
          );
        },
        error: err => {
          this.saving.set(false);
          this.serverError.set(err?.message ?? 'The PIN could not be saved. Please try again.');
        }
      });
  }

  private clear(): void {
    this.currentPin.set('');
    this.otpCode.set('');
    this.verifyWithOtp.set(false);
    this.otpSent.set(false);
    this.demoOtp.set(null);
    this.pin.set('');
    this.confirm.set('');
    this.attempted.set(false);
    this.verifyTouched.set(false);
    this.pinTouched.set(false);
    this.confirmTouched.set(false);
    this.serverError.set(null);
  }
}
