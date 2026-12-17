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
<<<<<<< HEAD
    <section
      class="mobile-app-section border-b border-[#E2E5E9]"
      aria-labelledby="mobile-app-heading"
    >
      <div class="w-full max-w-360 mx-auto px-5 sm:px-8 xl:px-12 box-border">
        <!-- Official Section Heading -->
        <div class="mb-5 sm:mb-6">
          <h2 id="mobile-app-heading" class="mobile-app-section__heading font-sans">
            ISMS <span class="text-[#D66B20]">2.0</span> Mobile Application
          </h2>
          <div class="w-10 h-[3px] bg-[#D66B20] rounded-xs mt-2" aria-hidden="true"></div>
        </div>
=======
    <section class="relative w-full py-12 sm:py-16 md:py-20 xl:py-24 border-b border-[#E4E7F1] bg-white overflow-hidden" aria-labelledby="mobile-app-heading">
      <!-- Panoramic Rajasthan Landscape Heritage Background Layer -->
      <div class="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden">
        <img
          src="/service-background.png"
          alt="Rajasthan Heritage Landscape & Lake Palace"
          aria-hidden="true"
          class="w-full h-full object-cover object-bottom"
          loading="lazy"
          onerror="this.src='/Service%20background.png'"
        />
        <div class="absolute inset-0 bg-white/80 sm:bg-transparent sm:bg-linear-to-r sm:from-white/35 sm:via-white/72 sm:to-white/35"></div>
        <div class="absolute inset-x-0 bottom-0 h-32 bg-linear-to-b from-transparent via-white/80 to-white"></div>
      </div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

        <!-- Two-Column Layout (Desktop) / Logical Reading Order (Mobile) -->
        <div class="mobile-app-section__layout">
          <!-- Left Column: Mobile Application Preview -->
          <figure class="mobile-app-section__preview">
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

<<<<<<< HEAD
          <!-- Right Column: Tightly Grouped Official Content -->
          <div class="mobile-app-section__content">
            <div class="mobile-app-section__intro">
              <h3 class="font-sans text-[18px] font-semibold leading-[1.35] text-[#1F2937]">
                Mobile-Based Scheme Management
              </h3>

              <p class="mt-2.5 font-sans text-[15px] font-normal leading-[1.6] text-[#1F2937]">
                Access scheme information, training operations, biometric attendance,
                centre verification and grievance services through the ISMS mobile application.
              </p>
=======
          <!-- Column 2: Content Area -->
          <div class="w-full flex flex-col justify-center text-left order-2">
            <div class="mb-4 sm:mb-5">
              <h2 id="mobile-app-heading" class="font-sans text-[28px] sm:text-[32px] lg:text-[36px] font-bold leading-[1.2] text-[#0B2A6B] tracking-tight m-0">
                ISMS <span class="text-[#EA580C]">2.0</span> Mobile Application
              </h2>
              <div class="w-10.5 h-0.75 bg-[#EA580C] rounded-xs mt-2.5 mb-4" aria-hidden="true"></div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            </div>

            <div class="mobile-app-section__details">
              <ul class="mobile-app-section__services p-0 list-none" aria-label="Key Mobile Application Services">
                @for (service of services; track service.id) {
                  <li class="mobile-app-section__service">
                    <app-icon
                      [name]="service.icon"
                      size="sm"
                      [stroke]="1.8"
                      class="text-[#7C0E44] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span class="mobile-app-section__service-label font-sans text-[14.5px] font-medium leading-snug text-[#1F2937]">
                      {{ service.label }}
                    </span>
                  </li>
                }
              </ul>

<<<<<<< HEAD
              <div class="mobile-app-section__security">
                <app-icon
                  name="shield-check"
                  size="sm"
                  [stroke]="1.8"
                  class="text-[#7C0E44] shrink-0 mt-0.5"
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
                  <app-icon name="info-circle" size="sm" class="text-[#7C0E44] shrink-0 mt-0.5" aria-hidden="true" />
                  <span class="font-sans text-[13.5px] font-normal leading-snug text-[#4B5563]">
                    Access is available to authorized stakeholders through the existing approved mechanism.
                  </span>
                </div>
              } @else {
                <div class="mobile-app-section__notice" role="status" aria-live="polite">
                  <app-icon name="info-circle" size="sm" class="text-[#7C0E44] shrink-0 mt-0.5" aria-hidden="true" />
                  <span class="font-sans text-[13.5px] font-normal leading-snug text-[#4B5563]">
                    Mobile application access will be available shortly.
=======
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-3.5 mb-6 sm:mb-8 max-w-155">
              @for (feature of features; track feature.label) {
                <div class="flex items-center gap-3 bg-white/95 border border-[#E4E7F1] rounded-[10px] px-3.5 py-2.5 shadow-[0_2px_8px_rgba(11, 42, 107,0.04)]">
                  <div class="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-[#FDEEF4] flex items-center justify-center text-[#0B2A6B] shrink-0 font-bold text-[13px] font-sans">
                    @if (feature.icon) {
                      <app-icon [name]="feature.icon" size="lg" [stroke]="1.8" class="text-[#0B2A6B]" />
                    } @else {
                      {{ feature.badgeText }}
                    }
                  </div>
                  <span class="font-sans text-[14px] sm:text-[14.5px] font-semibold text-[#1A2240] leading-snug">
                    {{ feature.label }}
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                  </span>
                </div>
              }
            </div>
<<<<<<< HEAD
=======

            <div class="w-full max-w-155 bg-white/96 border border-[#E4E7F1] rounded-xl shadow-[0_8px_24px_rgba(11, 42, 107,0.06)] p-4 sm:p-5 lg:p-6 box-border">
              <div class="grid grid-cols-3 divide-x divide-[#E4E7F1] text-center">
                @for (stat of stats; track stat.label) {
                  <div class="px-1.5 sm:px-4 flex flex-col items-center justify-center">
                    <div class="font-sans text-[22px] sm:text-[32px] lg:text-[40px] font-bold text-[#0B2A6B] leading-none tabular-nums tracking-tight flex items-center justify-center gap-0.5 sm:gap-1">
                      <span>{{ stat.value }}</span>
                      @if (stat.star) {
                        <span class="text-[#EA580C] text-[16px] sm:text-[22px] lg:text-[26px] leading-none -mt-0.5" aria-hidden="true">★</span>
                      }
                    </div>
                    <div class="font-sans text-[11px] sm:text-[14px] lg:text-[15px] font-normal text-[#5F5268] mt-1.5 sm:mt-2">
                      {{ stat.label }}
                    </div>
                  </div>
                }
              </div>
            </div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
      background-color: #F8F6F2;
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
      color: #7C0E44;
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
      border: 1px solid #E3D9C5;
      border-radius: 6px;
      background: #FAF7F0;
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
