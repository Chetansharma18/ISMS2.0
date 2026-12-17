import { ChangeDetectionStrategy, Component, EventEmitter, Output, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppPopupComponent } from '../../../../shared/ui/popup/components/app-popup.component';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { InputDirective } from '../../../../shared/components/form-controls/input/input.directive';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { TenderDetailsPopupComponent } from '../tender-details-popup/tender-details-popup.component';
import { PublicTenderService, type PublicTenderItem } from '../../services/public-tender.service';

export { type PublicTenderItem };

@Component({
  selector: 'app-tenders-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    AppPopupComponent,
    ButtonComponent,
    IconComponent,
    InputDirective,
    StatusBadgeComponent,
    TenderDetailsPopupComponent
  ],
  template: `
    <app-popup
      [open]="true"
      title="All Published Tenders / EOI"
      description="Rajasthan Skill and Livelihoods Development Corporation (RSLDC)"
      mode="view"
      size="xl"
      [closeOnBackdrop]="true"
      [primaryAction]="{ label: 'Close', variant: 'primary' }"
      [secondaryAction]="null"
      (primaryClick)="onModalClose()"
      (close)="onModalClose()"
    >
<<<<<<< HEAD
      <div class="space-y-4">
        <!-- Search & Status Filter -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5E7EB]">
          <div class="relative flex-1 min-w-0">
            <input
              appInput
              type="text"
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              placeholder="Search by tender title or reference number..."
              aria-label="Search tenders by title or reference number"
              class="w-full"
            />
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <select
              appInput
              aria-label="Filter by tender status"
              [ngModel]="statusFilter()"
              (ngModelChange)="statusFilter.set($event)"
              class="w-36"
            >
              <option value="ALL">All Status</option>
              <option value="Open">Open</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Closed">Closed</option>
            </select>
            <span class="text-xs font-medium text-[#64748B] whitespace-nowrap">
              Total: <strong class="text-[#1F2937] tabular-nums">{{ filteredTenders().length }}</strong>
            </span>
          </div>
        </div>

        <!-- Tender Cards -->
        @if (filteredTenders().length === 0) {
          <div class="py-10 text-center text-sm text-[#64748B]">
            No published tenders or EOIs match your search criteria.
          </div>
        } @else {
          <div class="space-y-2.5">
            @for (item of filteredTenders(); track item.id) {
              <!-- ui-guard-allow: clickable tender notice row -->
              <div
                (click)="openTenderDetails(item)"
                (keydown.enter)="openTenderDetails(item)"
                (keydown.space)="$event.preventDefault(); openTenderDetails(item)"
                tabindex="0"
                role="button"
                [attr.aria-label]="'View details for ' + item.title"
                class="group bg-white border border-[#E5E7EB] rounded-lg p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#7C0E44]/50 hover:bg-[#FAF2F5] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C0E44]"
              >
                <div class="flex-1 min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="text-xs text-[#64748B] font-medium tabular-nums">{{ item.date }}</span>
                    <span class="text-slate-300">&bull;</span>
                    <span class="text-xs text-[#64748B] tabular-nums break-all">{{ item.refNo || item.id }}</span>
                    <span class="text-[11px] font-semibold text-[#7C0E44] bg-[#F8EDF1] px-2 py-0.5 rounded border border-[#EADCE2]">
                      {{ item.category }}
                    </span>
                  </div>

                  <h4 class="text-[14px] font-semibold text-[#1F2937] leading-snug group-hover:text-[#7C0E44] transition-colors break-words">
                    {{ item.title }}
                  </h4>
                </div>

                <div class="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                  <app-status-badge [variant]="item.status === 'Open' ? 'success' : 'neutral'">
                    {{ item.status }}
                  </app-status-badge>
                  <button
                    appButton
                    variant="outline"
                    size="sm"
                    type="button"
                    (click)="$event.stopPropagation(); openTenderDetails(item)"
                  >
                    <span>View Details</span>
                    <app-icon name="chevron-right" size="xs" />
                  </button>
                </div>
=======
      <div class="space-y-2.5">
        <div class="flex items-center justify-between pb-1.5 border-b border-[#E4E7F1]">
          <span class="text-xs font-semibold text-[#525B76]">Active Notices</span>
          <span class="text-xs font-medium text-[#8A90A6]">Total Tenders: <strong class="text-[#1A2240] tabular-nums">{{ tenders.length }}</strong></span>
        </div>

        @for (item of tenders; track item.id) {
          <div
            (click)="openLoginPrompt(item)"
            class="group relative bg-white border border-[#E4E7F1] shadow-2xs rounded-xl p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3.5 hover:border-[#0B2A6B]/40 hover:bg-[#FDF2F7] transition-all cursor-pointer"
          >
            @if (item.isNew) {
              <img src="/new.png" alt="New Tender" class="absolute -top-1 -left-1 w-6 sm:w-7 h-6 sm:h-7 object-cover z-10 pointer-events-none drop-shadow-2xs rounded-tl-lg" />
            }

            <div class="flex-1 min-w-0" [class.pl-2]="item.isNew">
              <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
                <span class="text-[11px] text-slate-500 font-medium">{{ item.date }}</span>
                <span class="text-slate-300">•</span>
                <span class="text-[11px] text-slate-500 tabular-nums truncate max-w-[190px] sm:max-w-none">{{ item.id }}</span>
                <span class="text-slate-300">•</span>
                <span class="text-[10px] font-semibold text-[#0B2A6B] bg-[#FDEEF4] px-2 py-0.5 rounded border border-[#E4E7F1]">{{ item.category }}</span>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
              </div>
            }
          </div>
        }
      </div>
    </app-popup>

    <app-tender-details-popup
      [tender]="selectedTender()"
      (close)="selectedTender.set(null)"
    />
  `
})
export class TendersModalComponent {
  protected readonly tenderService = inject(PublicTenderService);
  @Output() close = new EventEmitter<void>();

  readonly searchQuery = signal('');
  readonly statusFilter = signal<'ALL' | 'Open' | 'Upcoming' | 'Closed'>('ALL');
  readonly selectedTender = signal<PublicTenderItem | null>(null);

  readonly filteredTenders = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();
    return this.tenderService.tenders().filter(t => {
      if (status !== 'ALL' && t.status !== status) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.refNo || t.id).toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  });

  openTenderDetails(tender: PublicTenderItem): void {
    this.selectedTender.set(tender);
  }

  onModalClose(): void {
    this.close.emit();
  }
}
