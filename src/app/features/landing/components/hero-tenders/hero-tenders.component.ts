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
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';

@Component({
  selector: 'app-hero-tenders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TendersModalComponent, TenderDetailsPopupComponent, ButtonComponent, IconComponent, StatusBadgeComponent],
  template: `
    <div class="w-full max-w-135 lg:max-w-145 xl:max-w-150 mx-auto lg:ml-auto">
      <div class="w-full h-102.5 sm:h-106.25 lg:h-107.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(124,14,68,0.08)] border border-[#EADCE2] flex flex-col overflow-hidden relative">

        <!-- PANEL HEADER -->
        <div class="h-15 px-5 sm:px-6 bg-white border-b border-[#EADCE2] flex items-center justify-between shrink-0 z-10">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-1 h-4.5 bg-[#EA580C] rounded-full inline-block shrink-0" aria-hidden="true"></span>
            <h2 class="text-[16px] sm:text-[17px] font-bold text-[#7C0E44] tracking-tight m-0 truncate">
              Latest Tenders / EOI
            </h2>
          </div>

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
            <div class="p-6 text-center space-y-3">
              <p class="m-0 text-sm text-[#64748B]">Unable to load tender information at the moment. Please try again.</p>
              <button appButton variant="outline" size="sm" type="button" (click)="tenderService.loadPublicTenders(true)">
                Retry
              </button>
            </div>
          } @else if (tenderService.tenders().length === 0) {
            <div class="p-6 text-center">
              <p class="m-0 text-sm text-[#64748B]">No published tenders or EOIs are available at present.</p>
            </div>
          } @else {
            @for (item of tenderService.tenders(); track item.id) {
              <!-- ui-guard-allow: clickable tender list card with keyboard accessibility -->
              <div
                (click)="openTenderDetails(item)"
                class="p-3.5 sm:p-4 hover:bg-[#FAF2F5] transition-colors duration-150 cursor-pointer group flex flex-col gap-1.5 text-left focus:outline-none focus-visible:bg-[#FAF2F5] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7C0E44]"
                tabindex="0"
                (keydown.enter)="openTenderDetails(item)"
                (keydown.space)="$event.preventDefault(); openTenderDetails(item)"
                role="button"
                [attr.aria-label]="'View details for ' + item.title"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-[12px] text-[#64748B] font-medium tabular-nums">{{ item.date }}</span>
                    @if (item.isNew && item.status === 'Open') {
                      <span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded tracking-wide">
                        NEW
                      </span>
                    }
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span class="text-[11px] font-semibold text-[#7C0E44] bg-[#F8EDF1] border border-[#EADCE2] rounded px-2 py-0.5">
                      {{ item.category }}
                    </span>
                    <app-status-badge [variant]="item.status === 'Open' ? 'success' : 'neutral'">
                      {{ item.status }}
                    </app-status-badge>
                  </div>
                </div>

                <h4 class="text-[13.5px] font-semibold text-[#1F2937] leading-snug group-hover:text-[#7C0E44] transition-colors line-clamp-2 m-0">
                  {{ item.title }}
                </h4>

                <div class="flex items-center justify-between gap-3 pt-0.5">
                  <p class="m-0 text-[12px] tabular-nums text-[#64748B] truncate max-w-[65%]" [title]="item.refNo || item.id">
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
