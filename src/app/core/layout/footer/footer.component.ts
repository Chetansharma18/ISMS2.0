import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HELPLINE_GLOBAL } from '../../../shared/helpline-global';
import { PortalMetadataService } from '../../services/portal-metadata.service';
import { UserManualPdfService } from '../../services/user-manual-pdf.service';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import type { SolidIconName } from '../../../shared/components/icon/icons.solid';
import { EXTERNAL_LEGAL_URL } from '../sidebar/sidebar-nav.config';

interface PartnerBannerLink {
  href: string;
  title: string;
  ariaLabel: string;
  imgSrc: string;
  fallbackSrc?: string;
}

interface SocialMediaLink {
  href: string;
  label: string;
  icon: SolidIconName;
}

const PLACEHOLDER_SOCIAL_ORIGINS = new Set([
  'https://facebook.com',
  'https://www.facebook.com',
  'https://twitter.com',
  'https://www.twitter.com',
  'https://x.com',
  'https://youtube.com',
  'https://www.youtube.com',
  'https://linkedin.com',
  'https://www.linkedin.com',
  'https://instagram.com',
  'https://www.instagram.com'
]);

const CAROUSEL_SPEED_PX_PER_SEC = 30;
const CAROUSEL_STEP_PX = 214;

function isVerifiedSocialUrl(url: string | undefined): boolean {
  if (!url) return false;
  const normalized = url.trim().replace(/\/+$/, '').toLowerCase();
  return normalized.startsWith('https://') && !PLACEHOLDER_SOCIAL_ORIGINS.has(normalized);
}

