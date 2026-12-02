import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { PORTAL_CONFIG, type CandidateRegistrationStatus } from '../../../../core/config/app.config';
import { AuthService } from '../../../../core/auth/auth.service';
import { PopupService } from '../../../../shared/ui/popup/services/popup.service';
import type { PopupRef } from '../../../../shared/ui/popup/services/popup-ref';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import type { IconName } from '../../../../shared/components/icon/icons';

export interface CandidateServiceIndicator {
  id: string;
  title: string;
  icon: IconName;
}

export interface AspirantPortalConfig {
  enabled: boolean;
  registrationUrl: string;
}

export const CANDIDATE_SERVICE_INDICATORS: CandidateServiceIndicator[] = [
  { id: 'skill-training', title: 'Skill Training', icon: 'academic-cap' },
  { id: 'batch-enrollment', title: 'Batch Enrollment', icon: 'clipboard-check' },
  { id: 'certification', title: 'Certification', icon: 'badge-check' },
  { id: 'placement-support', title: 'Placement Support', icon: 'briefcase' }
];

export function isValidExternalPortalUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || (!environment.production && parsed.protocol === 'http:');
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-aspirants-registration-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent],
  host: {
    class: 'block w-full bg-white'
  },
  template: `
    <section
      class="aspirant-section border-b border-[#E2E5E9]"
      aria-labelledby="aspirant-registration-heading"
    >
      <div class="w-full max-w-360 mx-auto px-5 sm:px-8 xl:px-12 box-border">
        <!-- Official Section Heading -->
        <div class="mb-5">
          <h2
            id="aspirant-registration-heading"
            class="m-0 font-sans text-[24px] sm:text-[28px] font-bold leading-[1.2] text-[#7C0E44] tracking-tight"
          >
            Aspirant Registration
          </h2>
          <div class="w-10 h-[3px] bg-[#D66B20] rounded-xs mt-2" aria-hidden="true"></div>
        </div>

        <!-- Two-Column Visual Layout: Photo Left, Minimal Info Right -->
        <div class="aspirant-section__layout">
          <div class="min-w-0">
            <img
              src="/center-photos/practical-training.jpg"
              alt="Candidates participating in practical vocational skill training at an RSLDC Skill Development Centre"
              loading="lazy"
              decoding="async"
              onerror="this.src='/center-photos/computer-lab.jpg'"
              class="aspirant-section__image"
            />
          </div>

          <div class="aspirant-section__content">
            <h3 class="m-0 font-sans text-[20px] sm:text-[22px] font-semibold leading-[1.3] text-[#1F2937]">
              Skill Development &amp; Training
            </h3>

            <p class="m-0 font-sans text-[15px] font-normal leading-[1.6] text-[#475569]">
              Candidates seeking skill development and training under RSLDC schemes can register through the dedicated Aspirant Registration Portal.
            </p>

            @if (isExternalPortalActive()) {
              <div class="pt-1 flex flex-col items-start gap-2.5">
                <button
                  appButton
                  variant="primary"
                  size="md"
                  type="button"
                  class="min-h-[44px] px-4 sm:px-5 rounded-[6px] w-full sm:w-auto justify-center"
                  (click)="onPortalRedirectClick()"
                >
                  <app-icon name="user" size="sm" aria-hidden="true" />
                  <span>Aspirant Registration</span>
                  <app-icon name="external-link" size="xs" aria-hidden="true" />
                </button>

                <p class="m-0 flex items-center gap-1.5 font-sans text-[13px] font-normal leading-snug text-[#64748B]">
                  <app-icon name="info-circle" size="xs" class="text-[#7C0E44] shrink-0" aria-hidden="true" />
                  <span>You will be redirected to the dedicated Aspirant Registration Portal.</span>
                </p>
              </div>
            } @else if (registrationStatus() === 'available') {
              <div class="pt-1">
                <button
                  appButton
                  variant="primary"
                  size="md"
                  type="button"
                  (click)="onRegisterClick()"
                >
                  <app-icon name="user" size="sm" aria-hidden="true" />
                  <span>Aspirant Registration</span>
                </button>
              </div>
            } @else if (registrationStatus() === 'suspended') {
              <div
                class="aspirant-section__notice"
                role="status"
                aria-live="polite"
              >
                <div class="flex items-start gap-2.5">
                  <app-icon name="info-circle" size="sm" class="text-[#7C0E44] shrink-0 mt-0.5" aria-hidden="true" />
                  <div class="min-w-0">
                    <div class="text-[14px] font-semibold text-[#1F2937] leading-snug">
                      Registration Temporarily Unavailable
                    </div>
                    <p class="m-0 mt-1 text-[13.5px] font-normal text-[#64748B] leading-snug">
                      Online registration is temporarily paused. Please check back later.
                    </p>
                  </div>
                </div>
              </div>
            } @else {
              <div
                class="aspirant-section__notice"
                role="status"
                aria-live="polite"
              >
                <div class="flex items-start gap-2.5">
                  <app-icon name="info-circle" size="sm" class="text-[#7C0E44] shrink-0 mt-0.5" aria-hidden="true" />
                  <div class="min-w-0">
                    <div class="text-[14px] font-semibold text-[#1F2937] leading-snug">
                      Registration Opening Soon
                    </div>
                    <p class="m-0 mt-1 text-[13.5px] font-normal text-[#64748B] leading-snug">
                      Online registration is not yet open.
                    </p>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Compact 4-Item Service Strip -->
        <div class="aspirant-section__services" aria-label="Planned Candidate Services">
          @for (service of services; track service.id) {
            <div class="aspirant-section__service">
              <app-icon
                [name]="service.icon"
                size="lg"
                [stroke]="1.8"
                class="text-[#7C0E44] shrink-0"
                aria-hidden="true"
              />
              <span class="font-sans text-[14px] font-semibold text-[#1F2937] leading-snug">
                {{ service.title }}
              </span>
            </div>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    .aspirant-section {
      background: #FFFFFF;
      padding-block: clamp(20px, 3vw, 40px);
    }

    .aspirant-section__layout {
      display: grid;
      grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
      align-items: center;
      gap: clamp(20px, 3vw, 40px);
    }

    .aspirant-section__image {
      display: block;
      width: 100%;
      max-height: 310px;
      aspect-ratio: 16 / 10;
      object-fit: cover;
      border-radius: 6px;
      border: 1px solid #E2E5E9;
    }

    .aspirant-section__content {
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }

    .aspirant-section__notice {
      padding: 14px 16px;
      border: 1px solid #E3D9C5;
      border-radius: 6px;
      background: #FAF7F0;
    }

    .aspirant-section__services {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 16px;
      margin-top: 24px;
      padding-block: 18px;
      border-top: 1px solid #E5E7EB;
    }

    .aspirant-section__service {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      gap: 8px;
      text-align: center;
      min-width: 0;
    }

    @media (max-width: 900px) {
      .aspirant-section__layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 600px) {
      .aspirant-section__services {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 20px 12px;
      }
    }
  `]
})
export class AspirantsRegistrationSectionComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly popup = inject(PopupService);

  readonly aspirantPortal = signal<AspirantPortalConfig>(environment.aspirantPortal);
  readonly isExternalPortalActive = computed(() => {
    const cfg = this.aspirantPortal();
    return cfg.enabled && isValidExternalPortalUrl(cfg.registrationUrl);
  });

  readonly registrationStatus = signal<CandidateRegistrationStatus>(
    PORTAL_CONFIG.candidateRegistrationStatus
  );
  readonly services: CandidateServiceIndicator[] = CANDIDATE_SERVICE_INDICATORS;

  onPortalRedirectClick(): void {
    const cfg = this.aspirantPortal();
    if (!cfg.enabled || !isValidExternalPortalUrl(cfg.registrationUrl)) return;

    const targetUrl = cfg.registrationUrl.trim();
    const ref: PopupRef<unknown> = this.popup.open({
      title: 'Aspirant Registration Portal',
      message:
        'You are being redirected to the dedicated Aspirant Registration Portal for candidate registration and skill development services.',
      mode: 'info',
      size: 'sm',
      closeOnBackdrop: false,
      secondaryAction: {
        label: 'Cancel',
        variant: 'secondary',
        handler: (): void => ref.close({ action: 'secondary' })
      },
      primaryAction: {
        label: 'Continue',
        variant: 'primary',
        handler: (): void => {
          ref.close({ action: 'primary' });
          this.openExternalPortal(targetUrl);
        }
      }
    });
  }

  protected openExternalPortal(url: string): void {
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  onRegisterClick(): void {
    if (this.registrationStatus() !== 'available') return;

    if (!this.auth.currentUser()) {
      const ref: PopupRef<unknown> = this.popup.open({
        title: 'SSO Login Required',
        message: 'To register as a candidate and access skill development services, please sign in using your Rajasthan SSO ID.',
        mode: 'info',
        size: 'sm',
        closeOnBackdrop: false,
        secondaryAction: {
          label: 'Cancel',
          variant: 'secondary',
          handler: (): void => ref.close({ action: 'secondary' })
        },
        primaryAction: {
          label: 'Login with SSO',
          variant: 'primary',
          handler: (): void => {
            ref.close({ action: 'primary' });
            this.auth.triggerSsoRedirect();
          }
        }
      });
      return;
    }

    void this.router.navigate(['/training-calendar']);
  }
}
