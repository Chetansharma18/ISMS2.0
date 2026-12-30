import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  ButtonComponent, DetailFieldComponent, InputDirective, ModalComponent, SectionCardComponent, formatInr
} from '../../../shared';
import { BatchRecord } from '../../sdc/models/batch.model';
import { IpaAllocationService } from '../../sdc/services/ipa-allocation.service';
import { BatchPaymentMilestone, PaymentClaimRequest } from '../models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { MilestoneAction, milestoneAction, milestoneClaim } from '../utils/batch-payments.util';
import { PaymentMilestoneCardComponent } from './payment-milestone-card.component';

interface ClaimDialog {
  title: MilestoneAction | 'Claim Eligible Installments';
  milestones: readonly BatchPaymentMilestone[];
  claim?: PaymentClaimRequest;
}

@Component({
  selector: 'app-batch-payments',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, DetailFieldComponent, InputDirective, ModalComponent, PaymentMilestoneCardComponent, SectionCardComponent],
  template: `
    <div class="space-y-3">
      <app-section-card title="Payments &amp; Claims">
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <app-detail-field label="Batch code" [value]="batch().batchCode" />
          <app-detail-field label="Scheme" [value]="data().policy?.schemeName || batch().scheme || 'Scheme record missing'" />
          <app-detail-field label="Assigned policy version" [value]="policyVersion()" />
          <app-detail-field label="Sanction reference" [value]="sanctionReference() || 'Sanction reference missing'" />
        </div>
        @if (data().policyVersionId && !data().policy) {
          <p class="m-0 mt-4 text-xs text-amber-800" role="status">Payment policy record {{ data().policyVersionId }} is missing.</p>
        }
      </app-section-card>

      @if (combined().length > 1) {
        <div class="flex flex-wrap items-center gap-3">
          <button appButton size="sm" type="button" (click)="openCombined()">Claim Eligible Installments</button>
          <span class="text-xs text-slate-600">{{ combined().length }} installments eligible for one claim</span>
        </div>
      }
      @if (message()) {
        <p class="m-0 text-xs text-slate-700" role="status">{{ message() }}</p>
      }
      @for (row of rows(); track row.milestone.installmentRuleId) {
        <app-payment-milestone-card
          [milestone]="row.milestone"
          [action]="row.action"
          [unavailableReason]="row.unavailableReason"
          [showActions]="true"
          (actionSelected)="open(row.milestone, row.action, row.claim)"
        />
      } @empty {
        <app-section-card title="Payment milestones">
          <p class="m-0 text-xs text-slate-700">No installment milestone records were returned for {{ batch().batchCode }}.</p>
        </app-section-card>
      }
    </div>

    @if (dialog(); as selected) {
      <app-modal [title]="selected.title" [subtitle]="selected.claim?.claimNumber || batch().batchCode" [scrollBody]="true"
        [showClose]="selected.title !== 'View Claim'" (close)="dialog.set(null)">
        <div class="space-y-4 text-sm text-slate-700">
          @if (selected.claim; as claim) {
            <app-detail-field label="Claim status" [value]="claimStatus(claim.claimStatus)" />
            @if (claim.auditorRemarks) {
              <app-detail-field label="Auditor remarks" [value]="claim.auditorRemarks" />
            } @else if (selected.title === 'Respond to Query') {
              <p class="m-0 text-amber-800">Auditor query details are missing.</p>
            }
            @if (selected.title === 'View Claim' && claim.draftNote) {
              <app-detail-field label="Draft note" [value]="claim.draftNote" />
            }
          }
          <ul class="m-0 list-none space-y-2 p-0">
            @for (line of selected.claim?.lines ?? []; track line.claimLineId) {
              <li class="flex flex-wrap justify-between gap-2">
                <span>{{ line.installmentTitle }}</span>
                <span class="font-medium tabular-nums">{{ money(line.netPayableAmount) }}</span>
              </li>
            } @empty {
              @for (milestone of selected.milestones; track milestone.installmentRuleId) {
                <li class="flex flex-wrap justify-between gap-2">
                  <span>{{ milestone.installmentTitle }}</span>
                  <span class="font-medium tabular-nums">{{ money(milestone.claimableAmount) }}</span>
                </li>
              }
            }
          </ul>
          @if (selected.title !== 'View Claim') {
            <label class="block space-y-1 text-xs font-medium">
              <span>{{ selected.title === 'Respond to Query' ? 'Response draft' : 'Draft note (optional)' }}</span>
              <textarea appInput class="w-full" rows="3" maxlength="2000" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
            </label>
          }
          @if (dialogError()) {
            <p class="m-0 text-xs text-red-700" role="alert">{{ dialogError() }}</p>
          }
        </div>
        <ng-container modalFooter>
          @if (selected.title === 'View Claim') {
            <button appButton variant="outline" type="button" (click)="dialog.set(null)">Close</button>
          } @else {
            <button appButton type="button" [disabled]="selected.title === 'Respond to Query' && !note().trim()" (click)="save(selected)">
              {{ selected.title === 'Respond to Query' ? 'Save Response Draft' : 'Save Draft' }}
            </button>
          }
        </ng-container>
      </app-modal>
    }
  `
})
export class BatchPaymentsComponent {
  readonly batch = input.required<BatchRecord>();
  private readonly router = inject(Router);
  private readonly foundation = inject(SchemePaymentFoundationService);
  private readonly allocations = inject(IpaAllocationService);
  protected readonly data = computed(() => this.foundation.getBatchPayments(this.batch().id, this.batch().policyVersionId));
  protected readonly sanctionReference = computed(() => {
    const batch = this.batch();
    return batch.sanctionReference || this.data().assignment?.sanctionReference ||
      (batch.ipaId ? this.allocations.getSanctionReference(batch.ipaId) : undefined);
  });
  protected readonly policyVersion = computed(() => {
    const { policyVersionId, policy } = this.data();
    return policy ? `v${policy.versionNumber} · ${policy.policyVersionId}` : policyVersionId || 'Policy assignment missing';
  });
  protected readonly rows = computed(() => {
    const { policy, milestones, claims } = this.data();
    const canPrepare = !!policy && !!this.data().assignment?.sanctionReference && this.foundation.isPreviewMode();
    return milestones.map(milestone => {
      const claim = milestoneClaim(milestone, claims);
      const action = milestoneAction(milestone, claim, canPrepare);
      const missingClaim = !claim && ['CLAIMED', 'SETTLED'].includes(milestone.milestoneStatus);
      return { milestone, claim, action, unavailableReason: missingClaim ? 'Claim record missing for this installment.' : '' };
    });
  });
  protected readonly combined = computed(() => this.data().policy?.allowCombinedClaims
    ? this.rows().filter(row => row.action === 'Prepare Claim').map(row => row.milestone)
    : []);
  protected readonly dialog = signal<ClaimDialog | null>(null);
  protected readonly note = signal('');
  protected readonly message = signal('');
  protected readonly dialogError = signal('');
  protected readonly money = formatInr;