@Component({
  selector: 'app-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterModule, IconComponent],
  host: {
    class: 'block w-full bg-[#1A020E]'
  },
  styles: [`
    .portal-footer {
      --footer-overlay-opacity: 0.70;
      position: relative;
      isolation: isolate;
      background-color: #2D0418;
      background-image:
        linear-gradient(
          rgba(45, 4, 24, var(--footer-overlay-opacity)),
          rgba(45, 4, 24, var(--footer-overlay-opacity))
        ),
        url('/footer-images/FOOTER%20BACKGROUND.png');
      background-position: center bottom;
      background-size: cover;
      background-repeat: no-repeat;
    }

    @media (max-width: 1024px) {
      .portal-footer {
        --footer-overlay-opacity: 0.76;
      }
    }

    @media (max-width: 600px) {
      .portal-footer {
        --footer-overlay-opacity: 0.80;
      }
    }

    .footer-carousel-shell {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .footer-carousel-viewport {
      flex: 1;
      min-width: 0;
      overflow: hidden;
    }

    .footer-carousel-track {
      display: flex;
      align-items: center;
      gap: 18px;
      width: max-content;
      will-change: transform;
    }

    .footer-partner-link {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 200px;
      height: 80px;
      padding: 10px 14px;
      border-radius: 6px;
      background-color: #FFFFFF;
      border: 1px solid rgba(255, 255, 255, 0.25);
      flex-shrink: 0;
      box-sizing: border-box;
      transition: border-color 150ms ease;
    }

    .footer-partner-link:hover {
      border-color: #F59E0B;
    }

    .footer-partner-logo {
      display: block;
      max-width: 100%;
      max-height: 58px;
      width: auto;
      height: auto;
      object-fit: contain;
    }

    .footer-carousel-nav {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 38px;
      height: 38px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background-color: rgba(26, 2, 14, 0.55);
      color: #FFFFFF;
      flex-shrink: 0;
      cursor: pointer;
      transition: border-color 150ms ease, color 150ms ease;
    }

    .footer-carousel-nav:hover {
      border-color: #F59E0B;
      color: #F59E0B;
    }

    .footer-pause-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
      padding: 6px 14px;
      border-radius: 9999px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background-color: rgba(26, 2, 14, 0.45);
      color: #E2E8F0;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: border-color 150ms ease, color 150ms ease;
    }

    .footer-pause-btn:hover {
      border-color: #F59E0B;
      color: #FFFFFF;
    }

    .footer-pause-glyph {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      border-radius: 9999px;
      background-color: #E2E8F0;
      position: relative;
      flex-shrink: 0;
    }

    .footer-pause-glyph::before,
    .footer-pause-glyph::after {
      content: '';
      width: 2px;
      height: 7px;
      background-color: #2D0418;
      border-radius: 1px;
    }

    .footer-pause-glyph::before {
      margin-right: 2px;
    }

    @media (max-width: 600px) {
      .footer-partner-link {
        width: 164px;
        height: 72px;
        padding: 8px 10px;
      }

      .footer-partner-logo {
        max-height: 52px;
      }

      .footer-carousel-nav {
        width: 34px;
        height: 34px;
      }
    }

    .footer-link,
    .footer-link:visited,
    .footer-contact,
    .footer-contact:visited {
      color: #E2E8F0;
      text-decoration: none;
    }

    .footer-link:hover,
    .footer-contact:hover {
      color: #F59E0B;
      text-decoration: underline;
    }
<<<<<<< HEAD

    .footer-link:focus-visible,
    .footer-contact:focus-visible,
    .footer-partner-link:focus-visible,
    .footer-manual-btn:focus-visible,
    .footer-social-btn:focus-visible,
    .footer-carousel-nav:focus-visible,
    .footer-pause-btn:focus-visible {
      outline: 2px solid #F59E0B;
      outline-offset: 2px;
=======
    .footer-social-btn {
      color: #081F52 !important;
      background-color: #ffffff !important;
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
    }

    .footer-social-btn {
      color: #5E0832;
      background-color: #FFFFFF;
    }

    .footer-social-btn:hover {
      color: #FFFFFF;
      background-color: #F59E0B;
    }
  `],
  template: `
    <footer
<<<<<<< HEAD
      class="portal-footer w-full font-sans text-slate-200 border-t border-[#7C0E44]/40 overflow-hidden"
=======
      class="relative w-full font-sans bg-[#2D0418] text-slate-200 border-t border-[#0B2A6B]/40 select-none overflow-hidden"
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
      aria-label="Portal Footer"
    >
      <div class="relative z-10 w-full">
        <!-- Section A: Other Important Links (Continuous Accessible Carousel) -->
        <section
          class="max-w-360 mx-auto px-5 sm:px-8 xl:px-12 py-6 sm:py-7 box-border"
          aria-labelledby="footer-other-links-heading"
        >
          <h2
            id="footer-other-links-heading"
            class="text-[20px] font-semibold text-white text-center font-sans mb-5"
          >
            Other Important Links
          </h2>

          <div
            class="footer-carousel-shell"
            role="region"
            aria-roledescription="carousel"
            aria-label="Other Important Government Links"
            (mouseenter)="onCarouselMouseEnter()"
            (mouseleave)="onCarouselMouseLeave()"
            (focusin)="onCarouselFocusIn()"
            (focusout)="onCarouselFocusOut($event)"
          >
            <button
              type="button"
              class="footer-carousel-nav"
              aria-label="Previous government links"
              (click)="stepCarousel(-1)"
            >
              <app-icon name="chevron-left" size="sm" [stroke]="2" aria-hidden="true" />
            </button>

            <div #carouselViewport class="footer-carousel-viewport">
              <div #carouselTrack class="footer-carousel-track">
                @for (isDuplicate of [false, true]; track isDuplicate) {
                  @for (item of partnerLinks; track item.href) {
                    <a
                      [href]="item.href"
                      target="_blank"
                      rel="noopener noreferrer"
                      [title]="item.title"
                      [attr.aria-label]="isDuplicate ? null : item.ariaLabel"
                      [attr.aria-hidden]="isDuplicate ? 'true' : null"
                      [attr.tabindex]="isDuplicate ? -1 : null"
                      class="footer-partner-link"
                    >
                      <img
                        [src]="item.imgSrc"
                        [alt]="isDuplicate ? '' : item.title"
                        class="footer-partner-logo"
                        loading="lazy"
                        (error)="onPartnerImgError($event, item.fallbackSrc)"
                      />
                    </a>
                  }
                }
              </div>
            </div>

<<<<<<< HEAD
            <button
              type="button"
              class="footer-carousel-nav"
              aria-label="Next government links"
              (click)="stepCarousel(1)"
            >
              <app-icon name="chevron-right" size="sm" [stroke]="2" aria-hidden="true" />
            </button>
          </div>

          <div class="flex justify-center mt-4">
            <button
              type="button"
              class="footer-pause-btn"
              [attr.aria-pressed]="isManuallyPaused()"
              (click)="toggleManualPause()"
            >
              @if (isManuallyPaused()) {
                <app-icon name="play-circle" size="sm" [stroke]="1.8" class="text-[#F59E0B]" aria-hidden="true" />
                <span>Resume scrolling</span>
              } @else {
                <span class="footer-pause-glyph" aria-hidden="true"></span>
                <span>Pause scrolling</span>
              }
            </button>
          </div>
        </section>

        <div class="w-full h-px bg-[#7C0E44]/40"></div>
=======
        <!-- Subtle Section Divider -->
        <div class="w-full h-px bg-[#0B2A6B]/40"></div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

        <!-- Section B: Main Footer Information (38% / 28% / 34% on Desktop) -->
        <div class="max-w-360 mx-auto px-5 sm:px-8 xl:px-12 py-7 sm:py-9 box-border">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[38fr_28fr_34fr] gap-8 lg:gap-10 items-start">
            <!-- Column 1: Government Identity -->
            <div class="flex flex-col items-start text-left sm:col-span-2 lg:col-span-1">
              <div class="flex items-center gap-3.5 mb-3.5">
                <img
                  src="/footer-images/emblem-white.png"
                  alt="Government of Rajasthan Emblem"
                  class="h-12 w-auto object-contain"
                  loading="lazy"
                  onerror="this.src='/Rajasthan-Sarkar.png'"
                />
                <img
                  src="/footer-images/rsldc-logo.png"
                  alt="RSLDC"
                  class="h-10 w-auto object-contain"
                  loading="lazy"
                  onerror="this.src='/rsldc-logo.png'"
                />
              </div>

              <div class="text-[26px] font-bold text-white tracking-tight leading-tight font-sans mb-1">
                ISMS <span class="text-[#F59E0B]">2.0</span>
              </div>

              <div class="text-[14px] font-semibold text-white mb-2 font-sans">
                Integrated Scheme Management System
              </div>

              <p class="text-[13px] sm:text-[14px] text-slate-300 leading-relaxed font-sans">
                Rajasthan Skill &amp; Livelihoods Development Corporation<br />
                Department of Skill, Employment and Entrepreneurship<br />
                Government of Rajasthan
              </p>
            </div>

            <!-- Column 2: Important Links -->
            <div class="flex flex-col items-start text-left">
              <h3 class="text-[16px] font-semibold text-white mb-3.5 sm:mb-4 font-sans">
                Important Links
              </h3>

              <ul class="flex flex-col items-start gap-2.5 sm:gap-3 list-none p-0">
                @for (link of externalPortalLinks; track link.label) {
                  <li>
                    <a
                      [href]="link.href"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="footer-link inline-flex items-center gap-1.5 text-[14px] font-normal font-sans"
                      [attr.aria-label]="link.ariaLabel"
                    >
                      <app-icon name="chevron-right" size="xs" [stroke]="2" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
                      <span>{{ link.label }}</span>
                    </a>
                  </li>
                }

<<<<<<< HEAD
                @for (legal of legalLinks; track legal.label) {
                  <li>
                    <a
                      [href]="externalLegalUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="footer-link inline-flex items-center gap-1.5 text-[14px] font-normal font-sans"
                      [attr.aria-label]="legal.ariaLabel"
                    >
                      <app-icon name="chevron-right" size="xs" [stroke]="2" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
                      <span>{{ legal.label }}</span>
                    </a>
                  </li>
                }

                <li>
                  <a
                    routerLink="/help-support"
                    class="footer-link inline-flex items-center gap-1.5 text-[14px] font-normal font-sans"
                    aria-label="View Help & Support"
                  >
                    <app-icon name="chevron-right" size="xs" [stroke]="2" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
                    <span>Help &amp; Support</span>
                  </a>
                </li>
              </ul>
=======
                <!-- Dynamic Visitor Counter & Last Updated -->
                <div class="flex flex-row flex-wrap items-center gap-4 mt-8 border-t border-[#0B2A6B]/40 pt-4 w-fit max-w-full">
                  <div class="flex items-center gap-1.5">
                    <span class="text-[0.8125rem] text-slate-400 font-sans">Total Visitors:</span>
                    <span class="text-[0.875rem] text-white font-bold font-sans tabular-nums">042,159</span>
                  </div>
                  <div class="w-1 h-1 rounded-full bg-[#D6246E]/60 hidden sm:block"></div>
                  <div class="flex items-center gap-1.5">
                    <span class="text-[0.8125rem] text-slate-400 font-sans">Last Updated:</span>
                    <span class="text-[0.875rem] text-white font-semibold font-sans">{{ lastUpdatedDate }}</span>
                  </div>
                </div>
              </div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            </div>

            <!-- Column 3: Help, Support & Resources -->
            <div class="flex flex-col items-start text-left">
              <h3 class="text-[16px] font-semibold text-white mb-3.5 sm:mb-4 font-sans">
                Help &amp; Support
              </h3>

              <div class="flex flex-col items-start gap-3 mb-5">
                @if (verifiedPhone) {
                  <a
                    [href]="'tel:' + verifiedPhone"
                    class="footer-contact inline-flex items-center gap-2.5 text-[14px] font-normal font-sans"
                    aria-label="Call ISMS Helpline"
                  >
                    <app-icon name="phone" size="sm" [stroke]="1.8" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
                    <span>{{ verifiedPhone }}</span>
                  </a>
                }

                @if (verifiedEmail) {
                  <a
                    [href]="'mailto:' + verifiedEmail"
                    class="footer-contact inline-flex items-start gap-2.5 text-[14px] font-normal font-sans"
                    aria-label="Email ISMS Support"
                  >
                    <app-icon name="mail" size="sm" [stroke]="1.8" class="text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
                    <span class="break-all sm:break-normal">{{ verifiedEmail }}</span>
                  </a>
                }

                <a
                  routerLink="/help-support"
                  class="footer-link inline-flex items-center gap-2.5 text-[14px] font-normal font-sans"
                  aria-label="Open Help and Support page"
                >
                  <app-icon name="info-circle" size="sm" [stroke]="1.8" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
                  <span>Support &amp; Helpline Directory</span>
                </a>
              </div>

              <!-- User Manual (PDF) Resource Link -->
              <button
                type="button"
                (click)="downloadUserManual()"
                [disabled]="isGeneratingManual()"
                class="footer-manual-btn inline-flex items-center gap-2.5 rounded-[6px] border border-white/25 bg-[#1A020E]/55 px-3.5 py-2.5 text-[14px] font-medium text-white hover:border-[#F59E0B] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                aria-label="Download ISMS 2.0 User Manual PDF"
              >
                <app-icon name="document" size="sm" [stroke]="1.8" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>{{ isGeneratingManual() ? 'Preparing User Manual...' : 'User Manual (PDF)' }}</span>
                <app-icon name="download" size="sm" [stroke]="1.8" class="text-slate-300 shrink-0" aria-hidden="true" />
              </button>

              @if (socialLinks.length > 0) {
                <div class="flex items-center gap-2.5 mt-5" aria-label="Official Social Media Links">
                  @for (social of socialLinks; track social.label) {
                    <a
                      [href]="social.href"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="footer-social-btn w-8 h-8 rounded-full flex items-center justify-center transition-colors"
                      [attr.aria-label]="social.label"
                    >
                      <app-icon [name]="social.icon" solid size="sm" aria-hidden="true" />
                    </a>
                  }
                </div>
              }
            </div>
          </div>
        </div>

<<<<<<< HEAD
        <!-- Section C: Dedicated Website Information Row -->
        <div class="border-t border-[#7C0E44]/40">
          <div class="max-w-360 mx-auto px-5 sm:px-8 xl:px-12 py-3 sm:py-3.5 box-border flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[13px] text-slate-300">
            <div class="inline-flex items-center gap-2">
              <app-icon name="users" size="sm" [stroke]="1.8" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>Total Visitors:</span>
              <span class="font-semibold text-white tabular-nums text-[13.5px]">
                @if (metadata.status() === 'loading') {
                  ...
                } @else {
                  {{ metadata.totalVisitors() ?? 'Not Available' }}
                }
              </span>
=======
        <!-- Tier 3: Bottom Copyright Bar -->
        <div class="border-t border-[#0B2A6B]/40 bg-[#1A020E]">
          <div class="max-w-360 mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div class="flex justify-center items-center">
              <div class="text-[0.8125rem] text-slate-400 text-center font-sans">
                &copy; 2026 Government of Rajasthan. All rights reserved (ISMS 2.0)
              </div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            </div>

            <div class="inline-flex items-center gap-2">
              <app-icon name="calendar" size="sm" [stroke]="1.8" class="text-[#F59E0B] shrink-0" aria-hidden="true" />
              <span>Last Updated:</span>
              <span class="font-semibold text-white text-[13.5px]">
                @if (metadata.status() === 'loading') {
                  ...
                } @else {
                  {{ metadata.lastUpdated() ?? 'Not Available' }}
                }
              </span>
            </div>
          </div>
        </div>

        <!-- Section D: Copyright Strip -->
        <div class="border-t border-[#7C0E44]/40 bg-[#1A020E]">
          <div class="max-w-360 mx-auto px-5 sm:px-8 xl:px-12 py-3 sm:py-3.5 box-border">
            <p class="text-[12px] sm:text-[13px] text-slate-300 text-center font-sans leading-relaxed">
              &copy; 2026 Government of Rajasthan. All rights reserved. | ISMS 2.0
            </p>
          </div>
        </div>
      </div>
    </footer>
  `
})
export class FooterComponent implements AfterViewInit, OnDestroy {
  private readonly userManualService = inject(UserManualPdfService);
  private readonly ngZone = inject(NgZone);
  private readonly platformId = inject(PLATFORM_ID);
  readonly metadata = inject(PortalMetadataService);

