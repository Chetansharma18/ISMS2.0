import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, IconComponent } from '../../../../../shared';
import { OtrReviewComponent } from '../../../../registration/parts/otr-review.component';
import { SchemeFormState } from '../scheme-form.state';
import { PROFILE_STEP_KEYS, stepDone } from '../eoi-apply.util';

/**
 * Step 1: Registration Profile. The backend copies the applicant's submitted Organization Registration Form into the
 * application (organisation, authorized person, bank details); it is shown read-only with the OTR form layout.
 */
@Component({
  selector: 'app-step2-otr-profile',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonComponent, IconComponent, OtrReviewComponent],
  host: { class: 'block' },
  template: `
    <div class="space-y-6">

      <div class="flex items-start sm:items-center gap-3 p-3.5 sm:p-4 bg-[#F8F9FD] border border-[#E4E7F1] rounded-xl shadow-xs">
        <div class="w-8.5 h-8.5 rounded-lg flex items-center justify-center shrink-0 bg-[#FDEEF4] text-[#0B2A6B]">
          <app-icon name="lock" size="sm" [stroke]="2" />
        </div>
        <div class="min-w-0">
<<<<<<< HEAD
          <div class="text-xs sm:text-sm font-bold text-[#7C0E44] leading-tight">Registration Profile Verification</div>
          <p class="text-xs text-slate-500 mt-0.5">
            Profile details are taken from your Organization Registration Form
=======
          <div class="text-xs sm:text-sm font-bold text-[#0B2A6B] leading-tight">Registration Profile Verification</div>
          <p class="text-xs text-slate-500 m-0 mt-0.5">
            Profile details are taken from your One-Time Registration (OTR)
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            @if (state.application()?.otrReferenceNo; as ref) { <span class="tabular-nums font-medium">({{ ref }})</span> }
            and are locked for this application. To change them, update your Organization Registration Form.
          </p>
        </div>
      </div>

      @if (incomplete().length > 0) {
        <div class="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1" role="alert">
          <p class="font-semibold">Your Organization Registration Form is missing: {{ incomplete().join(', ') }}.</p>
          <p>Complete it in <a routerLink="/registration" class="font-semibold underline">Organization Registration Form</a>, then reopen this application.</p>
        </div>
      }

      @if (state.otrForm(); as form) {
        <app-otr-review
          [form]="form"
          [values]="state.profileValues()"
          [documents]="state.profileDocuments()"
          [readOnly]="true"
          (viewDocument)="state.viewProfileDocument($event)"
        />
      } @else {
        <p class="text-xs text-slate-500 italic">The Organization Registration Form could not be loaded, so the profile cannot be shown. Reload the page to try again.</p>
      }

      <div class="pt-4 border-t border-[#E4E7F1] flex items-center justify-end gap-3">
        <button appButton size="lg" (click)="state.saveAndProceedToDocuments()">
          Next &rarr;
        </button>
      </div>
    </div>
  `
})
export class Step2OtrProfileComponent {
  protected readonly state = inject(SchemeFormState);

  /** OTR sections the backend did not find (they block submission). */
  protected readonly incomplete = computed(() => {
    const app = this.state.application();
    return (app?.steps ?? [])
      .filter(s => (PROFILE_STEP_KEYS as readonly string[]).includes(s.key) && !stepDone(app, s.key))
      .map(s => s.title);
  });
}
