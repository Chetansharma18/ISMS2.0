import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timeout } from 'rxjs';
import { LANDING_SCROLL_SPEED_PX_PER_SEC, PUBLIC_LOAD_TIMEOUT_MS } from '../../services/public-tender.service';
import { API_ENDPOINTS, buildApiUrl } from '../../../../core/config/api.config';
import { HttpService } from '../../../../core/http/http.service';
import { ApiActions, actionEndpoint, listActionsOf, recordActionsOf } from '../../../../core/http/api-actions';
import { AppPopupComponent } from '../../../../shared/ui/popup/components/app-popup.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { formatDate } from '../../../../shared/utils/date.util';

export interface AnnouncementItem {
  id: string;
  date: string;
  title: string;
  text: string;
  priority: number;
  publishedAtIso: string;
  pdfUrl?: string;
  fileName?: string;
  /** What the backend lets the visitor do with this item (see core/http/api-actions). */
  actions?: ApiActions;
}

function formatNewsDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  return formatDate(raw.trim());
}

function resolveAttachmentUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return buildApiUrl(trimmed.replace(/^\/api(?=\/)/i, ''));
}

function extractFileName(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const clean = raw.trim().split('?')[0];
  const last = clean.split('/').pop();
  return last || undefined;
}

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
      class="w-full bg-[#520A2E] text-white border-b border-[#7C0E44]/40 relative z-10 overflow-hidden"
      role="region"
      aria-label="Latest News Announcements"
    >
      <div class="max-w-360 mx-auto w-full h-[44px] sm:h-[46px] px-3 sm:px-6 lg:px-8 flex items-center gap-3 sm:gap-4">
        <!-- Fixed Left Label -->
        <div class="flex items-center shrink-0 z-10 bg-[#520A2E] pr-2">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#3D0521] border border-[#7C0E44]/40 text-xs font-semibold tracking-wide text-white select-none">
            <span class="w-1.5 h-1.5 rounded-full bg-[#F2DACE] shrink-0" aria-hidden="true"></span>
            <span>Latest News</span>
          </span>
        </div>

        <!-- Continuous Sliding Announcements -->
        @if (announcements().length > 0) {
          <div
            class="ticker-viewport flex-1 min-w-0 overflow-hidden h-full flex items-center"
            (mouseenter)="hovering.set(true)"
            (mouseleave)="hovering.set(false)"
            (focusin)="onFocusIn($event)"
            (focusout)="keyboardFocus.set(false)"
          >
            <div
              class="ticker-track flex whitespace-nowrap items-center"
              [class.ticker-paused]="paused()"
              [style.animation-duration.s]="tickerDurationSec()"
            >
              @for (isDuplicate of [false, true]; track isDuplicate) {
                <div
                  class="flex items-center shrink-0"
                  [attr.aria-hidden]="isDuplicate ? 'true' : null"
                  #trackSegment
                >
                  @for (item of announcements(); track item.id) {
                    <!-- ui-guard-allow: inline news link button -->
                    <button
                      type="button"
                      [attr.tabindex]="isDuplicate ? -1 : null"
                      (click)="openAnnouncementDetails(item)"
                      class="group inline-flex items-center gap-2.5 text-white hover:text-[#FBCFE8] transition-colors cursor-pointer bg-transparent border-0 p-0 shrink-0 focus:outline-none focus-visible:underline"
                    >
                      <span class="bg-[#3D0521] text-[#F59E0B] border border-[#7C0E44]/40 font-semibold text-[11px] sm:text-[12px] px-2 py-0.5 rounded whitespace-nowrap tabular-nums">
                        {{ item.date }}
                      </span>
                      <span
                        class="text-[13px] sm:text-[14px] font-normal text-white underline-offset-4"
                        [class.group-hover:underline]="!!item.pdfUrl"
                      >
                        {{ item.title }}
                      </span>
                    </button>
                    <span class="text-white/30 mx-4 select-none shrink-0" aria-hidden="true">|</span>
                  }
                </div>
              }
            </div>
          </div>
        } @else if (loading()) {
          <div class="flex-1 flex items-center gap-3" aria-busy="true" aria-label="Loading the latest news">
            <span class="h-3 w-24 rounded bg-white/20 animate-pulse"></span>
            <span class="h-3 w-full max-w-md rounded bg-white/15 animate-pulse"></span>
          </div>
        } @else if (failed()) {
          <p class="flex-1 flex items-center gap-3 text-[13px] sm:text-[14px] text-white/85 font-normal" role="status">
            <span>News is not available right now.</span>
            <!-- ui-guard-allow: inline retry link on the dark ticker bar -->
            <button type="button" class="text-[#FCD34D] underline underline-offset-4 bg-transparent border-0 p-0 cursor-pointer" (click)="loadNews()">
              Try again
            </button>
          </p>
        } @else {
          <p class="flex-1 text-[13px] sm:text-[14px] text-white/85 font-normal">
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
          <p class="text-[14px] text-[#1F2937] leading-relaxed break-words">
            {{ detail.text }}
          </p>
          @if (detail.pdfUrl) {
            <div class="pt-3 border-t border-[#E5E7EB] flex items-center justify-between gap-3 flex-wrap">
              <span class="text-xs text-[#64748B]">Official Circular / Notice</span>
              <!-- ui-guard-allow: inline download action -->
              <button
                type="button"
                (click)="downloadNotice(detail)"
                class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#7C0E44] hover:underline bg-transparent border-0 p-0 cursor-pointer"
              >
                <app-icon name="download" size="sm" />
                <span>Download Notice PDF</span>
              </button>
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
      animation-name: ticker-slide;
      animation-duration: 90s;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
      will-change: transform;
    }

    /* Paused by state (hover, keyboard focus, open news), not :focus-within: a clicked item keeps focus after its
       popup closes, which would leave the ticker stopped. */
    .ticker-track.ticker-paused {
      animation-play-state: paused;
    }

    @media (prefers-reduced-motion: reduce) {
      .ticker-track {
        animation: none;
      }
    }
  `]
})
export class NewsTickerComponent implements OnInit {
  private readonly http = inject(HttpService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly trackSegment = viewChild<ElementRef<HTMLElement>>('trackSegment');

  readonly announcements = signal<AnnouncementItem[]>([]);
  readonly selectedAnnouncement = signal<AnnouncementItem | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  /** Computed from the rendered segment width so speed stays constant at LANDING_SCROLL_SPEED_PX_PER_SEC. */
  readonly tickerDurationSec = signal(90);
  /** The ticker stops while the pointer is on it, while a keyboard user is on one of its items, and while a news item is open. */
  readonly hovering = signal(false);
  readonly keyboardFocus = signal(false);
  readonly paused = computed(() => this.hovering() || this.keyboardFocus() || !!this.selectedAnnouncement());

  constructor() {
    effect(onCleanup => {
      const el = this.trackSegment()?.nativeElement;
      if (!el) return;
      const update = () => {
        const width = el.getBoundingClientRect().width;
        if (width > 0) {
          this.tickerDurationSec.set(Math.max(10, width / LANDING_SCROLL_SPEED_PX_PER_SEC));
        }
      };
      const frame = requestAnimationFrame(update);
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(update);
        observer.observe(el);
      }
      onCleanup(() => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
      });
    });
  }

  /** Only keyboard focus pauses (Tab); the focus a mouse click leaves behind does not. */
  onFocusIn(event: FocusEvent): void {
    const target = event.target as HTMLElement | null;
    this.keyboardFocus.set(!!target?.matches?.(':focus-visible'));
  }

  ngOnInit(): void {
    this.loadNews();
  }

  loadNews(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.http
      .call<unknown>(API_ENDPOINTS.NEWS.LIST, {
        params: { page: 1, pageSize: 10, attachmenturl: true },
        flags: { skipErrorToast: true }
      })
      .pipe(timeout({ first: PUBLIC_LOAD_TIMEOUT_MS }), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.loading.set(false);
          const root = res && typeof res === 'object' ? (res as Record<string, unknown>) : {};
          const rawItems = Array.isArray(root['items']) ? root['items'] : Array.isArray(res) ? res : [];
          // Actions come per item, or once for the list as templates ("/api/news/{id}").
          const listActions = listActionsOf(res);
          const mapped: AnnouncementItem[] = rawItems
            .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
            .filter(item => item['status'] !== false)
            .map((item, idx) => {
              const title = String(item['title'] ?? '').trim();
              const content = typeof item['content'] === 'string' && item['content'].trim() ? item['content'].trim() : title;
              const createdAt = String(item['createdAt'] ?? '');
              return {
                id: String(item['id'] ?? idx + 1),
                date: formatNewsDate(createdAt),
                publishedAtIso: createdAt,
                priority: idx + 1,
                title,
                text: content,
                pdfUrl: resolveAttachmentUrl(item['attachmentUrl']),
                fileName: extractFileName(item['attachmentUrl']),
                actions: recordActionsOf(item, listActions) ?? undefined
              };
            })
            .filter(item => !!item.text);

          this.announcements.set(mapped);
        },
        error: () => {
          this.loading.set(false);
          this.failed.set(true);
          this.announcements.set([]);
        }
      });
  }

  openAnnouncementDetails(item: AnnouncementItem): void {
    this.selectedAnnouncement.set(item);
    // The full text comes from the item's own "view" action. Items without actions (older responses) use the
    // registered GET /news/{id}; an item whose actions leave out "view" is shown as listed.
    const view = item.actions?.view;
    if (item.actions && !view) return;
    const request = view
      ? { endpoint: actionEndpoint(view), id: undefined }
      : { endpoint: API_ENDPOINTS.NEWS.GET, id: item.id };

    this.http
      .call<Record<string, unknown>>(request.endpoint, {
        id: request.id,
        params: { attachmenturl: true },
        flags: { skipErrorToast: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: detail => {
          if (!detail || typeof detail !== 'object') return;
          const fullContent = typeof detail['content'] === 'string' && detail['content'].trim()
            ? detail['content'].trim()
            : item.text;
          this.selectedAnnouncement.set({
            ...item,
            text: fullContent,
            pdfUrl: resolveAttachmentUrl(detail['attachmentUrl']) ?? item.pdfUrl,
            fileName: extractFileName(detail['attachmentUrl']) ?? item.fileName
          });
        }
      });
  }

  downloadNotice(item: AnnouncementItem): void {
    if (!item.pdfUrl) return;
    this.http
      .blob(item.pdfUrl, { flags: { skipErrorToast: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = objectUrl;
          link.download = item.fileName || 'announcement.pdf';
          document.body.appendChild(link);
          link.click();
          link.remove();
          URL.revokeObjectURL(objectUrl);
        },
        error: () => {
          if (typeof window !== 'undefined') {
            window.open(item.pdfUrl, '_blank', 'noopener');
          }
        }
      });
  }
}
