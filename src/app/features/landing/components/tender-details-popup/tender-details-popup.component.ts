import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppPopupComponent } from '../../../../shared/ui/popup/components/app-popup.component';
import { DetailViewComponent, DetailViewSection } from '../../../../shared/components/detail-view/detail-view.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { IconComponent } from '../../../../shared/components/icon/icon.component';
import { formatCurrencyInr } from '../../../../shared/utils/field-label.util';
import type { PopupActionConfig } from '../../../../shared/ui/popup/models/popup-config.model';
import type { PublicTenderItem } from '../../services/public-tender.service';
import { EoiContinuationService } from '../../../../core/auth/eoi-continuation.service';

@Component({
  selector: 'app-tender-details-popup',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, AppPopupComponent, DetailViewComponent, StatusBadgeComponent, IconComponent],
  template: `
    <app-popup
      [open]="!!tender()"
      title="Tender / EOI Details"
      [description]="tender()?.issuingAuthority || 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)'"
      mode="view"
      size="lg"
      [closeOnBackdrop]="true"
      [primaryAction]="primaryAction()"
      [secondaryAction]="secondaryAction()"
      (primaryClick)="onPrimaryClick()"
      (secondaryClick)="close.emit()"
      (close)="close.emit()"
    >
      @if (tender(); as item) {
        <div class="space-y-6">
          <!-- Status Banner for Upcoming / Closed / Cancelled -->
          @if (item.status !== 'Open') {
            <div class="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-[#FCF8FA] border border-[#EADCE2]">
              <div class="flex items-center gap-2.5 min-w-0">
                <app-icon name="info" size="sm" class="text-[#7C0E44] shrink-0" />
                <span class="text-[13px] font-medium text-[#1F2937]">
                  @if (item.status === 'Upcoming') {
                    Application Not Yet Open @if (item.startDate) { (Opens on {{ item.startDate }}) }
                  } @else if (item.status === 'Cancelled') {
                    This tender / EOI notice has been cancelled or withdrawn.
                  } @else {
                    Applications Closed — public notice details remain available for reference.
                  }
                </span>
              </div>
              <app-status-badge [variant]="item.status === 'Cancelled' ? 'danger' : 'neutral'">
                {{ item.status }}
              </app-status-badge>
            </div>
          }

          <!-- Structured Sections A-C -->
          <app-detail-view [bordered]="false" [sections]="detailSections()" />

          <!-- Section D: Eligibility & Requirements (only when available) -->
          @if (hasEligibility(item)) {
            <section class="space-y-3">
              <h3 class="m-0 pb-2 border-b border-[#E5E7EB] text-[16px] font-semibold text-[#7C0E44]">
                Eligibility &amp; Requirements
              </h3>
              <div class="space-y-3 text-[14px] text-[#1F2937]">
                @if (item.eligibleOrganizations) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Eligible Organizations</div>
                    <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.eligibleOrganizations }}</p>
                  </div>
                }
                @if (item.qualificationCriteria) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Qualification Criteria</div>
                    <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.qualificationCriteria }}</p>
                  </div>
                }
                @if (item.experienceRequirements) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Experience Requirements</div>
                    <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.experienceRequirements }}</p>
                  </div>
                }
                @if (item.requiredDocuments?.length) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Required Documents</div>
                    <ul class="m-0 pl-5 list-disc space-y-1">
                      @for (doc of item.requiredDocuments!; track doc) {
                        <li class="break-words">{{ doc }}</li>
                      }
                    </ul>
                  </div>
                }
                @if (item.termsAndConditions) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Terms &amp; Conditions</div>
                    <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.termsAndConditions }}</p>
                  </div>
                }
              </div>
            </section>
          }

          <!-- Section E: Description & Instructions (only when available) -->
          @if (item.description || item.scopeOfWork || item.applicationInstructions) {
            <section class="space-y-3">
              <h3 class="m-0 pb-2 border-b border-[#E5E7EB] text-[16px] font-semibold text-[#7C0E44]">
                Description &amp; Instructions
              </h3>
              <div class="space-y-3 text-[14px] text-[#1F2937]">
                @if (item.description) {
                  <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.description }}</p>
                }
                @if (item.scopeOfWork) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Scope of Work</div>
                    <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.scopeOfWork }}</p>
                  </div>
                }
                @if (item.applicationInstructions) {
                  <div>
                    <div class="text-[14px] font-medium text-[#374151] mb-1">Application Instructions</div>
                    <p class="m-0 whitespace-pre-line break-words leading-relaxed">{{ item.applicationInstructions }}</p>
                  </div>
                }
              </div>
            </section>
          }

          <!-- Section F: Public Tender Documents (only when available) -->
          @if (item.documents?.length) {
            <section class="space-y-3">
              <h3 class="m-0 pb-2 border-b border-[#E5E7EB] text-[16px] font-semibold text-[#7C0E44]">
                Tender Documents
              </h3>
              <div class="divide-y divide-slate-100 border border-[#E5E7EB] rounded-lg">
                @for (doc of item.documents!; track doc.fileName) {
                  <div class="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div class="min-w-0">
                      <div class="text-[14px] font-medium text-[#1F2937] break-words">{{ doc.title }}</div>
                      <div class="text-[12px] text-[#64748B] break-all">
                        {{ doc.fileName }}@if (doc.documentType) { &bull; {{ doc.documentType }} }
                      </div>
                    </div>
                    @if (doc.url) {
                      <div class="flex items-center gap-3 shrink-0">
                        <a
                          [href]="doc.url"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex items-center gap-1 text-[13px] font-semibold text-[#7C0E44] hover:underline"
                        >
                          <app-icon name="eye" size="xs" />
                          <span>View</span>
                        </a>
                        <a
                          [href]="doc.url"
                          [download]="doc.fileName"
                          class="inline-flex items-center gap-1 text-[13px] font-semibold text-[#7C0E44] hover:underline"
                        >
                          <app-icon name="download" size="xs" />
                          <span>Download</span>
                        </a>
                      </div>
                    }
                  </div>
                }
              </div>
            </section>
          }
        </div>
      }
    </app-popup>
  `
})
export class TenderDetailsPopupComponent {
  private readonly continuation = inject(EoiContinuationService);

