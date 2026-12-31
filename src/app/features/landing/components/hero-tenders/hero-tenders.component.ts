import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { TendersModalComponent } from '../tenders-modal/tenders-modal.component';
import { TenderDetailsPopupComponent } from '../tender-details-popup/tender-details-popup.component';
import {
  LANDING_SCROLL_SPEED_PX_PER_SEC,
  PublicTenderService,
  type PublicTenderItem
} from '../../services/public-tender.service';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-hero-tenders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TendersModalComponent, TenderDetailsPopupComponent, ButtonComponent, IconComponent],
  template: `
    <div class="w-full max-w-135 lg:max-w-145 xl:max-w-150 mx-auto lg:ml-auto">
      <div class="w-full h-102.5 sm:h-106.25 lg:h-107.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(11, 61, 145,0.08)] border border-[#E2E8F0] flex flex-col overflow-hidden relative">

        <!-- PANEL HEADER -->
        <div class="h-15 px-5 sm:px-6 bg-white border-b border-[#E2E8F0] flex items-center justify-between shrink-0 z-10">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-1 h-4.5 bg-[#EA580C] rounded-full inline-block shrink-0" aria-hidden="true"></span>
            <h2 class="text-[16px] sm:text-[17px] font-bold text-[#7C0E44] tracking-tight truncate">
              Latest EOI
            </h2>
          </div>

          @if (!tenderService.loading() && !tenderService.error() && tenderService.tenders().length >= 3) {
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              (click)="openModal()"
              aria-label="View all Latest EOIs"
            >
              <span>View All</span>
              <app-icon name="chevron-right" size="sm" />
            </button>
          }
        </div>

        <!-- EOI LIST (Smooth vertical auto-scroll matching Latest News speed; pauses on hover/focus/modal) -->
        <div
          #eoiViewport
          class="flex-1 overflow-hidden bg-white relative"
          (mouseenter)="hovering.set(true)"
          (mouseleave)="hovering.set(false)"
          (focusin)="onFocusIn($event)"
          (focusout)="keyboardFocus.set(false)"
        >
          @if (tenderService.loading()) {
            <div class="p-4 space-y-3" aria-busy="true" aria-label="Loading Latest EOIs">
              @for (s of [1, 2, 3]; track s) {
                <div class="h-20 rounded-lg bg-slate-100 animate-pulse"></div>
              }
            </div>
          } @else if (tenderService.error()) {
            <div class="p-6 flex flex-col items-center gap-3 text-center" role="status">
              <p class="text-sm text-[#64748B]">EOI information is not available right now.</p>
              <button appButton variant="outline" size="sm" type="button" (click)="tenderService.loadPublicTenders(true)">
                <app-icon name="refresh" size="sm" /><span>Try Again</span>
              </button>
            </div>
          } @else if (tenderService.tenders().length === 0) {
            <div class="p-6 text-center">
              <p class="text-sm text-[#64748B]">No published EOIs are available at present.</p>
            </div>
          } @else {
            <div
              class="eoi-scroll-track"
              [class.eoi-scroll-active]="shouldScroll()"
              [class.eoi-scroll-paused]="paused()"
              [style.animation-duration.s]="scrollDurationSec()"
            >
              @for (isDuplicate of (shouldScroll() ? [false, true] : [false]); track isDuplicate) {
                <div
                  #eoiSegment
                  class="divide-y divide-[#EADCE2]"
                  [class.border-t]="isDuplicate"
                  [class.border-[#EADCE2]]="isDuplicate"
                  [attr.aria-hidden]="isDuplicate ? 'true' : null"
                >
                  @for (item of tenderService.tenders(); track item.id) {
                    <!-- ui-guard-allow: clickable tender list card with keyboard accessibility -->
                    <div
                      (click)="openTenderDetails(item)"
                      class="relative pl-9 pr-3.5 py-2.5 sm:pr-4 sm:py-3 hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer group flex flex-col gap-1 text-left focus:outline-none focus-visible:bg-[#F8FAFC] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C0E44]"
                      [attr.tabindex]="isDuplicate ? -1 : 0"
                      (keydown.enter)="openTenderDetails(item)"
                      (keydown.space)="$event.preventDefault(); openTenderDetails(item)"
                      role="button"
                      [attr.aria-label]="'View details for ' + item.title"
                    >
                      @if (item.isNew && item.status === 'Open') {
                        <img
                          src="new-badge.png"
                          alt="New"
                          class="pointer-events-none select-none absolute top-0 left-0 w-9 h-9 object-contain"
                        />
                      }

                      <div class="flex items-start justify-between gap-3">
                        <h4 class="text-[15px] sm:text-[15.5px] font-semibold text-[#1F2937] leading-snug group-hover:text-[#7C0E44] transition-colors line-clamp-2 min-w-0 flex-1">
                          {{ item.title }}
                        </h4>
                        <span class="text-[12px] text-[#64748B] font-medium tabular-nums shrink-0 pt-0.5">{{ item.date }}</span>
                      </div>

                      <div class="flex items-center justify-between gap-3">
                        <p class="text-[12px] tabular-nums text-[#64748B] truncate max-w-[65%]" [title]="item.refNo || item.id">
                          {{ item.refNo || item.id }}
                        </p>
                        <span class="inline-flex items-center gap-1 text-[12px] font-semibold text-[#7C0E44] group-hover:translate-x-0.5 transition-transform shrink-0">
                          <span>View Details</span>
                          <app-icon name="chevron-right" size="xs" />
                        </span>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>

    <!-- Public Tender / EOI Details Popup -->
    <app-tender-details-popup
      [tender]="selectedTender()"
      (close)="selectedTender.set(null)"
    />

    <!-- All Tenders Full Modal -->
    @if (isTendersModalOpen()) {
      <app-tenders-modal (close)="isTendersModalOpen.set(false)"></app-tenders-modal>
    }
  `,
  styles: [`
    @keyframes eoi-scroll-up {
      0% { transform: translate3d(0, 0, 0); }
      100% { transform: translate3d(0, -50%, 0); }
    }

    .eoi-scroll-track {
      will-change: transform;
    }

    .eoi-scroll-track.eoi-scroll-active {
      animation-name: eoi-scroll-up;
      animation-duration: 30s;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
    }

    .eoi-scroll-track.eoi-scroll-paused {
      animation-play-state: paused;
    }

    @media (prefers-reduced-motion: reduce) {
      .eoi-scroll-track.eoi-scroll-active {
        animation: none;
      }
    }
  `]
})
export class HeroTendersComponent implements OnInit {
  protected readonly tenderService = inject(PublicTenderService);
  private readonly eoiViewport = viewChild<ElementRef<HTMLElement>>('eoiViewport');
  private readonly eoiSegment = viewChild<ElementRef<HTMLElement>>('eoiSegment');

