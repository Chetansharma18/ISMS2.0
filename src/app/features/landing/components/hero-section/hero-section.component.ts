import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HeroTendersComponent } from '../hero-tenders/hero-tenders.component';

@Component({
  selector: 'app-hero-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HeroTendersComponent],
  host: {
    class: 'block w-full'
  },
  template: `
    <section class="relative w-full overflow-hidden flex items-center min-h-112 sm:min-h-120 lg:min-h-128">
      <!-- Authentic Panoramic Rajasthan Heritage Architecture Background -->
      <img
        src="/raj.png"
        alt=""
        aria-hidden="true"
        fetchpriority="high"
        decoding="async"
        class="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />

      <!-- Very light contrast overlay so the Rajasthan heritage image shines through -->
      <div
        class="absolute inset-0 bg-gradient-to-r from-[#520A2E]/20 via-[#520A2E]/10 to-transparent pointer-events-none"
        aria-hidden="true"
      ></div>

      <!-- Centered Inner Container (Max-Width ~1440px) -->
      <div class="max-w-360 mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-12 lg:py-14 relative">
        <div class="flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-12 xl:gap-14 w-full">
          <!-- LEFT COLUMN (~55% width on desktop) -->
          <div class="w-full lg:w-[55%] text-left flex flex-col justify-center">
            <h1 class="hero-title font-bold text-white tracking-tight leading-[1.16]">
              Integrated Scheme Management System
            </h1>

            <div class="w-11 h-[3.5px] bg-[#7C0E44] rounded-full my-4" aria-hidden="true"></div>

            <p class="hero-desc font-normal text-white/95 leading-[1.65]">
              A unified digital platform for the administration and monitoring of skill development schemes, training operations, assessments, certifications and employment outcomes across Rajasthan.
            </p>
          </div>

          <!-- RIGHT COLUMN (~45% width on desktop) -->
          <div class="w-full lg:w-[45%] flex justify-center lg:justify-end">
            <app-hero-tenders class="w-full"></app-hero-tenders>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .hero-title {
      font-family: var(--font-sans, 'Inter', sans-serif);
      font-size: 24px;
      max-width: 640px;
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.45);
    }
    @media (min-width: 480px) {
      .hero-title { font-size: 30px; }
    }
    @media (min-width: 640px) {
      .hero-title { font-size: 36px; }
    }
    @media (min-width: 1024px) {
      .hero-title { font-size: 42px; }
    }
    @media (min-width: 1280px) {
      .hero-title { font-size: 44px; }
    }

    .hero-desc {
      font-family: var(--font-sans, 'Inter', sans-serif);
      font-size: 15px;
      max-width: 600px;
      text-shadow: 0 1px 8px rgba(0, 0, 0, 0.45);
    }
    @media (min-width: 640px) {
      .hero-desc { font-size: 16px; }
    }
    @media (min-width: 1024px) {
      .hero-desc { font-size: 17px; }
    }
  `]
})
export class HeroSectionComponent {}