  @ViewChild('carouselViewport') carouselViewport?: ElementRef<HTMLElement>;
  @ViewChild('carouselTrack') carouselTrack?: ElementRef<HTMLElement>;

  readonly helplineGlobal = HELPLINE_GLOBAL;
  readonly externalLegalUrl = EXTERNAL_LEGAL_URL;
  readonly isGeneratingManual = signal(false);
  readonly isManuallyPaused = signal(false);

  // Omit dummy phone placeholders (e.g., 0141-xxxxxxx)
  readonly verifiedPhone: string | null =
    HELPLINE_GLOBAL.contacts.phone && !/x+/i.test(HELPLINE_GLOBAL.contacts.phone)
      ? HELPLINE_GLOBAL.contacts.phone
      : null;
  readonly verifiedEmail: string | null = HELPLINE_GLOBAL.contacts.email || null;

  protected readonly partnerLinks: readonly PartnerBannerLink[] = [
    {
      href: 'https://bis.gov.in/',
      title: 'BIS Care App',
      ariaLabel: 'Bureau of Indian Standards BIS Care App (opens in a new tab)',
      imgSrc: '/footer-images/bis-care.png',
      fallbackSrc: '/footer-images/bis.png'
    },
    {
      href: 'https://acb.rajasthan.gov.in/',
      title: 'Anti Corruption Bureau',
      ariaLabel: 'Anti Corruption Bureau Government of Rajasthan (opens in a new tab)',
      imgSrc: '/footer-images/acb.png'
    },
    {
      href: 'https://pledge.mygov.in/',
      title: 'Register for Pledge',
      ariaLabel: 'Register for Pledge MyGov Portal (opens in a new tab)',
      imgSrc: '/footer-images/pledge.jpeg'
    },
    {
      href: 'https://jansoochna.rajasthan.gov.in/',
      title: 'Jan Soochna Portal',
      ariaLabel: 'Jan Soochna Portal Government of Rajasthan (opens in a new tab)',
      imgSrc: '/footer-images/jansoochna.png'
    }
  ];

