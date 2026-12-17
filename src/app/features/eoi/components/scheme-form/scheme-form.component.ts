// ui-guard-allow: page-frame - the Apply-for-EOI wizard has its own stepper layout
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { StepperComponent } from '../../../../shared/components/stepper/stepper.component';
import {
  ButtonComponent,
  IconComponent,
  PageHeaderComponent,
  PaymentSuccessModalComponent,
  type PaymentReceiptRow
} from '../../../../shared';
import { SkeletonComponent } from '../../../../shared';
import { SchemeFormState } from './scheme-form.state';
import { SchemeHeaderCardComponent } from './steps/scheme-header-card.component';
import { Step1ProcessingFeeComponent } from './steps/step1-processing-fee.component';
import { Step2OtrProfileComponent } from './steps/step2-otr-profile.component';
import { StepSchemeCustomFieldsComponent } from './steps/step-scheme-custom-fields.component';
import { Step3UploadDocumentsComponent } from './steps/step3-upload-documents.component';
import { Step4CompletePreviewComponent } from './steps/step4-complete-preview.component';
import { Step5EmdPaymentComponent } from './steps/step5-emd-payment.component';
import { Step6ReceiptsComponent } from './steps/step6-receipts.component';

export type { EoiDocumentItem } from './scheme-form.model';