  readonly isTendersModalOpen = signal(false);
  readonly selectedTender = signal<PublicTenderItem | null>(null);
  readonly hovering = signal(false);
  readonly keyboardFocus = signal(false);
  readonly shouldScroll = signal(false);
  readonly scrollDurationSec = signal(30);
  readonly paused = computed(
    () => this.hovering() || this.keyboardFocus() || !!this.selectedTender() || this.isTendersModalOpen()
  );

  constructor() {
    effect(onCleanup => {
      const viewport = this.eoiViewport()?.nativeElement;
      const segment = this.eoiSegment()?.nativeElement;
      if (!viewport || !segment) {
        this.shouldScroll.set(false);
        return;
      }
      const update = () => {
        const segmentHeight = segment.scrollHeight;
        const viewportHeight = viewport.clientHeight;
        const overflows = segmentHeight > viewportHeight && viewportHeight > 0;
        this.shouldScroll.set(overflows);
        if (overflows) {
          this.scrollDurationSec.set(Math.max(8, segmentHeight / LANDING_SCROLL_SPEED_PX_PER_SEC));
        }
      };
      const frame = requestAnimationFrame(update);
      let observer: ResizeObserver | undefined;
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(update);
        observer.observe(viewport);
        observer.observe(segment);
      }
      onCleanup(() => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
      });
    });
  }

  onFocusIn(event: FocusEvent): void {
    const target = event.target as HTMLElement | null;
    this.keyboardFocus.set(!!target?.matches?.(':focus-visible'));
  }

  ngOnInit(): void {
    this.tenderService.loadPublicTenders();
  }

  openModal(): void {
    this.isTendersModalOpen.set(true);
  }

  openTenderDetails(tender: PublicTenderItem): void {
    this.selectedTender.set(tender);
  }
}
