// ui-guard-allow: page-frame - the Apply-for-EOI wizard has its own stepper layout
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { StepperComponent } from '../../../../shared/components/stepper/stepper.component';
<<<<<<< HEAD
import {
  ButtonComponent,
  PageHeaderComponent,
  PaymentSuccessModalComponent,
  type PaymentReceiptRow
} from '../../../../shared';
import { SkeletonComponent } from '../../../../shared';
=======
import { ButtonComponent, IconComponent, LoaderComponent, PageHeaderComponent } from '../../../../shared';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
<<<<<<< HEAD
=======
    IconComponent,
    LoaderComponent,
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
    <div class="min-h-screen bg-white flex flex-col selection:bg-[#0B2A6B] selection:text-white font-sans text-slate-800" >

      <main class="flex-1 w-full px-4 sm:px-5 lg:px-6 pb-6">

        <!-- Sticky Top Bar: Page Header + Scheme Info Strip + Stepper -->
        <div class="sticky top-0 z-30 bg-white/95 backdrop-blur-xs -mx-4 sm:-mx-5 lg:-mx-6 px-4 sm:px-5 lg:px-6 pt-3 pb-3 mb-5 border-b border-[#E4E7F1] space-y-2.5">
          <app-page-header
            title="Apply for EOI"
            [showBack]="true"
            backTitle="Back to Active EOI"
            (back)="goBack()"
          />

          @if (!state.loading() && !state.loadError() && state.application()) {
            <app-scheme-header-card />

            <app-stepper
              variant="wizard"
              ariaLabel="EOI Application Steps"
              [steps]="state.wizardSteps()"
              [currentStep]="state.currentStep()"
              [completedSteps]="state.completedWizardSteps()"
              [strictCompletion]="true"
              (stepClick)="state.goToStep($event)"
            ></app-stepper>
          }
        </div>

        @if (state.loading()) {
<<<<<<< HEAD
          <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6">
            <app-skeleton shape="form" [items]="6" label="Opening your application" />
=======
          <div class="rounded-xl border border-[#E4E7F1] bg-white">
            <app-loader mode="page" messageKey="loadingPage" />
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
          </div>
        } @else if (state.loadError() || !state.application()) {
          <div class="p-5 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-700 space-y-3" role="alert">
            <p class="font-semibold">{{ state.loadError() || 'Your application could not be opened.' }}</p>
            <button appButton variant="outline" size="sm" (click)="goBack()">Back to Active EOI</button>
          </div>
        } @else {
        <!-- 3. Main form card: numbered step title + the active step -->
        <div class="bg-white rounded-xl border border-[#E4E7F1] shadow-xs p-5 sm:p-7 space-y-6">

          <div class="pb-3.5 border-b border-[#E4E7F1] space-y-1">
            <div class="flex items-center gap-3">
              <span class="w-7 h-7 rounded-full bg-[#0B2A6B] text-white font-bold flex items-center justify-center text-sm shadow-2xs shrink-0">
                {{ state.currentStep() }}
              </span>
<<<<<<< HEAD
              <h2 class="text-base sm:text-[18px] font-bold text-[#7C0E44]">
=======
              <h2 class="text-base sm:text-[18px] font-bold text-[#0B2A6B] m-0">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
        </div>
        }

      </main>
      <!-- ====================================================================
           PROCESSING FEE PAYMENT SUCCESS MODAL
           ==================================================================== -->
      <app-payment-success-modal
        [isOpen]="state.showProcFeeSuccessModal()"
<<<<<<< HEAD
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
=======
        accentBarClass="bg-emerald-600"
        [showCloseButton]="false"
        [closeOnBackdrop]="false"
        maxWidthClass="max-w-md"
        primaryLabel=""
        secondaryLabel=""
        (close)="keepOpen()"
      >
        <div class="text-center space-y-5">
          <!-- Success Icon -->
          <div class="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner ring-4 ring-emerald-50">
            <app-icon name="check" size="2xl" [stroke]="3" />
          </div>

          <!-- Title & Subtitle -->
          <div class="space-y-1.5">
            <h3 class="text-xl sm:text-2xl font-black text-slate-900 m-0">
              Payment Successful
            </h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed m-0">
              Processing fee of <strong class="text-slate-900">{{ state.formattedProcessFee() }}</strong> has been paid.
            </p>
          </div>

          <!-- Payment summary -->
          <div class="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs space-y-2.5">
            <div class="flex items-center justify-between pb-2 border-b border-slate-200">
              <span class="text-slate-500 text-[11px] font-medium">Payment Reference No. (PRN)</span>
              <span class="tabular-nums font-semibold text-slate-800 text-xs">{{ state.procPaymentRef() }}</span>
            </div>
            <div class="flex items-center justify-between pb-2 border-b border-slate-200">
              <span class="text-slate-500 text-[11px] font-medium">Paid On</span>
              <span class="font-semibold text-slate-800 text-xs">{{ state.procFeeDate() }}</span>
            </div>
            <div class="flex items-center justify-between pt-1">
              <span class="font-bold text-slate-700 text-xs">Amount Paid</span>
              <span class="font-black text-emerald-700 text-sm">{{ state.formattedProcessFee() }}</span>
            </div>
          </div>

          <div class="flex justify-center">
            <app-loader mode="inline" size="sm" text="Taking you to EMD Payment..." />
          </div>
        </div>
      </app-action-modal>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

      <!-- ====================================================================
           EOI APPLICATION SUCCESSFULLY SUBMITTED POPUP MODAL
           ==================================================================== -->
      <app-payment-success-modal
        [isOpen]="state.showEmdSuccessModal()"
<<<<<<< HEAD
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
=======
        accentBarClass="bg-emerald-600"
        [showCloseButton]="false"
        [closeOnBackdrop]="false"
        maxWidthClass="max-w-md"
        primaryLabel=""
        secondaryLabel=""
        (close)="keepOpen()"
      >
        <div class="text-center space-y-5">
          <div class="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner ring-4 ring-emerald-50">
            <app-icon name="check" size="2xl" [stroke]="3" />
          </div>

          <div class="space-y-1.5">
            <h3 class="text-xl sm:text-2xl font-black text-slate-900 m-0">Application Submitted</h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed m-0">
              Your EOI application has been submitted.
            </p>
          </div>

          <div class="p-4 bg-slate-50 border border-slate-200 rounded-xl text-left text-xs space-y-2.5">
            <div class="flex items-center justify-between gap-3 pb-2 border-b border-slate-200">
              <span class="text-slate-500 text-[11px] font-medium">EMD Payment Reference No.</span>
              <span class="tabular-nums font-semibold text-slate-800 text-xs">{{ state.emdRequired() ? state.emdPaymentRef() : 'Not payable' }}</span>
            </div>
            <div class="flex items-center justify-between gap-3 pt-1">
              <span class="text-slate-500 text-[11px] font-medium">EOI Submission Reference No.</span>
              <span class="tabular-nums font-semibold text-navy text-xs select-all">{{ state.eoiApplicationId() }}</span>
            </div>
          </div>

          <div class="flex justify-center">
            <app-loader mode="inline" size="sm" text="Taking you to your receipts..." />
          </div>
        </div>
      </app-action-modal>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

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
