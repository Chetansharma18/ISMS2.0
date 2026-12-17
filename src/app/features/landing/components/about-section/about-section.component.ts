import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import type { IconName } from '../../../../shared/components/icon/icons';

export interface AboutStakeholder {
  id: string;
  label: string;
  icon: IconName;
}

export interface SchemeLifecycleStage {
  id: string;
  label: string;
  icon: IconName;
}

export const ABOUT_STAKEHOLDERS: AboutStakeholder[] = [
  { id: 'govt-departments', label: 'Government Departments', icon: 'building' },
  { id: 'training-providers', label: 'Training Providers', icon: 'users-group' },
  { id: 'candidates', label: 'Candidates', icon: 'user' },
  { id: 'certification-agencies', label: 'Certification Agencies', icon: 'shield-check' }
];

export const SCHEME_LIFECYCLE_STAGES: SchemeLifecycleStage[] = [
  { id: 'scheme-configuration', label: 'Scheme Configuration', icon: 'settings' },
  { id: 'candidate-enrollment', label: 'Candidate Enrollment', icon: 'user' },
  { id: 'training-attendance', label: 'Training & Attendance', icon: 'academic-cap' },
  { id: 'monitoring-assessment', label: 'Monitoring & Assessment', icon: 'clipboard-check' },
  { id: 'skill-certification', label: 'Skill Certification', icon: 'badge-check' },
  { id: 'placement-disbursement', label: 'Placement & Disbursement', icon: 'briefcase' }
];

