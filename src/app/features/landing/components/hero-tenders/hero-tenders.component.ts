import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { TendersModalComponent } from '../tenders-modal/tenders-modal.component';
import { TenderDetailsPopupComponent } from '../tender-details-popup/tender-details-popup.component';
import { PublicTenderService, type PublicTenderItem } from '../../services/public-tender.service';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';

@Component({
  selector: 'app-hero-tenders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TendersModalComponent, TenderDetailsPopupComponent, ButtonComponent, IconComponent],
  template: `
    <div class="w-full max-w-135 lg:max-w-145 xl:max-w-150 mx-auto lg:ml-auto">
<<<<<<< HEAD
      <div class="w-full h-102.5 sm:h-106.25 lg:h-107.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(124,14,68,0.08)] border border-[#EADCE2] flex flex-col overflow-hidden relative">

        <!-- PANEL HEADER -->
        <div class="h-15 px-5 sm:px-6 bg-white border-b border-[#EADCE2] flex items-center justify-between shrink-0 z-10">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-1 h-4.5 bg-[#EA580C] rounded-full inline-block shrink-0" aria-hidden="true"></span>
            <h2 class="text-[16px] sm:text-[17px] font-bold text-[#7C0E44] tracking-tight truncate">
              Latest Tenders / EOI
            </h2>
=======
      <div class="w-full h-102.5 sm:h-106.25 lg:h-107.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(11, 42, 107,0.08)] border border-[#E4E7F1] flex flex-col overflow-hidden relative">
        
        <!-- PANEL HEADER (Height 58–66px, clean white background, primary burgundy text with orange accent) -->
        <div class="h-15 px-5 sm:px-6 bg-white border-b border-[#E4E7F1] flex items-center justify-between shrink-0 z-10">
          <div class="flex items-center gap-2.5">
            <!-- Small Orange Accent Bar -->
            <span class="w-1 h-4.5 bg-[#EA580C] rounded-full inline-block" aria-hidden="true"></span>
            <h2 class="text-[17px] font-bold text-[#0B2A6B] tracking-wide m-0">TENDER</h2>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
          </div>

<<<<<<< HEAD
          @if (!tenderService.loading() && !tenderService.error() && tenderService.tenders().length >= 3) {
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              (click)="openModal()"
              aria-label="View all published tenders"
            >
              <span>View All</span>
              <app-icon name="chevron-right" size="sm" />
            </button>
=======
        <!-- TENDER LIST: Clean readable rows, subtle dividers, internally scrollable -->
        <div 
          #scrollList
          class="flex-1 overflow-y-auto divide-y divide-[#E4E7F1] bg-white tender-custom-scroll overscroll-contain" 
          (mouseenter)="pauseScroll()" 
          (mouseleave)="resumeScrollWithDelay()"
          (touchstart)="pauseScroll()"
          (touchend)="resumeScrollWithDelay()">
          
          @for (item of tenders; track item.id) {
            <div 
              (click)="openLoginPrompt(item)" 
              class="p-3.5 sm:p-4 hover:bg-[#FDF2F7] transition-colors duration-150 cursor-pointer group flex flex-col gap-1.5 text-left focus:outline-none focus:bg-[#FDF2F7]"
              tabindex="0"
              (keydown.enter)="openLoginPrompt(item)"
              (keydown.space)="openLoginPrompt(item)"
              role="button"
              [attr.aria-label]="'Tender: ' + item.title">
              
              <!-- Top Row: Date & Category Badge -->
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-[12px] sm:text-[12.5px] text-[#556987] font-medium">{{ item.date }}</span>
                  @if (item.isNew) {
                    <span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.2 rounded font-sans tracking-wide">
                      NEW
                    </span>
                  }
                </div>
                <span class="text-[11px] font-semibold text-[#0B2A6B] bg-primary-light border border-border rounded px-2 py-0.5 shrink-0">
                  {{ item.category }}
                </span>
              </div>

              <!-- Middle Row: Tender Title -->
              <h4 class="text-[13px] sm:text-[13.5px] font-semibold text-[#1A2240] leading-snug group-hover:text-[#0B2A6B] transition-colors line-clamp-2 m-0">
                {{ item.title }}
              </h4>

              <!-- Bottom Row: Reference Number & Login Required Indicator -->
              <div class="flex items-center justify-between gap-3 pt-0.5">
                <p class="text-[11.5px] tabular-nums text-slate-500 truncate max-w-[62%]" [title]="item.id">
                  {{ item.id }}
                </p>
                <span class="text-[11.5px] sm:text-[12px] font-semibold text-[#F28C28] group-hover:text-[#d9771e] shrink-0">
                  <span>Login Required</span>
                </span>
              </div>

            </div>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
          }
        </div>

        <!-- TENDER LIST (Controlled internal vertical scrolling, no auto-scroll) -->
        <div class="flex-1 overflow-y-auto divide-y divide-[#EADCE2] bg-white tender-custom-scroll overscroll-contain">
          @if (tenderService.loading()) {
            <div class="p-4 space-y-3" aria-busy="true" aria-label="Loading published tenders">
              @for (s of [1, 2, 3]; track s) {
                <div class="h-20 rounded-lg bg-slate-100 animate-pulse"></div>
              }
            </div>
          } @else if (tenderService.error()) {
            <div class="p-6 flex flex-col items-center gap-3 text-center" role="status">
              <p class="text-sm text-[#64748B]">Tender information is not available right now.</p>
              <button appButton variant="outline" size="sm" type="button" (click)="tenderService.loadPublicTenders(true)">
                <app-icon name="refresh" size="sm" /><span>Try Again</span>
              </button>
            </div>
          } @else if (tenderService.tenders().length === 0) {
            <div class="p-6 text-center">
              <p class="text-sm text-[#64748B]">No published tenders or EOIs are available at present.</p>
            </div>
          } @else {
            @for (item of tenderService.tenders(); track item.id) {
              <!-- ui-guard-allow: clickable tender list card with keyboard accessibility -->
              <div
                (click)="openTenderDetails(item)"
                class="relative p-3.5 sm:p-4 hover:bg-[#FAF2F5] transition-colors duration-150 cursor-pointer group flex flex-col gap-1.5 text-left focus:outline-none focus-visible:bg-[#FAF2F5] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C0E44]"
                tabindex="0"
                (keydown.enter)="openTenderDetails(item)"
                (keydown.space)="$event.preventDefault(); openTenderDetails(item)"
                role="button"
                [attr.aria-label]="'View details for ' + item.title"
              >
                @if (item.isNew && item.status === 'Open') {
                  <img
                    src="new-badge.png"
                    alt="New"
                    class="pointer-events-none select-none absolute top-0 left-0 w-10 h-10 object-contain"
                  />
                }

                <div class="flex items-center justify-between gap-2" [class.pl-5]="item.isNew && item.status === 'Open'">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-[12px] text-[#64748B] font-medium tabular-nums">{{ item.date }}</span>
                  </div>
                </div>

                <h4 class="text-[13.5px] font-semibold text-[#1F2937] leading-snug group-hover:text-[#7C0E44] transition-colors line-clamp-2">
                  {{ item.title }}
                </h4>

                <div class="flex items-center justify-between gap-3 pt-0.5">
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
    .tender-custom-scroll {
      scrollbar-width: thin;
      scrollbar-color: #CBD5E1 #F8FAFC;
    }
    .tender-custom-scroll::-webkit-scrollbar {
      width: 5px;
    }
    .tender-custom-scroll::-webkit-scrollbar-track {
      background: #F8FAFC;
    }
    .tender-custom-scroll::-webkit-scrollbar-thumb {
      background: #CBD5E1;
      border-radius: 4px;
    }
    .tender-custom-scroll::-webkit-scrollbar-thumb:hover {
      background: #94A3B8;
    }
  `]
})
export class HeroTendersComponent implements OnInit {
  protected readonly tenderService = inject(PublicTenderService);

  readonly isTendersModalOpen = signal(false);
  readonly selectedTender = signal<PublicTenderItem | null>(null);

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
