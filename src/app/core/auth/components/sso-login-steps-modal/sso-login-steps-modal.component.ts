import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import type { FilterTab } from '../../../../shared/components/filter-tabs/filter-tabs.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import type { IconName } from '../../../../shared/components/icon/icons';
import { LoaderComponent } from '../../../../shared/components/loader/loader.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { OtpInputComponent } from '../../../../shared/components/otp-input/otp-input.component';
import type { TwoStepMethod } from '../../auth-api.models';
import { SsoLoginFlowService } from '../../sso-login-flow.service';
import { humanizeRoleName } from '../../sso-session.util';
import { PIN_LENGTH, isPinNotSetMessage, pinError } from '../../security-pin.util';

const OTP_LENGTH = 6;

const METHOD_LABELS: Record<TwoStepMethod, string> = { OTP: 'Mobile OTP', PIN: 'Security PIN' };

const ROLE_ICONS: Record<string, IconName> = {
  superadmin: 'shield-cog',
  admin: 'shield-user',
  deptadmin: 'shield-user',
  departmentuser: 'shield-user',
  tp: 'school',
  trainingpartner: 'school',
  aspirant: 'graduation-cap',
  committee: 'users-committee',
  committeemember: 'users-committee',
  approver: 'badge-check',
  schemeoic: 'badge-check',
  auditor: 'badge-check',
  user: 'circle-user-round'
};

export interface RoleSelectionLayout {
  widthOverride: string;
  columns: 1 | 2 | 3 | 4;
  gridClass: string;
}

/**
 * Picks a horizontal-proportioned modal width and responsive grid columns from the number of roles
 * returned by the backend so the dialog stays landscape and text fits on a single line:
 * - 0 roles:    empty state (`max-w-[420px]`)
 * - 1 role:     1 centered tile (`max-w-[420px]`)
 * - 2 or 4:     2 columns (`max-w-[440px]`, e.g. 4 roles -> 2 rows x 2 cols)
 * - 3, 5-6:     3 columns on sm+ (`max-w-[540px]`, e.g. 3 roles -> 1x3, 6 roles -> 2x3)
 * - 7+ roles:   4 columns on md+ (`max-w-[680px]`, scrolls cleanly within 90vh)
 */