  protected claimStatus(status: string): string {
    const words = status.toLowerCase().replaceAll('_', ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  protected open(milestone: BatchPaymentMilestone, title: MilestoneAction | null, claim?: PaymentClaimRequest): void {
    if (!title) return;
    const batchId = this.batch().id;
    if (claim && (title === 'Continue Draft' || title === 'View Claim' || title === 'Respond to Query')) {
      this.router.navigate(['/batches', batchId, 'claims', claim.claimId], {
        queryParams: {
          mode: title === 'View Claim' ? 'view' : title === 'Respond to Query' ? 'query' : 'edit'
        }
      });
      return;
    }
    this.router.navigate(['/batches', batchId, 'claims', 'new'], {
      queryParams: { installmentId: milestone.installmentRuleId }
    });
  }

  protected openCombined(): void {
    this.router.navigate(['/batches', this.batch().id, 'claims', 'new'], {
      queryParams: { combined: 'true' }
    });
  }

  protected save(selected: ClaimDialog): void {
    const batch = this.batch();
    const note = this.note().trim();
    const { title, claim, milestones } = selected;
    let saved = false;
    if (title === 'Prepare Claim' || title === 'Claim Eligible Installments') {
      saved = this.foundation.saveTpDraft(batch.id, milestones.map(m => m.installmentRuleId), batch.tpName, note);
    } else if (claim && (title === 'Continue Draft' || (title === 'Respond to Query' && note))) {
      saved = this.foundation.saveTpClaimNote(batch.id, claim.claimId, title, note);
    }
    if (!saved) {
      this.dialogError.set('The draft could not be saved. Check the current claim state and try again.');
      return;
    }
    this.message.set(title === 'Respond to Query' ? 'Response draft saved in this browser.' : 'Claim draft saved in this browser.');
    this.dialog.set(null);
  }
}