  protected readonly externalPortalLinks = [
    {
      label: 'Rajasthan Government',
      href: 'https://rajasthan.gov.in/',
      ariaLabel: 'Rajasthan Government Official Portal (opens in a new tab)'
    },
    {
      label: 'RSLDC',
      href: 'https://livelihoods.rajasthan.gov.in/',
      ariaLabel: 'RSLDC Official Portal (opens in a new tab)'
    }
  ] as const;

  protected readonly legalLinks = [
    { label: 'Privacy Policy', ariaLabel: 'View Privacy Policy (opens in a new tab)' },
    { label: 'Terms & Conditions', ariaLabel: 'View Terms & Conditions (opens in a new tab)' }
  ] as const;

  protected readonly socialLinks: readonly SocialMediaLink[] = (
    [
      { href: this.helplineGlobal.social.youtube, label: 'YouTube', icon: 'youtube' as const },
      { href: this.helplineGlobal.social.twitter, label: 'Twitter', icon: 'x-twitter' as const },
      { href: this.helplineGlobal.social.linkedin, label: 'LinkedIn', icon: 'linkedin' as const },
      { href: this.helplineGlobal.social.facebook, label: 'Facebook', icon: 'facebook' as const }
    ] satisfies SocialMediaLink[]
  ).filter((item) => isVerifiedSocialUrl(item.href));

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private offsetPx = 0;
  private loopWidthPx = 0;
  private isHovered = false;
  private isFocusWithin = false;
  private prefersReducedMotion = false;
  private resizeObserver?: ResizeObserver;
  private motionMediaQuery?: MediaQueryList;
  private motionChangeListener?: (event: MediaQueryListEvent) => void;

