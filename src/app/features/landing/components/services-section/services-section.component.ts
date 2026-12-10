import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { PORTAL_CONFIG, type MobileAppStatus } from '../../../../core/config/app.config';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import type { IconName } from '../../../../shared/components/icon/icons';

export interface MobileAppServiceItem {
  id: string;
  label: string;
  icon: IconName;
}

export const MOBILE_APP_SERVICES: MobileAppServiceItem[] = [
  { id: 'scheme-notifications', label: 'Scheme Notifications', icon: 'bell' },
  { id: 'biometric-attendance', label: 'Biometric Attendance', icon: 'identification' },
  { id: 'centre-verification', label: 'Training Centre Verification', icon: 'clipboard-check' },
  { id: 'grievance-redressal', label: 'Grievance Redressal', icon: 'chat-bubble' }
];

@Component({
  selector: 'app-services-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent],
  host: {
    class: 'block w-full'
  },
  template: `
    <section
      class="mobile-app-section border-b border-[#E2E5E9]"
      aria-labelledby="mobile-app-heading"
    >
      <div class="w-full max-w-360 mx-auto px-5 sm:px-8 xl:px-12 box-border">
        <!-- Official Section Heading -->
        <div class="mb-5 sm:mb-6">
          <h2 id="mobile-app-heading" class="mobile-app-section__heading m-0 font-sans">
            ISMS <span class="text-[#E11D74]">2.0</span> Mobile Application
          </h2>
          <div class="w-10 h-[3px] bg-[#E11D74] rounded-xs mt-2" aria-hidden="true"></div>
        </div>

        <!-- Two-Column Layout (Desktop) / Logical Reading Order (Mobile) -->
        <div class="mobile-app-section__layout">
          <!-- Left Column: Mobile Application Preview -->
          <figure class="mobile-app-section__preview m-0">
            <img
              src="/mobile-app-phone.png"
              alt="Illustrative preview of the ISMS 2.0 mobile application interface"
              width="220"
              height="400"
              loading="lazy"
              decoding="async"
              onerror="this.style.display='none'"
              class="mobile-app-section__image"
            />
            <figcaption class="m-0 font-sans text-[12px] font-normal leading-normal text-[#64748B] text-center">
              Illustrative mobile application preview
            </figcaption>
          </figure>

          <!-- Right Column: Tightly Grouped Official Content -->
          <div class="mobile-app-section__content">
            <div class="mobile-app-section__intro">
              <h3 class="m-0 font-sans text-[18px] font-semibold leading-[1.35] text-[#1F2937]">
                Mobile-Based Scheme Management
              </h3>

              <p class="m-0 mt-2.5 font-sans text-[15px] font-normal leading-[1.6] text-[#1F2937]">
                Access scheme information, training operations, biometric attendance,
                centre verification and grievance services through the ISMS mobile application.
              </p>
            </div>

            <div class="mobile-app-section__details">
              <ul class="mobile-app-section__services m-0 p-0 list-none" aria-label="Key Mobile Application Services">
                @for (service of services; track service.id) {
                  <li class="mobile-app-section__service">
                    <app-icon
                      [name]="service.icon"
                      size="sm"
                      [stroke]="1.8"
                      class="text-[#0B3D91] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span class="mobile-app-section__service-label font-sans text-[14.5px] font-medium leading-snug text-[#1F2937]">
                      {{ service.label }}
                    </span>
                  </li>
                }
              </ul>

              <div class="mobile-app-section__security">
                <app-icon
                  name="shield-check"
                  size="sm"
                  [stroke]="1.8"
                  class="text-[#0B3D91] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span class="font-sans text-[13px] font-normal leading-snug text-[#4B5563]">
                  Secure, role-based access for authorized stakeholders. Bilingual support (English &amp; Hindi).
                </span>
              </div>

              @if (appStatus() === 'available' && downloadUrl()) {
                <div>
                  <a
                    appButton
                    variant="primary"
                    size="md"
                    [href]="downloadUrl()!"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <app-icon name="download" size="sm" aria-hidden="true" />
                    <span>Download Mobile Application</span>
                  </a>
                </div>
              } @else if (appStatus() === 'restricted') {
                <div class="mobile-app-section__notice" role="status" aria-live="polite">
                  <app-icon name="info-circle" size="sm" class="text-[#0B3D91] shrink-0 mt-0.5" aria-hidden="true" />
                  <span class="font-sans text-[13.5px] font-normal leading-snug text-[#4B5563]">
                    Access is available to authorized stakeholders through the existing approved mechanism.
                  </span>
                </div>
              } @else {
                <div class="mobile-app-section__notice" role="status" aria-live="polite">
                  <app-icon name="info-circle" size="sm" class="text-[#0B3D91] shrink-0 mt-0.5" aria-hidden="true" />
                  <span class="font-sans text-[13.5px] font-normal leading-snug text-[#4B5563]">
                    Mobile application access will be available shortly.
                  </span>
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .mobile-app-section {
      --heritage-overlay-opacity: 0.60;
      position: relative;
      isolation: isolate;
      background-color: #F8FAFC;
      background-image:
        linear-gradient(
          rgba(255, 255, 255, var(--heritage-overlay-opacity)),
          rgba(255, 255, 255, var(--heritage-overlay-opacity))
        ),
        url('/service-background.png');
      background-position: center;
      background-size: cover;
      background-repeat: no-repeat;
      padding-block: clamp(24px, 3.5vw, 48px);
    }

    .mobile-app-section__heading {
      font-size: clamp(24px, 2.2vw, 30px);
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.015em;
      color: #0B3D91;
    }

    .mobile-app-section__layout {
      display: grid;
      grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
      align-items: center;
      gap: clamp(24px, 3vw, 48px);
    }

    .mobile-app-section__preview {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-width: 0;
    }

    .mobile-app-section__image {
      display: block;
      width: min(100%, 220px);
      height: auto;
      max-height: 420px;
      object-fit: contain;
    }

    .mobile-app-section__content {
      display: flex;
      flex-direction: column;
      gap: 20px;
      min-width: 0;
      max-width: 65ch;
    }

    .mobile-app-section__intro {
      min-width: 0;
    }

    .mobile-app-section__details {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }

    .mobile-app-section__services {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px 24px;
    }

    .mobile-app-section__service {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      min-width: 0;
    }

    .mobile-app-section__service-label {
      min-width: 0;
      overflow-wrap: break-word;
    }

    .mobile-app-section__security {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding-top: 12px;
      border-top: 1px solid #E5E7EB;
    }

    .mobile-app-section__notice {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 14px;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      background: #EEF4FF;
    }

    @media (max-width: 1024px) {
      .mobile-app-section {
        --heritage-overlay-opacity: 0.68;
      }
    }

    @media (max-width: 900px) {
      .mobile-app-section__layout {
        grid-template-columns: minmax(0, 1fr);
        gap: 20px;
      }

      .mobile-app-section__content {
        display: contents;
      }

      .mobile-app-section__intro {
        order: 1;
      }

      .mobile-app-section__preview {
        order: 2;
      }

      .mobile-app-section__details {
        order: 3;
      }
    }

    @media (max-width: 600px) {
      .mobile-app-section {
        --heritage-overlay-opacity: 0.75;
      }
    }

    @media (max-width: 480px) {
      .mobile-app-section {
        padding-block: 24px;
      }

      .mobile-app-section__image {
        width: min(100%, 180px);
        max-height: 340px;
      }

      .mobile-app-section__services {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `]
})
export class ServicesSectionComponent {
  readonly appStatus = signal<MobileAppStatus>(PORTAL_CONFIG.mobileAppStatus);
  readonly downloadUrl = signal<string | undefined>(PORTAL_CONFIG.mobileAppDownloadUrl);
  readonly services: MobileAppServiceItem[] = MOBILE_APP_SERVICES;
}
