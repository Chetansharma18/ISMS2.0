import {
  ChangeDetectionStrategy,
  Component,
  signal
} from '@angular/core';
import { AppPopupComponent } from '../../../../shared/ui/popup/components/app-popup.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

export interface AnnouncementItem {
  id: string;
  date: string;
  title: string;
  text: string;
  priority: number;
  publishedAtIso: string;
  pdfUrl?: string;
  fileName?: string;
}

const APPROVED_ENGLISH_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'news-2026-08-28',
    date: '28 Aug 2026',
    publishedAtIso: '2026-08-28',
    priority: 1,
    title: 'Empanelment of Training Partners under MMKVY Scheme',
    text: 'EOI invited for Empanelment of Training Partners under Mukhya Mantri Kaushalya Vikas Yojana (MMKVY) Scheme.',
    pdfUrl: '/dummy.pdf',
    fileName: 'news-28-aug-2026.pdf'
  },
  {
    id: 'news-2026-06-12',
    date: '12 Jun 2026',
    publishedAtIso: '2026-06-12',
    priority: 2,
    title: 'Industry-Aligned Skill Training MoU',
    text: 'RSLDC signs MoU with Sector Skill Councils for industry-aligned certified skill training programs across Rajasthan.',
    pdfUrl: '/dummy.pdf',
    fileName: 'news-12-jun-2026.pdf'
  },
  {
    id: 'news-2026-05-04',
    date: '04 May 2026',
    publishedAtIso: '2026-05-04',
    priority: 3,
    title: 'FY 2026-27 Batch Allocations Approved',
    text: 'State Level Skill Development Review Committee approves new batch allocations for FY 2026-27.',
    pdfUrl: '/dummy.pdf',
    fileName: 'news-04-may-2026.pdf'
  }
];

@Component({
  selector: 'app-news-ticker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppPopupComponent, IconComponent],
  host: {
    class: 'block w-full'
  },
  template: `
    <div
      class="w-full bg-[#5E0832] text-white border-b border-[#7C0E44]/40 relative z-10 overflow-hidden"
      role="region"
      aria-label="Latest News Announcements"
    >
      <div class="max-w-360 mx-auto w-full h-[44px] sm:h-[46px] px-3 sm:px-6 lg:px-8 flex items-center gap-3 sm:gap-4">
        <!-- Fixed Left Label -->
        <div class="flex items-center shrink-0 z-10 bg-[#5E0832] pr-2">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#3D0521] border border-[#AA5E7A]/40 text-xs font-semibold tracking-wide text-white select-none">
            <span class="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" aria-hidden="true"></span>
            <span>Latest News</span>
          </span>
        </div>

        <!-- Continuous Sliding Announcements -->
        @if (announcements().length > 0) {
          <div class="ticker-viewport flex-1 min-w-0 overflow-hidden h-full flex items-center">
            <div class="ticker-track flex whitespace-nowrap items-center">
              @for (isDuplicate of [false, true]; track isDuplicate) {
                <div class="flex items-center" [attr.aria-hidden]="isDuplicate ? 'true' : null">
                  @for (item of announcements(); track item.id) {
                    <!-- ui-guard-allow: inline news link button -->
                    <button
                      type="button"
                      [attr.tabindex]="isDuplicate ? -1 : null"
                      (click)="openAnnouncementDetails(item)"
                      class="inline-flex items-center gap-2.5 text-white hover:text-[#FCD34D] transition-colors cursor-pointer bg-transparent border-0 p-0 shrink-0 focus:outline-none focus-visible:underline"
                    >
                      <span class="bg-[#3D0521] text-[#F59E0B] border border-[#AA5E7A]/40 font-semibold text-[11px] sm:text-[12px] px-2 py-0.5 rounded whitespace-nowrap tabular-nums">
                        {{ item.date }}
                      </span>
                      <span class="text-[13px] sm:text-[14px] font-normal text-white">
                        {{ item.text }}
                      </span>
                    </button>
                    <span class="text-white/30 mx-4 select-none shrink-0" aria-hidden="true">|</span>
                  }
                </div>
              }
            </div>
          </div>
        } @else {
          <p class="m-0 flex-1 text-[13px] sm:text-[14px] text-white/85 font-normal">
            No new announcements at present.
          </p>
        }
      </div>
    </div>

    <!-- Full Announcement Details Popup -->
    <app-popup
      [open]="!!selectedAnnouncement()"
      [title]="selectedAnnouncement()?.title || 'Official Announcement'"
      [description]="selectedAnnouncement() ? 'Published on ' + selectedAnnouncement()!.date : ''"
      mode="info"
      size="md"
      [closeOnBackdrop]="true"
      [primaryAction]="{ label: 'Close', variant: 'primary' }"
      [secondaryAction]="null"
      (primaryClick)="selectedAnnouncement.set(null)"
      (close)="selectedAnnouncement.set(null)"
    >
      @if (selectedAnnouncement(); as detail) {
        <div class="space-y-4">
          <p class="m-0 text-[14px] text-[#1F2937] leading-relaxed break-words">
            {{ detail.text }}
          </p>
          @if (detail.pdfUrl) {
            <div class="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-3 flex-wrap">
              <span class="text-xs text-[#64748B]">Official Circular / Notice</span>
              <a
                [href]="detail.pdfUrl"
                [download]="detail.fileName || 'announcement.pdf'"
                class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#7C0E44] hover:underline"
              >
                <app-icon name="download" size="sm" />
                <span>Download Notice PDF</span>
              </a>
            </div>
          }
        </div>
      }
    </app-popup>
  `,
  styles: [`
    @keyframes ticker-slide {
      0% { transform: translate3d(0, 0, 0); }
      100% { transform: translate3d(-50%, 0, 0); }
    }

    .ticker-track {
      display: inline-flex;
      width: max-content;
      animation: ticker-slide 40s linear infinite;
      will-change: transform;
    }

    .ticker-viewport:hover .ticker-track,
    .ticker-viewport:focus-within .ticker-track {
      animation-play-state: paused;
    }
  `]
})
export class NewsTickerComponent {
  readonly announcements = signal<AnnouncementItem[]>(
    [...APPROVED_ENGLISH_ANNOUNCEMENTS].sort(
      (a, b) => a.priority - b.priority || b.publishedAtIso.localeCompare(a.publishedAtIso)
    )
  );
  readonly selectedAnnouncement = signal<AnnouncementItem | null>(null);

  openAnnouncementDetails(item: AnnouncementItem): void {
    this.selectedAnnouncement.set(item);
  }
}