@Component({
  selector: 'app-about-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'block w-full bg-white'
  },
  template: `
<<<<<<< HEAD
    <section
      class="about-isms border-b border-[#E2E5E9]"
      aria-labelledby="about-isms-heading"
    >
      <div class="w-full max-w-360 mx-auto px-5 sm:px-8 xl:px-12 box-border">
        <!-- Official Section Heading -->
        <div class="mb-5 sm:mb-6">
          <h2 id="about-isms-heading" class="about-isms__heading font-sans">
            About ISMS <span class="text-[#D66B20]">2.0</span>
          </h2>
          <div class="w-10 h-[3px] bg-[#D66B20] rounded-xs mt-2" aria-hidden="true"></div>
        </div>
=======
    <section #sectionRef class="w-full bg-white py-9 sm:py-12 md:py-16 xl:py-20 border-b border-[#E4E7F1]" aria-labelledby="about-isms-heading">
      <div class="w-full max-w-360 mx-auto px-5 sm:px-8 xl:px-12 box-border">
        <div class="flex flex-col lg:grid lg:grid-cols-[55fr_45fr] items-center gap-6 md:gap-8 lg:gap-12 w-full">
          <!-- Left Column: About Content (~55% width) -->
          <div class="w-full flex flex-col justify-center text-left">
            <h2 id="about-isms-heading" class="font-sans text-[28px] sm:text-[32px] xl:text-[36px] font-bold leading-[1.2] text-[#0B2A6B] m-0 tracking-tight">
              About ISMS <span class="text-[#EA580C]">2.0</span>
            </h2>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

        <!-- Balanced Two-Column Layout (Desktop) / Logical Reading Order (Mobile) -->
        <div class="about-isms__layout">
          <!-- Official Platform Information -->
          <div class="about-isms__intro">
            <h3 class="font-sans text-[18px] font-semibold leading-[1.35] text-[#1F2937]">
              Integrated Scheme Management System
            </h3>

            <p class="mt-3 font-sans text-[15px] font-normal leading-[1.6] text-[#4B5563]">
              ISMS 2.0 is an integrated e-Governance platform of RSLDC for the planning,
              implementation, monitoring and administration of skill development schemes
              across Rajasthan.
            </p>

            <p class="mt-2.5 font-sans text-[15px] font-normal leading-[1.6] text-[#4B5563]">
              The system connects government departments, training providers, candidates
              and certification agencies through a unified digital platform, supporting
              transparent and accountable scheme management.
            </p>
          </div>

<<<<<<< HEAD
          <!-- Meaningful Skill Development Photograph (Unobstructed) -->
          <figure class="about-isms__media">
            <img
              src="/center-photos/computer-lab.jpg"
              alt="Candidates attending computer and technical skill training at a training centre"
              width="800"
              height="500"
              loading="lazy"
              decoding="async"
              onerror="this.src='/center-photos/center-building.jpg'"
              class="about-isms__image"
            />
            <figcaption class="m-0 mt-2 font-sans text-[12px] font-normal leading-normal text-[#64748B]">
              Skill development and training ecosystem
            </figcaption>
          </figure>

          <!-- Compact Integrated Stakeholder Indicators -->
          <div class="about-isms__stakeholders-block">
            <h3 class="mb-3 font-sans text-[15px] font-semibold leading-snug text-[#1F2937]">
              Integrated Stakeholders
            </h3>
=======
          <!-- Right Column: Auto-Playing Video Panel (~45% width, 16:9 Aspect Ratio, no overlay buttons) -->
          <div class="w-full flex items-center justify-center">
            <div class="w-full rounded-xl overflow-hidden bg-[#081F52] border border-[#E4E7F1] shadow-[0_4px_16px_rgba(11, 42, 107,0.08)] relative transform-[translateZ(0)] will-change-transform">
              <div class="relative w-full aspect-video bg-[#081F52] overflow-hidden flex items-center justify-center">
                <video
                  #videoRef
                  src="/video.mp4"
                  class="w-full h-full object-cover object-center transition-opacity duration-300 transform-[translateZ(0)]"
                  [class.opacity-0]="!isVideoLoaded()"
                  [class.opacity-100]="isVideoLoaded()"
                  [muted]="true"
                  playsinline
                  loop
                  muted
                  autoplay
                  preload="auto"
                  (loadeddata)="onVideoReady()"
                  (canplay)="onVideoReady()"
                  aria-label="ISMS 2.0 Skill Development Overview Video"
                ></video>

                @if (!isVideoLoaded()) {
                  <div class="absolute inset-0 bg-linear-to-br from-[#081F52] to-[#0B2A6B] flex flex-col items-center justify-center p-5 text-center z-5">
                    <div class="w-11 h-11 rounded-full bg-white/12 flex items-center justify-center mb-2.5 text-white">
                      <app-icon name="play-circle" size="lg" [stroke]="2" class="animate-pulse" />
                    </div>
                    <p class="text-[12px] font-semibold text-slate-100 uppercase tracking-wider m-0">RSLDC Skill Training in Action</p>
                  </div>
                }
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

            <ul class="about-isms__stakeholders p-0 list-none" aria-label="Integrated Stakeholders">
              @for (stakeholder of stakeholders; track stakeholder.id) {
                <li class="about-isms__stakeholder">
                  <app-icon
                    [name]="stakeholder.icon"
                    size="sm"
                    [stroke]="1.8"
                    class="text-[#7C0E44] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span class="font-sans text-[13.5px] sm:text-[14px] font-medium leading-snug text-[#1F2937]">
                    {{ stakeholder.label }}
                  </span>
                </li>
              }
            </ul>
          </div>
        </div>

        <!-- Integrated Scheme Management Lifecycle -->
        <div class="about-isms__lifecycle" aria-labelledby="about-lifecycle-heading">
          <h3
            id="about-lifecycle-heading"
            class="mb-5 font-sans text-[18px] sm:text-[20px] font-semibold leading-[1.35] text-[#1F2937]"
          >
            Integrated Scheme Management Lifecycle
          </h3>

          <ol class="about-isms__process-grid p-0 list-none">
            @for (stage of lifecycleStages; track stage.id; let isLast = $last) {
              <li class="about-isms__process-item" [class.about-isms__process-item--last]="isLast">
                <div class="about-isms__process-icon" aria-hidden="true">
                  <app-icon
                    [name]="stage.icon"
                    size="md"
                    [stroke]="1.8"
                    class="text-[#7C0E44]"
                  />
                </div>
                <span class="font-sans text-[13px] sm:text-[14px] font-medium leading-snug text-[#1F2937]">
                  {{ stage.label }}
                </span>
              </li>
            }
          </ol>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .about-isms {
      background: #FFFFFF;
      padding-block: clamp(24px, 3.5vw, 48px);
    }

    .about-isms__heading {
      font-size: clamp(24px, 2.2vw, 30px);
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.015em;
      color: #7C0E44;
    }

    .about-isms__layout {
      display: grid;
      grid-template-columns: minmax(0, 1.22fr) minmax(0, 1fr);
      grid-template-rows: auto auto;
      gap: 20px clamp(24px, 3vw, 40px);
      align-items: start;
    }

    .about-isms__intro {
      grid-column: 1;
      grid-row: 1;
      min-width: 0;
      max-width: 65ch;
    }

    .about-isms__stakeholders-block {
      grid-column: 1;
      grid-row: 2;
      min-width: 0;
      padding-top: 4px;
    }

    .about-isms__media {
      grid-column: 2;
      grid-row: 1 / span 2;
      min-width: 0;
    }

    .about-isms__image {
      display: block;
      width: 100%;
      max-height: 310px;
      aspect-ratio: 16 / 10;
      object-fit: cover;
      object-position: center;
      border-radius: 6px;
      border: 1px solid #E2E5E9;
      background-color: #F8F9FA;
    }

    .about-isms__stakeholders {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px 18px;
    }

    .about-isms__stakeholder {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      min-width: 0;
    }

    .about-isms__lifecycle {
      margin-top: clamp(24px, 3vw, 32px);
      padding-top: clamp(20px, 2.5vw, 28px);
      border-top: 1px solid #E5E7EB;
    }

    .about-isms__process-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 20px 16px;
    }

    .about-isms__process-item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      min-width: 0;
      text-align: center;
      overflow-wrap: break-word;
    }

    .about-isms__process-item:not(.about-isms__process-item--last)::after {
      content: '';
      position: absolute;
      top: 22px;
      left: calc(50% + 28px);
      width: calc(100% - 40px);
      height: 1px;
      background: #D1D5DB;
      pointer-events: none;
    }

    .about-isms__process-icon {
      position: relative;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border-radius: 9999px;
      background: #F6EBF0;
      border: 1px solid #EBD6DF;
      flex-shrink: 0;
    }

    @media (max-width: 1100px) {
      .about-isms__process-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px 16px;
      }

      .about-isms__process-item:not(.about-isms__process-item--last)::after {
        display: none;
      }
    }

    @media (max-width: 900px) {
      .about-isms__layout {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto;
        gap: 20px;
      }

      .about-isms__intro,
      .about-isms__media,
      .about-isms__stakeholders-block {
        grid-column: 1;
        grid-row: auto;
      }

      .about-isms__image {
        max-height: none;
      }
    }

    @media (max-width: 600px) {
      .about-isms__process-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 20px 12px;
      }
    }

    @media (max-width: 360px) {
      .about-isms__stakeholders {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 340px) {
      .about-isms__process-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `]
})
export class AboutSectionComponent {
  readonly stakeholders: AboutStakeholder[] = ABOUT_STAKEHOLDERS;
  readonly lifecycleStages: SchemeLifecycleStage[] = SCHEME_LIFECYCLE_STAGES;
}
