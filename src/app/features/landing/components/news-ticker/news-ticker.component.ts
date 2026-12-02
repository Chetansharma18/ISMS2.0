import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal
} from '@angular/core';
import { AppPopupComponent } from '../../../../shared/ui/popup/components/app-popup.component';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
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
  imports: [AppPopupComponent, ButtonComponent, IconComponent],
  host: {
    class: 'block w-full'
  },
  template: `
    <div
      class="w-full bg-[#5E0832] text-white border-b border-[#7C0E44]/40 relative z-10"
      role="region"
      aria-label="Latest News Announcements"
    >
      <div class="max-w-360 mx-auto w-full px-3 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <!-- Fixed Left Label -->
        <div class="flex items-center gap-2.5 shrink-0">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#3D0521] border border-[#AA5E7A]/40 text-xs font-semibold tracking-wide text-white select-none">
            <span class="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" aria-hidden="true"></span>
            <span>Latest News</span>
          </span>
        </div>

        <!-- Center Announcement -->
        @if (activeAnnouncement(); as item) {
          <div class="flex-1 min-w-0 flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4">
            <!-- ui-guard-allow: inline news announcement link button -->
            <button
              type="button"
              (click)="openAnnouncementDetails(item)"
              class="text-left text-[13px] sm:text-[14px] font-normal text-white hover:text-[#FCD34D] leading-snug transition-colors cursor-pointer bg-transparent border-0 p-0 focus:outline-none focus-visible:underline break-words [overflow-wrap:anywhere]"
              [attr.aria-label]="'Read announcement: ' + item.text"
            >
              {{ item.text }}
            </button>

            <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <span class="text-xs font-medium text-white/90 bg-[#3D0521]/80 border border-white/15 px-2.5 py-1 rounded whitespace-nowrap tabular-nums">
                {{ item.date }}
              </span>

              @if (announcements().length > 1) {
                <div class="inline-flex items-center gap-1" role="group" aria-label="Announcement navigation">
                  <button
                    appButton
                    variant="secondary"
                    size="xs"
                    type="button"
                    (click)="prev()"
                    aria-label="Previous announcement"
                    title="Previous announcement"
                  >
                    <app-icon name="chevron-left" size="xs" />
                    <span class="sr-only sm:not-sr-only">Previous</span>
                  </button>
                  <button
                    appButton
                    variant="secondary"
                    size="xs"
                    type="button"
                    (click)="next()"
                    aria-label="Next announcement"
                    title="Next announcement"
                  >
                    <span class="sr-only sm:not-sr-only">Next</span>
                    <app-icon name="chevron-right" size="xs" />
                  </button>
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
  `
})
export class NewsTickerComponent {
  readonly announcements = signal<AnnouncementItem[]>(
    [...APPROVED_ENGLISH_ANNOUNCEMENTS].sort(
      (a, b) => a.priority - b.priority || b.publishedAtIso.localeCompare(a.publishedAtIso)
    )
  );
  readonly currentIndex = signal(0);
  readonly selectedAnnouncement = signal<AnnouncementItem | null>(null);

  readonly activeAnnouncement = computed<AnnouncementItem | null>(() => {
    const list = this.announcements();
    if (list.length === 0) return null;
    const idx = Math.max(0, Math.min(this.currentIndex(), list.length - 1));
    return list[idx];
  });

  prev(): void {
    const len = this.announcements().length;
    if (len <= 1) return;
    this.currentIndex.update(i => (i - 1 + len) % len);
  }

  next(): void {
    const len = this.announcements().length;
    if (len <= 1) return;
    this.currentIndex.update(i => (i + 1) % len);
  }

  openAnnouncementDetails(item: AnnouncementItem): void {
    this.selectedAnnouncement.set(item);
  }
}