  constructor() {
    this.metadata.loadOnce();
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.measureLoopWidth();

    if (typeof window.matchMedia === 'function') {
      this.motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = this.motionMediaQuery.matches;
      if (this.prefersReducedMotion) {
        this.isManuallyPaused.set(true);
      }
      this.motionChangeListener = (event: MediaQueryListEvent) => {
        this.prefersReducedMotion = event.matches;
        if (event.matches) {
          this.isManuallyPaused.set(true);
        }
      };
      this.motionMediaQuery.addEventListener('change', this.motionChangeListener);
    }

    const track = this.carouselTrack?.nativeElement;
    if (track && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measureLoopWidth());
      this.resizeObserver.observe(track);
    }

    this.startAnimationLoop();
  }

  ngOnDestroy(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    if (this.motionMediaQuery && this.motionChangeListener) {
      this.motionMediaQuery.removeEventListener('change', this.motionChangeListener);
    }
  }

  toggleManualPause(): void {
    this.isManuallyPaused.update((paused) => !paused);
  }

  stepCarousel(direction: -1 | 1): void {
    this.measureLoopWidth();
    const loopWidth = this.loopWidthPx;
    if (loopWidth <= 0) return;

    this.offsetPx = (this.offsetPx + direction * CAROUSEL_STEP_PX) % loopWidth;
    if (this.offsetPx < 0) {
      this.offsetPx += loopWidth;
    }
    this.applyTrackTransform();
  }

  protected onCarouselMouseEnter(): void {
    this.isHovered = true;
  }

  protected onCarouselMouseLeave(): void {
    this.isHovered = false;
  }

  protected onCarouselFocusIn(): void {
    this.isFocusWithin = true;
  }

  protected onCarouselFocusOut(event: FocusEvent): void {
    const shell = event.currentTarget as HTMLElement | null;
    const nextTarget = event.relatedTarget as Node | null;
    if (!shell || !nextTarget || !shell.contains(nextTarget)) {
      this.isFocusWithin = false;
    }
  }

  protected onPartnerImgError(event: Event, fallbackSrc?: string): void {
    if (!fallbackSrc) return;
    const img = event.target as HTMLImageElement | null;
    if (img && !img.src.endsWith(fallbackSrc)) {
      img.src = fallbackSrc;
    }
  }

  async downloadUserManual(): Promise<void> {
    if (this.isGeneratingManual()) return;
    this.isGeneratingManual.set(true);
    try {
      await this.userManualService.generateUserManualPdf();
    } catch (err) {
      console.error('Failed to generate user manual PDF:', err);
    } finally {
      this.isGeneratingManual.set(false);
    }
  }

  private measureLoopWidth(): void {
    const track = this.carouselTrack?.nativeElement;
    if (!track) return;
    const totalWidth = track.scrollWidth;
    if (totalWidth > 0) {
      this.loopWidthPx = totalWidth / 2;
      if (this.offsetPx >= this.loopWidthPx) {
        this.offsetPx = this.offsetPx % this.loopWidthPx;
      }
      this.applyTrackTransform();
    }
  }

  private startAnimationLoop(): void {
    if (typeof requestAnimationFrame !== 'function') return;

    this.ngZone.runOutsideAngular(() => {
      const tick = (now: number) => {
        if (this.lastFrameTime === 0) {
          this.lastFrameTime = now;
        }
        const deltaSec = Math.min((now - this.lastFrameTime) / 1000, 0.1);
        this.lastFrameTime = now;

        const shouldScroll =
          !this.isManuallyPaused() &&
          !this.isHovered &&
          !this.isFocusWithin &&
          !this.prefersReducedMotion &&
          this.loopWidthPx > 0;

        if (shouldScroll) {
          this.offsetPx += CAROUSEL_SPEED_PX_PER_SEC * deltaSec;
          if (this.offsetPx >= this.loopWidthPx) {
            this.offsetPx -= this.loopWidthPx;
          }
          this.applyTrackTransform();
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }

  private applyTrackTransform(): void {
    const track = this.carouselTrack?.nativeElement;
    if (!track) return;
    track.style.transform = `translate3d(${-this.offsetPx}px, 0, 0)`;
  }
}