@Component({
  selector: 'app-scheme-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent, 
    ButtonComponent,
    IconComponent,
    PageHeaderComponent,
    PaymentSuccessModalComponent,
    StepperComponent,
    SchemeHeaderCardComponent,
    Step1ProcessingFeeComponent,
    Step2OtrProfileComponent,
    StepSchemeCustomFieldsComponent,
    Step3UploadDocumentsComponent,
    Step4CompletePreviewComponent,
    Step5EmdPaymentComponent,
    Step6ReceiptsComponent
  ],
  providers: [SchemeFormState],
  template: `
    <div class="min-h-screen bg-white flex flex-col selection:bg-[#7C0E44] selection:text-white font-sans text-slate-800" >

      <main class="flex-1 w-full px-4 sm:px-5 lg:px-6 pb-6">

        <!-- Sticky Top Bar: Page Header + Scheme Info Strip + Stepper -->
        <div class="sticky top-0 z-30 bg-white/95 backdrop-blur-xs -mx-4 sm:-mx-5 lg:-mx-6 px-4 sm:px-5 lg:px-6 pt-3 pb-3 mb-5 border-b border-[#EADCE2] space-y-2.5">
          <app-page-header
            [title]="state.isSubmittedEditMode() ? 'Edit EOI Application' : 'Apply for EOI'"
            [showBack]="true"
            [backTitle]="state.isSubmittedEditMode() ? 'Back to EOI Status' : 'Back to Active EOI'"
            (back)="goBack()"
          />

          @if (!state.loading() && !state.loadError() && state.application()) {
            <app-scheme-header-card />

            @if (!state.isSubmittedEditMode()) {
              <app-stepper
                variant="wizard"
                ariaLabel="EOI Application Steps"
                [steps]="state.wizardSteps()"
                [currentStep]="state.currentStep()"
                [completedSteps]="state.completedWizardSteps()"
                [positionCompletes]="false"
                (stepClick)="state.goToStep($event)"
              ></app-stepper>
            }
          }
        </div>

        @if (state.loading()) {
          <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6">
            <app-skeleton shape="form" [items]="6" label="Opening your application" />
          </div>
        } @else if (state.loadError() || !state.application()) {
          <div class="p-5 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-700 space-y-3" role="alert">
            <p class="font-semibold">{{ state.loadError() || 'Your application could not be opened.' }}</p>
            <button appButton variant="outline" size="sm" (click)="goBack()">Back to Active EOI</button>
          </div>
        } @else {
        <!-- 3. Main form card: preview-only when editing a submitted application, otherwise numbered wizard steps -->
        <div class="bg-white rounded-xl border border-[#EADCE2] shadow-xs p-5 sm:p-7 space-y-6">

          @if (state.isSubmittedEditMode()) {
            <div class="pb-3.5 border-b border-[#EADCE2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div class="space-y-1">
                <h2 class="text-base sm:text-[18px] font-bold text-[#7C0E44]">
                  Application Preview
                </h2>
                <p class="text-xs sm:text-[13px] text-slate-500">
                  Review your submitted EOI application below and replace documents if needed before the closing date.
                </p>
              </div>
              <span class="inline-flex items-center self-start sm:self-center px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold whitespace-nowrap tabular-nums">
                {{ state.remainingEdits() }} of {{ state.maxEdits() }} edit attempts left
              </span>
            </div>

            <div
              class="flex items-start gap-2.5 px-4 py-3 rounded-xl border text-xs leading-relaxed"
              [class.bg-amber-50]="state.remainingEdits() > 0"
              [class.border-amber-200]="state.remainingEdits() > 0"
              [class.text-amber-950]="state.remainingEdits() > 0"
              [class.bg-slate-100]="state.remainingEdits() === 0"
              [class.border-slate-200]="state.remainingEdits() === 0"
              [class.text-slate-700]="state.remainingEdits() === 0"
              role="alert"
            >
              <app-icon name="info-circle" size="sm" class="shrink-0 mt-0.5" [class.text-amber-700]="state.remainingEdits() > 0" [class.text-slate-500]="state.remainingEdits() === 0" />
              <p class="m-0">
                @if (state.remainingEdits() > 0) {
                  <strong class="font-semibold">Important — Document Replacement Only:</strong>
                  This submitted application can be edited a maximum of <strong>{{ state.maxEdits() }} times</strong>{{ state.schemeClosingDate() ? ' before the closing date (' + state.schemeClosingDate() + ')' : '' }}.
                  <strong>Only documents can be replaced</strong> — all other registration profile and EOI form particulars are read-only.
                  You currently have <strong>{{ state.remainingEdits() }} of {{ state.maxEdits() }}</strong> edit attempt{{ state.remainingEdits() === 1 ? '' : 's' }} remaining.
                } @else {
                  <strong class="font-semibold">Edit Limit Reached:</strong>
                  All <strong>{{ state.maxEdits() }} of {{ state.maxEdits() }}</strong> allowed edit attempts have been used. No further document replacements are permitted.
                }
              </p>
            </div>

            <app-step4-complete-preview />
          } @else {
            <div class="pb-3.5 border-b border-[#EADCE2] space-y-1">
              <div class="flex items-center gap-3">
                <span class="w-7 h-7 rounded-full bg-[#7C0E44] text-white font-bold flex items-center justify-center text-sm shadow-2xs shrink-0">
                  {{ state.currentStep() }}
                </span>
                <h2 class="text-base sm:text-[18px] font-bold text-[#7C0E44]">
                  {{ stepTitle() }}
                </h2>
              </div>
              <p class="text-xs sm:text-[13px] text-slate-500 pl-10">
                {{ stepSubtitle() }}
              </p>
            </div>

            @switch (state.currentStep()) {
              @case (1) { <app-step2-otr-profile /> }
              @case (2) { <app-step-scheme-custom-fields /> }
              @case (3) { <app-step3-upload-documents /> }
              @case (4) { <app-step4-complete-preview /> }
              @case (5) { <app-step1-processing-fee /> }
              @case (6) { <app-step5-emd-payment /> }
              @case (7) { <app-step6-receipts /> }
            }
          }
        </div>
        }

      </main>
      <!-- ====================================================================
           PROCESSING FEE PAYMENT SUCCESS MODAL
           ==================================================================== -->
      <app-payment-success-modal
        [isOpen]="state.showProcFeeSuccessModal()"
        title="Payment Successful"
        statusBadge="Payment Verified"
        [amount]="state.formattedProcessFee()"
        subtitle="Your EOI processing fee has been received and confirmed."
        [rows]="procFeeReceiptRows()"
        [showDownloadReceipt]="true"
        primaryLabel="Continue to EMD Payment"
        footerNote="Verified via Rajasthan Payment Platform (RPP) · Saved to Payment History"
        (downloadReceipt)="state.downloadProcessingFeeReceipt()"
        (closed)="state.closeProcFeeSuccessModal()"
      />

      <!-- ====================================================================
           EOI APPLICATION SUCCESSFULLY SUBMITTED POPUP MODAL
           ==================================================================== -->
      <app-payment-success-modal
        [isOpen]="state.showEmdSuccessModal()"
        [title]="state.emdPaid() ? 'Payment Successful' : 'Application Submitted'"
        [statusBadge]="state.emdPaid() ? 'EMD Paid · Application Submitted' : 'Application Submitted'"
        [amount]="state.emdPaid() ? state.formattedEmdFee() : ''"
        subtitle="Your Expression of Interest (EOI) application has been submitted successfully."
        [rows]="emdReceiptRows()"
        [showDownloadReceipt]="state.emdPaid() || state.emdExempted()"
        primaryLabel="View Receipts"
        footerNote="Verified via Rajasthan Payment Platform (RPP) · Saved to Payment History"
        (downloadReceipt)="state.downloadEmdReceipt()"
        (closed)="state.closeSuccessModalAndGoToStep6()"
      />

    </div>
  `
})
export class SchemeFormComponent {
  protected readonly state = inject(SchemeFormState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Title of the active step, taken from the stepper definition. */
  protected stepTitle(): string {
    return this.state.wizardSteps()[this.state.currentStep() - 1]?.label ?? '';
  }

  /** One-line description shown under the step title. */
  protected stepSubtitle(): string {
    const step = this.state.currentStep();
    if (step === 1) {
      return 'Verify the organisation, authorized signatory and bank details that will accompany your EOI application.';
    }
    if (step === this.state.stepIndexCustomFields()) {
      return 'Fill in the EOI application details: organisation, project authorized person, financials, training centres, placements and action plan.';
    }
    if (step === this.state.stepIndexDocuments()) {
      return 'Upload the required supporting documents in the supported format and size shown against each one.';
    }
    if (step === this.state.stepIndexPreview()) {
      return 'Please verify the information provided below before proceeding to the processing fee payment.';
    }
    if (step === this.state.stepIndexProcFee()) {
      return `As per RSLDC EOI guidelines, all applicants must pay the non-refundable processing fee of ${this.state.formattedProcessFee()} before submitting their proposal application.`;
    }
    if (step === this.state.stepIndexEmd()) {
      return 'Pay the refundable Earnest Money Deposit (EMD) to complete your application.';
    }
    return 'Download your receipts and acknowledgement for the submitted application.';
  }

  protected readonly procFeeReceiptRows = computed<PaymentReceiptRow[]>(() => {
    const rows: PaymentReceiptRow[] = [
      { label: 'Payment Reference No. (PRN)', value: this.state.procPaymentRef() || '-', numeric: true }
    ];
    const txnId = this.state.processFee()?.rppTxnId;
    if (txnId) {
      rows.push({ label: 'RPP Transaction ID', value: txnId, numeric: true });
    }
    rows.push(
      { label: 'Paid On', value: this.state.procFeeDate() || '-' },
      { label: 'Paid To', value: 'RSLDC, Govt. of Rajasthan' },
      { label: 'Amount Paid', value: this.state.formattedProcessFee(), numeric: true, highlight: 'emerald' }
    );
    return rows;
  });

  protected readonly emdReceiptRows = computed<PaymentReceiptRow[]>(() => {
    const rows: PaymentReceiptRow[] = [
      { label: 'EOI Submission Reference No.', value: this.state.eoiApplicationId() || '-', numeric: true, highlight: 'brand' },
      {
        label: 'EMD Payment Reference No.',
        value: this.state.emdRequired() ? this.state.emdPaymentRef() || '-' : 'Not payable',
        numeric: this.state.emdRequired()
      }
    ];
    const txnId = this.state.emd()?.rppTxnId;
    if (txnId) {
      rows.push({ label: 'RPP Transaction ID', value: txnId, numeric: true });
    }
    if (this.state.emdPaid()) {
      rows.push(
        { label: 'Paid On', value: this.state.emdPaidDate() || '-' },
        { label: 'Amount Paid', value: this.state.formattedEmdFee(), numeric: true, highlight: 'emerald' }
      );
    }
    return rows;
  });

  goBack(): void {
    if (this.state.isSubmittedEditMode()) {
      this.state.goToTenderStatus();
      return;
    }
    if (this.state.currentStep() > 1) {
      this.state.goToStep(this.state.currentStep() - 1);
    } else {
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
      if (returnUrl) {
        void this.router.navigateByUrl(returnUrl);
      } else {
        void this.router.navigate(['/tenders'], {
          queryParams: { viewRefNo: this.state.schemeRefNo() }
        });
      }
    }
  }
}