export function roleSelectionLayout(roleCount: number): RoleSelectionLayout {
  if (roleCount <= 0) {
    return { widthOverride: 'max-w-[420px]', columns: 1, gridClass: 'grid-cols-1' };
  }
  if (roleCount === 1) {
    return { widthOverride: 'max-w-[420px]', columns: 1, gridClass: 'grid-cols-1 max-w-[190px] mx-auto' };
  }
  if (roleCount === 2 || roleCount === 4) {
    return { widthOverride: 'max-w-[440px]', columns: 2, gridClass: 'grid-cols-2' };
  }
  if (roleCount <= 6) {
    return { widthOverride: 'max-w-[540px]', columns: 3, gridClass: 'grid-cols-2 sm:grid-cols-3' };
  }
  return { widthOverride: 'max-w-[680px]', columns: 4, gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4' };
}

/** The sign-in steps after the return from RajSSO: waiting, role choice and second-factor check. */
@Component({
  selector: 'app-sso-login-steps-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent, LoaderComponent, ModalComponent, OtpInputComponent],
  template: `
    @switch (flow.step()) {
      @case ('verifying') {
        <app-loader activity="session-initialization" message="Verifying your SSO sign-in..." />
      }
      @case ('switching') {
        <app-loader activity="role-switch" [message]="switchingText()" />
      }
      @case ('finishing') {
        <app-loader activity="login-initialization" message="Loading your account..." />
      }
      @case ('select-role') {
        <app-modal
          title="Choose a role"
          subtitle="Select a role to continue to your workspace."
          [widthOverride]="roleLayout().widthOverride"
          [scrollBody]="true"
          [closeOnBackdrop]="false"
          (close)="flow.cancel()"
        >
          <div class="grid gap-2.5" [class]="roleLayout().gridClass" role="group" aria-label="Your roles">
            @for (role of flow.roles(); track role.id) {
              @let isChosen = flow.busy() && chosenRoleId() === role.id;
              <button
                type="button"
                class="group flex w-full min-h-[54px] items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25 disabled:pointer-events-none disabled:opacity-60 cursor-pointer"
                [class.border-[#7B1049]]="isChosen"
                [class.bg-[#FBF3F7]]="isChosen"
                [class.border-[#E2E4E8]]="!isChosen"
                [class.bg-white]="!isChosen"
                [class.hover:border-[#7B1049]]="!isChosen"
                [class.hover:bg-[#FBF3F7]/60]="!isChosen"
                [attr.title]="roleLabel(role.name)"
                [attr.aria-busy]="isChosen ? 'true' : null"
                [disabled]="flow.busy()"
                (click)="chooseRole(role.id)"
              >
                <span
                  class="min-w-0 truncate text-[14px] font-medium leading-5 transition-colors"
                  [class.text-[#7B1049]]="isChosen"
                  [class.text-[#20242C]]="!isChosen"
                  [class.group-hover:text-[#7B1049]]="!isChosen"
                >
                  {{ roleLabel(role.name) }}
                </span>
                @if (isChosen) {
                  <span class="app-loader app-loader--inline shrink-0" aria-hidden="true">
                    <span class="minimal-orbit"></span>
                  </span>
                } @else {
                  <app-icon
                    name="chevron-right"
                    size="sm"
                    class="shrink-0 text-[#98A2B3] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#7B1049]"
                  />
                }
              </button>
            } @empty {
              <p class="text-[13.5px] text-[#667085]">No role is available for this account.</p>
            }
          </div>
          @if (flow.error()) {
            <p class="mt-3 text-[13px] font-medium text-[#B42318]" role="alert">{{ flow.error() }}</p>
          }
          @if (flow.roles().length > 1) {
            <p class="mt-4 mb-0 text-[12.5px] text-[#667085]">
              Switch roles anytime from your profile.
            </p>
          }
        </app-modal>
      }
      @case ('two-step') {
        <app-modal
          title="Verify your identity"
          [subtitle]="twoStepSubtitle()"
          widthOverride="max-w-[460px]"
          [closeOnBackdrop]="false"
          [showClose]="false"
          (close)="flow.cancel()"
        >
          <div class="flex flex-col gap-4 font-sans">
            @if (methodTabs().length > 1) {
              <!-- Compact segmented control -->
              <div class="grid grid-cols-2 gap-1 rounded-[10px] bg-[#F2F4F7] p-1" role="tablist" aria-label="Verification method">
                @for (option of methodTabs(); track option.id) {
                  @let activeTab = method() === option.id;
                  <button
                    type="button"
                    role="tab"
                    [attr.aria-selected]="activeTab"
                    class="min-h-[38px] rounded-[8px] px-3 py-1.5 text-[13px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B1049]/25"
                    [class.bg-white]="activeTab"
                    [class.text-[#7B1049]]="activeTab"
                    [class.font-semibold]="activeTab"
                    [class.shadow-xs]="activeTab"
                    [class.text-[#667085]]="!activeTab"
                    [class.hover:text-[#20242C]]="!activeTab"
                    [class.font-medium]="!activeTab"
                    (click)="method.set(option.id)"
                  >
                    {{ option.label }}
                  </button>
                }
              </div>
            }

            @if (method() === 'OTP') {
              @if (flow.resettingPin()) {
                <div class="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[12.5px] leading-5 text-sky-900" role="status">
                  Verify with OTP to sign in, then set a new PIN from your profile.
                </div>
              }
              @if (!flow.otpSent()) {
                <p class="text-[13.5px] text-[#667085] leading-5">
                  We will send a {{ otpLength }}-digit verification code to
                  <span class="masked-destination font-medium text-[#20242C]">{{ flow.otpDestination() || 'your registered mobile number' }}</span>.
                </p>
              } @else {
                <div class="flex flex-col gap-3">
                  <p class="text-[13.5px] text-[#667085] text-center leading-5">
                    Enter the {{ otpLength }}-digit code sent to
                    <span class="masked-destination font-medium text-[#20242C]">{{ flow.otpDestination() || 'your registered mobile number' }}</span>
                  </p>

                  @if (flow.otpCodeHint(); as otp) {
                    <div class="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs">
                      <div class="flex items-center gap-2 text-emerald-900">
                        <span class="font-medium">OTP:</span>
                        <span class="tabular-nums text-sm font-bold tracking-widest text-emerald-800 select-all">{{ otp }}</span>
                      </div>
                      <button
                        appButton
                        variant="outline"
                        size="xs"
                        type="button"
                        (click)="code.set(otp)"
                      >
                        Fill OTP
                      </button>
                    </div>
                  }

                  <div class="pt-1 flex justify-center">
                    <app-otp-input [length]="otpLength" [(value)]="code" [invalid]="!!flow.error()" (completed)="submit()" />
                  </div>

                  <div class="flex items-center justify-center">
                    <button
                      type="button"
                      class="text-[12.5px] font-medium text-[#7B1049] hover:text-[#650C3C] disabled:opacity-50 cursor-pointer"
                      [disabled]="flow.busy()"
                      (click)="flow.sendOtp()"
                    >
                      Resend OTP
                    </button>
                  </div>
                </div>
              }
            } @else if (pinSetup()) {
              <!-- No PIN yet and the backend sent a setup token: set the PIN here, then sign in with it -->
              <p class="text-[13px] text-[#667085] leading-5">
                Choose a {{ pinLength }}-digit security PIN to use for future sign-ins.
              </p>
              <div class="grid gap-4 sm:grid-cols-2">
                <div class="flex flex-col gap-1.5">
                  <span class="text-[13px] font-medium text-[#344054]">New PIN</span>
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    [revealed]="showPin()"
                    label="New PIN"
                    [invalid]="setupAttempted() && !!setupError()"
                    [(value)]="code"
                  />
                </div>
                <div class="flex flex-col gap-1.5">
                  <span class="text-[13px] font-medium text-[#344054]">Confirm PIN</span>
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    [revealed]="showPin()"
                    label="Confirm PIN"
                    [autofocus]="false"
                    [invalid]="setupAttempted() && !!setupError()"
                    [(value)]="confirmCode"
                    (completed)="setUpPin()"
                  />
                </div>
              </div>
              <div class="flex items-center justify-start">
                <button
                  type="button"
                  class="text-[12.5px] font-medium text-[#667085] hover:text-[#20242C] cursor-pointer"
                  (click)="showPin.set(!showPin())"
                >
                  {{ showPin() ? 'Hide PIN' : 'Show PIN' }}
                </button>
              </div>
              @if (setupAttempted() && setupError()) {
                <p class="text-[13px] font-medium text-[#B42318]" role="alert">
                  {{ setupError() }}
                </p>
              }
            } @else if (pinMissing()) {
              <!-- No PIN yet, and the backend does not allow setting one before sign-in (another method is set up) -->
              <div class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] leading-5 text-amber-900" role="alert">
                You have not set a security PIN yet.
                @if (otpAllowed()) {
                  Sign in with Mobile OTP now, then set your PIN under Profile &gt; Security PIN.
                } @else {
                  Your role allows PIN sign-in only. Ask the administrator to set up your PIN.
                }
              </div>
              @if (otpAllowed()) {
                <button appButton variant="outline" size="sm" type="button" (click)="method.set('OTP')">Use Mobile OTP</button>
              }
            } @else {
              <div class="flex flex-col items-center gap-3">
                <p class="text-[13px] font-medium text-[#344054] text-center">
                  Enter your {{ pinLength }}-digit security PIN
                </p>
                <div class="w-full max-w-[260px]">
                  <app-otp-input
                    [length]="pinLength"
                    masked
                    [revealed]="showPin()"
                    label="Security PIN"
                    [invalid]="!!flow.error()"
                    [(value)]="code"
                    (completed)="submit()"
                  />
                </div>
                <div class="flex w-full max-w-[260px] items-center justify-between gap-3">
                  <button
                    type="button"
                    class="text-[12.5px] font-medium text-[#667085] hover:text-[#20242C] cursor-pointer"
                    (click)="showPin.set(!showPin())"
                  >
                    {{ showPin() ? 'Hide PIN' : 'Show PIN' }}
                  </button>
                  <button
                    type="button"
                    class="text-[12.5px] font-medium text-[#7B1049] hover:text-[#650C3C] cursor-pointer"
                    (click)="forgotPin()"
                  >
                    Forgot PIN?
                  </button>
                </div>
                @if (forgotBlocked()) {
                  <p class="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] leading-5 text-amber-900" role="alert">
                    Your role allows PIN sign-in only, so the PIN cannot be reset here. Ask the administrator to reset your PIN.
                  </p>
                }
              </div>
            }

            @if (flow.error() && !pinMissing() && !(pinSetup() && setupAttempted() && setupError())) {
              <p class="text-center text-[13px] font-medium text-[#B42318]" role="alert">
                {{ flow.error() }}
              </p>
            }
          </div>

          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="flow.cancel()">
              Cancel
            </button>
            @if (method() === 'OTP') {
              @if (flow.otpSent()) {
                <button appButton type="button" [loading]="flow.busy()" [disabled]="!canSubmit()" (click)="submit()">Verify OTP</button>
              } @else {
                <button appButton type="button" [loading]="flow.busy()" [disabled]="flow.busy()" (click)="flow.sendOtp()">Continue</button>
              }
            } @else if (pinSetup()) {
              <button appButton type="button" [loading]="flow.busy()" [disabled]="flow.busy()" (click)="setUpPin()">Set PIN &amp; Continue</button>
            } @else if (!pinMissing()) {
              <button appButton type="button" [loading]="flow.busy()" [disabled]="!canSubmit()" (click)="submit()">Verify PIN</button>
            }
          </ng-container>
        </app-modal>
      }
    }
  `
})
export class SsoLoginStepsModalComponent {
  protected readonly flow = inject(SsoLoginFlowService);
  protected readonly otpLength = OTP_LENGTH;

  protected readonly method = signal<TwoStepMethod>('OTP');
  protected readonly code = signal('');
  protected readonly showPin = signal(false);

  protected readonly methodTabs = computed<FilterTab<TwoStepMethod>[]>(() =>
    this.flow.methods().map(id => ({ id, label: METHOD_LABELS[id] }))
  );

  protected readonly pinLength = PIN_LENGTH;
  protected readonly confirmCode = signal('');
  protected readonly setupAttempted = signal(false);
  protected readonly forgotBlocked = signal(false);

  protected readonly otpAllowed = computed(() => this.flow.methods().includes('OTP'));
  /** PIN chosen, no PIN yet, and the backend allows setting it now (setup token). */
  protected readonly pinSetup = computed(() => this.method() === 'PIN' && this.flow.canSetPinNow());
  /** PIN chosen, no PIN yet, and it cannot be set before sign-in (status says so, or the backend refused). */
  protected readonly pinMissing = computed(
    () =>
      this.method() === 'PIN' &&
      !this.flow.canSetPinNow() &&
      (this.flow.pinSet() === false || isPinNotSetMessage(this.flow.error()))
  );
  protected readonly setupError = computed(() => pinError(this.code().trim(), this.confirmCode().trim()));

  protected readonly canSubmit = computed(() => {
    if (this.flow.busy()) return false;
    const code = this.code().trim();
    return this.method() === 'OTP' ? code.length === OTP_LENGTH : code.length === PIN_LENGTH;
  });

  constructor() {
    // A new challenge starts on the method the user can use: PIN setup when the backend allows it, OTP when the PIN is
    // not set, otherwise the first allowed method.
    // Runs once per challenge (methods change); setting a PIN later must not switch the method under the user.
    effect(() => {
      const methods = this.flow.methods();
      untracked(() => {
        const canSetPin = this.flow.canSetPinNow();
        const pinSet = this.flow.pinSet();
        if (canSetPin) this.method.set('PIN');
        else if (pinSet === false && methods.includes('OTP')) this.method.set('OTP');
        else this.method.set(methods[0] ?? 'OTP');
        // A new challenge starts empty, even when the method stays the same (the dialog stays alive between
        // sign-in and role switches, so the last OTP / PIN would otherwise still be in the boxes).
        this.clearEntry();
      });
    });
    // A newly sent OTP (first send or "Resend OTP") replaces the old one: empty boxes.
    effect(() => {
      if (this.flow.otpSent()) untracked(() => this.clearEntry());
    });
    // Switching method clears what was typed, and the error, of the other one.
    effect(() => {
      const method = this.method();
      untracked(() => {
        // Back on the PIN tab: the user remembered the PIN, so leave the "Forgot PIN" path.
        if (method === 'PIN') this.flow.cancelForgotPin();
        this.clearEntry();
      });
    });
  }

  /** Empties the OTP / PIN boxes and the messages of the current entry. */
  private clearEntry(): void {
    this.code.set('');
    this.confirmCode.set('');
    this.showPin.set(false);
    this.setupAttempted.set(false);
    this.forgotBlocked.set(false);
    this.flow.error.set(null);
  }

  protected readonly switchingText = computed(() => {
    const target = this.flow.switchTargetName();
    return target ? `Switching to ${humanizeRoleName(target)}...` : 'Switching to the selected role...';
  });

  protected readonly twoStepSubtitle = computed(() => {
    const target = this.flow.switchTargetName();
    return target
      ? `Verify your identity to switch to the ${humanizeRoleName(target)} role.`
      : 'Complete two-factor authentication to securely access your workspace.';
  });

  /** Dynamic modal width and column count based on the backend role count. */
  protected readonly roleLayout = computed(() => roleSelectionLayout(this.flow.roles().length));

  /** The role the user clicked, so only its row shows the spinner. */
  protected readonly chosenRoleId = signal<number | null>(null);

  protected roleLabel(name: string): string {
    return humanizeRoleName(name);
  }

  protected roleIcon(name: string): IconName {
    const key = name.trim().toLowerCase().replace(/[\s_-]+/g, '');
    return ROLE_ICONS[key] ?? 'circle-user-round';
  }

  protected chooseRole(roleId: number): void {
    this.chosenRoleId.set(roleId);
    this.flow.chooseRole(roleId);
  }

  protected submit(): void {
    if (!this.canSubmit()) return;
    this.flow.verify(this.method(), this.code());
  }

  protected setUpPin(): void {
    this.setupAttempted.set(true);
    if (this.setupError() || this.flow.busy()) return;
    this.flow.setupPinAndSignIn(this.code());
  }

  /** Forgot PIN: switch to OTP (then the profile, to set a new PIN), or explain that only an administrator can help. */
  protected forgotPin(): void {
    if (this.flow.forgotPin()) {
      this.method.set('OTP');
    } else {
      this.forgotBlocked.set(true);
    }
  }
}