  readonly tender = input<PublicTenderItem | null>(null);
  readonly close = output<void>();

  protected readonly primaryAction = computed<PopupActionConfig>(() => {
    const item = this.tender();
    if (item?.status === 'Open') {
      return { label: 'Apply for EOI', variant: 'primary' };
    }
    return { label: 'Close', variant: 'primary' };
  });

  protected readonly secondaryAction = computed<PopupActionConfig | null>(() => {
    const item = this.tender();
    if (item?.status === 'Open') {
      return { label: 'Close', variant: 'secondary' };
    }
    return null;
  });

  protected readonly detailSections = computed<DetailViewSection[]>(() => {
    const item = this.tender();
    if (!item) return [];

    const sections: DetailViewSection[] = [
      {
        title: 'Tender Information',
        items: [
          { label: 'Tender Title', value: item.title || 'Not Available' },
          { label: 'Tender Reference Number', value: item.refNo || item.id || 'Not Available' },
          ...(item.eoiRefNo && item.eoiRefNo !== (item.refNo || item.id)
            ? [{ label: 'EOI Reference Number', value: item.eoiRefNo }]
            : []),
          { label: 'Scheme Name', value: item.schemeName || item.category || 'Not Available' },
          ...(item.schemeCategory ? [{ label: 'Scheme Category', value: item.schemeCategory }] : []),
          { label: 'Issuing Authority', value: item.issuingAuthority || 'RSLDC' },
          { label: 'Tender Type', value: item.tenderType || 'Expression of Interest (EOI)' },
          { label: 'Status', value: item.status, type: 'status' }
        ]
      }
    ];

    const dateItems = [
      { label: 'Publication Date', value: item.date || 'Not Available' },
      ...(item.startDate ? [{ label: 'Application Start Date', value: item.startDate }] : []),
      { label: 'Application Closing Date', value: item.closingDate || 'Not Available' },
      ...(item.preBidDate ? [{ label: 'Pre-Bid Meeting Date', value: item.preBidDate }] : []),
      ...(item.clarificationDeadline ? [{ label: 'Clarification Deadline', value: item.clarificationDeadline }] : []),
      ...(item.openingDate ? [{ label: 'Opening / Evaluation Date', value: item.openingDate }] : [])
    ];
    sections.push({ title: 'Important Dates', items: dateItems });

    const financialItems = [
      ...(item.estimatedBudget !== undefined && item.estimatedBudget !== null
        ? [{ label: 'Estimated Budget', value: formatCurrencyInr(item.estimatedBudget) }]
        : []),
      ...(item.emdAmount !== undefined && item.emdAmount !== null
        ? [{ label: 'EMD Amount', value: formatCurrencyInr(item.emdAmount) }]
        : []),
      ...(item.processingFee !== undefined && item.processingFee !== null
        ? [{ label: 'Processing Fee', value: formatCurrencyInr(item.processingFee) }]
        : []),
      ...(item.applicationFee !== undefined && item.applicationFee !== null
        ? [{ label: 'Application Fee', value: formatCurrencyInr(item.applicationFee) }]
        : [])
    ];
    if (financialItems.length > 0) {
      sections.push({ title: 'Financial Information', items: financialItems });
    }

    return sections;
  });

  protected hasEligibility(item: PublicTenderItem): boolean {
    return Boolean(
      item.eligibleOrganizations ||
        item.qualificationCriteria ||
        item.experienceRequirements ||
        item.requiredDocuments?.length ||
        item.termsAndConditions
    );
  }

  protected onPrimaryClick(): void {
    const item = this.tender();
    if (!item) return;
    if (item.status === 'Open') {
      void this.continuation.applyForTender(item, () => this.close.emit());
    } else {
      this.close.emit();
    }
  }
}
