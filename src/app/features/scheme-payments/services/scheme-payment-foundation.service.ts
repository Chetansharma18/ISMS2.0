import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { SCHEME_PAYMENT_PREVIEW_SCENARIOS } from '../../../core/mock/data/scheme-payments.mock';
import { StorageService } from '../../../core/services/storage.service';
import {
  BatchPaymentMilestone,
  ClaimAmountBreakdown,
  ClaimDeduction,
  ClaimRevisionSnapshot,
  ClaimSettlementLineAllocation,
  DeductionCategory,
  MappedFinancialComponentRow,
  MappedSchemeDetails,
  PaymentClaimRequest,
  PaymentClaimLine,
  PenaltyCalculationBase,
  SchemePaymentPolicyVersion,
  SchemePaymentPreviewScenario
} from '../models/scheme-payment.model';
import { calculateClaimBreakdown } from '../utils/payment-breakdown.util';
import { milestoneAction, milestoneClaim } from '../utils/batch-payments.util';
import { ClaimVerificationFilterState } from '../utils/claim-verification.util';

const TP_CLAIM_DRAFTS = 'isms_tp_payment_claim_drafts';

/**
 * Stage 0 centralized foundation service for the Scheme-wise Payment Module.
 *
 * - Keeps preview/test scenarios strictly gated to non-production development/test mode.
 * - Exposes distinct policy versions, batch milestones, claim requests (with multi-line combined claims),
 *   and a single shared calculation breakdown across TP, Auditor, and Finance screens.
 */
@Injectable({ providedIn: 'root' })
export class SchemePaymentFoundationService {
  private readonly storage = inject(StorageService);
  readonly isPreviewMode = computed<boolean>(
    () => !environment.production
  );

  readonly scenarios = signal<readonly SchemePaymentPreviewScenario[]>(
    !environment.production ? SCHEME_PAYMENT_PREVIEW_SCENARIOS : []
  );

  readonly policies = computed<readonly SchemePaymentPolicyVersion[]>(() =>
    this.scenarios().map(s => s.policy)
  );

  readonly milestones = computed<readonly BatchPaymentMilestone[]>(() =>
    this.scenarios().flatMap(s => s.milestones)
  );

  readonly claims = computed<readonly PaymentClaimRequest[]>(() =>
    this.scenarios().flatMap(s => s.claims)
  );

  private readonly localClaims = signal<readonly PaymentClaimRequest[]>(
    !environment.production ? this.readLocalClaims() : []
  );

  readonly loading = signal<boolean>(false);

  getBreakdown(claim: PaymentClaimRequest): ClaimAmountBreakdown {
    return calculateClaimBreakdown(claim.lines, claim.deductions);
  }

  getPolicyById(policyVersionId: string): SchemePaymentPolicyVersion | undefined {
    return this.policies().find(p => p.policyVersionId === policyVersionId);
  }

  /**
   * Resolves read-only scheme category, beneficiary groups, and financial component mappings
   * from verified scheme/IPA configuration. Never falls back to invented rates (e.g. ₹45/hr)
   * and never turns missing mappings into ₹0.
   */
  getMappedSchemeDetails(schemeId: string, previewScenarioId?: string | null): MappedSchemeDetails | null {
    if (!schemeId) return null;
    const scenario = previewScenarioId
      ? this.scenarios().find(s => s.scenarioId === previewScenarioId)
      : this.scenarios().find(s => s.policy.schemeId === schemeId);
    const refPolicy = this.policies().find(p => p.schemeId === schemeId);
    if (!refPolicy) return null;

    const code = refPolicy.schemeCode.toUpperCase();
    const assignment = scenario?.policy.schemeId === schemeId ? scenario.assignment : undefined;
    const sanctionReference = assignment?.sanctionReference ?? null;

    if (code === 'SAMARTH') {
      const components: MappedFinancialComponentRow[] = [
        {
          component: 'Training Cost',
          state: 'RESOLVED_FROM_IPA',
          rateOrCap: null,
          unit: 'per trainee-hour',
          source: 'Resolved from the batch’s approved IPA'
        },
        {
          component: 'Hostel / Boarding Cost',
          state: 'NOT_APPLICABLE',
          rateOrCap: null,
          unit: 'per trainee-day',
          source: 'Scheme Guidelines (Non-Residential)'
        },
        {
          component: 'Toolkit Cost',
          state: 'MAPPING_UNAVAILABLE',
          rateOrCap: null,
          unit: 'per trainee',
          source: 'Scheme Component Mapping Pending'
        },
        {
          component: 'Placement Incentive',
          state: 'NOT_APPLICABLE',
          rateOrCap: null,
          unit: 'per placed candidate',
          source: 'Scheme Guidelines'
        }
      ];
      return {
        schemeId: refPolicy.schemeId,
        schemeCode: refPolicy.schemeCode,
        schemeName: refPolicy.schemeName,
        schemeCategory: refPolicy.schemeCategory,
        beneficiaryGroups: refPolicy.eligibleCategories ?? ['SC/ST', 'Women', 'General (Youth)'],
        payoutBasisLabel: 'Tranche % of IPA-approved training cost',
        components,
        hasCategorySpecificRates: false,
        ipaReference: assignment ? `IPA-${assignment.batchId}` : null,
        sanctionReference
      };
    }

    if (code === 'NARI_SHAKTI') {
      const components: MappedFinancialComponentRow[] = [
        {
          component: 'Training Cost (Category A)',
          state: 'CATEGORY_RATE',
          rateOrCap: 46.5,
          unit: 'per trainee-hour',
          source: 'Approved Scheme Category Norm',
          applicability: 'Category A Trades'
        },
        {
          component: 'Training Cost (Category B)',
          state: 'CATEGORY_RATE',
          rateOrCap: 42,
          unit: 'per trainee-hour',
          source: 'Approved Scheme Category Norm',
          applicability: 'Category B Trades'
        },
        {
          component: 'Hostel / Boarding Cost',
          state: 'NOT_APPLICABLE',
          rateOrCap: null,
          unit: 'per trainee-day',
          source: 'Scheme Guidelines (Non-Residential)',
          applicability: 'All Categories'
        },
        {
          component: 'Toolkit Cost',
          state: 'SCHEME_RATE',
          rateOrCap: 1500,
          unit: 'per trainee',
          source: 'Scheme Master Component Cap',
          applicability: 'Eligible Certified Trainees'
        }
      ];
      return {
        schemeId: refPolicy.schemeId,
        schemeCode: refPolicy.schemeCode,
        schemeName: refPolicy.schemeName,
        schemeCategory: refPolicy.schemeCategory,
        beneficiaryGroups: refPolicy.eligibleCategories ?? ['Women', 'SHG Members'],
        payoutBasisLabel: 'Category-wise approved rate & outcome milestones',
        components,
        hasCategorySpecificRates: true,
        ipaReference: assignment ? `IPA-${assignment.batchId}` : null,
        sanctionReference
      };
    }

    // Other schemes (e.g. illustrative test scheme or unmapped backend scheme): never invent ₹45 or ₹0
    const components: MappedFinancialComponentRow[] = [
      {
        component: 'Training Cost',
        state: 'RESOLVED_FROM_IPA',
        rateOrCap: null,
        unit: 'per trainee-hour',
        source: 'Resolved from the batch’s approved IPA'
      },
      {
        component: 'Hostel / Boarding Cost',
        state: 'MAPPING_UNAVAILABLE',
        rateOrCap: null,
        unit: 'per trainee-day',
        source: 'Scheme Component Mapping Unavailable'
      },
      {
        component: 'Toolkit Cost',
        state: 'MAPPING_UNAVAILABLE',
        rateOrCap: null,
        unit: 'per trainee',
        source: 'Scheme Component Mapping Unavailable'
      }
    ];
    return {
      schemeId: refPolicy.schemeId,
      schemeCode: refPolicy.schemeCode,
      schemeName: refPolicy.schemeName,
      schemeCategory: refPolicy.schemeCategory,
      beneficiaryGroups: refPolicy.eligibleCategories ?? [refPolicy.schemeCategory || 'General'],
      payoutBasisLabel: 'Configured installment split on verified sanction',
      components,
      hasCategorySpecificRates: false,
      ipaReference: assignment ? `IPA-${assignment.batchId}` : null,
      sanctionReference
    };
  }

  getBatchPayments(batchId: string, assignedVersionId?: string | null) {
    const assignment = this.scenarios().find(s => s.assignment?.batchId === batchId)?.assignment;
    const policyVersionId = assignedVersionId || assignment?.policyVersionId;
    const policy = policyVersionId ? this.getPolicyById(policyVersionId) : undefined;
    const milestones = this.milestones()
      .filter(m => m.batchId === batchId && (!policyVersionId || m.policyVersionId === policyVersionId))
      .sort((a, b) => a.sequence - b.sequence);
    return { assignment, policyVersionId, policy, milestones, claims: this.claimsForBatch(batchId, this.localClaims()) };
  }

  saveTpDraft(batchId: string, installmentIds: readonly string[], tpName: string, note: string): boolean {
    if (!this.isPreviewMode() || !installmentIds.length) return false;
    const { assignment, policy, milestones } = this.getBatchPayments(batchId);
    if (!assignment?.sanctionReference || !policy) return false;

    const selected = milestones.filter(m => installmentIds.includes(m.installmentRuleId));
    if (selected.length !== installmentIds.length || (selected.length > 1 && !policy.allowCombinedClaims)) return false;

    const local = this.readLocalClaims();
    const claims = this.claimsForBatch(batchId, local);
    if (!selected.every(m => milestoneAction(m, milestoneClaim(m, claims), true) === 'Prepare Claim')) return false;

    const first = selected[0];
    const claimId = globalThis.crypto.randomUUID();
    const lines: PaymentClaimLine[] = selected.map(m => ({
      claimLineId: globalThis.crypto.randomUUID(),
      claimId,
      installmentRuleId: m.installmentRuleId,
      installmentCode: policy.installmentRules.find(rule => rule.installmentRuleId === m.installmentRuleId)?.code ?? '',
      installmentTitle: m.installmentTitle,
      sequence: m.sequence,
      percentage: m.percentage,
      grossAmount: m.claimableAmount,
      deductionAmount: 0,
      netPayableAmount: m.claimableAmount,
      lineStatus: 'PENDING'
    }));
    return this.saveLocalClaim(local, {
      claimId,
      claimNumber: 'Draft ' + claimId.slice(0, 8).toUpperCase(),
      schemeId: first.schemeId,
      schemeName: first.schemeName,
      schemeCategory: first.schemeCategory,
      policyVersionId: policy.policyVersionId,
      batchId,
      batchCode: first.batchCode,
      tpId: '',
      tpName,
      isCombinedClaim: lines.length > 1,
      lines,
      deductions: [],
      breakdown: calculateClaimBreakdown(lines, []),
      documents: [],
      claimStatus: 'DRAFT',
      settlement: { settlementId: '', claimId, settlementStatus: 'NOT_STARTED' },
      availableActions: ['SUBMIT'],
      eligibilityReasons: selected.flatMap(m => m.eligibilityReasons),
      draftNote: note,
      isPreview: true,
      isTestData: policy.isTestData
    });
  }

  saveTpClaimNote(batchId: string, claimId: string, mode: 'Continue Draft' | 'Respond to Query', note: string): boolean {
    if (!this.isPreviewMode()) return false;
    const local = this.readLocalClaims();
    const claim = this.claimsForBatch(batchId, local).find(c => c.claimId === claimId);
    if (!claim) return false;
    if (mode === 'Continue Draft' && claim.claimStatus === 'DRAFT' && claim.availableActions.includes('SUBMIT')) {
      return this.saveLocalClaim(local, { ...claim, draftNote: note });
    }
    if (mode === 'Respond to Query' && claim.claimStatus === 'QUERY_RAISED' && claim.availableActions.includes('RESUBMIT')) {
      return this.saveLocalClaim(local, { ...claim, queryResponseDraft: note });
    }
    return false;
  }

  private claimsForBatch(batchId: string, local: readonly PaymentClaimRequest[]): PaymentClaimRequest[] {
    const saved = local.filter(c => c.batchId === batchId);
    return [
      ...saved,
      ...this.claims().filter(c => c.batchId === batchId && !saved.some(draft => draft.claimId === c.claimId))
    ];
  }

  private readLocalClaims(): readonly PaymentClaimRequest[] {
    return this.storage.getItem<PaymentClaimRequest[]>(TP_CLAIM_DRAFTS) ?? [];
  }

  private saveLocalClaim(local: readonly PaymentClaimRequest[], claim: PaymentClaimRequest): boolean {
    this.storage.setItem(TP_CLAIM_DRAFTS, [claim, ...local.filter(c => c.claimId !== claim.claimId)]);
    const saved = this.readLocalClaims();
    this.localClaims.set(saved);
    return saved.some(c => c.claimId === claim.claimId &&
      c.draftNote === claim.draftNote && c.queryResponseDraft === claim.queryResponseDraft);
  }

  getClaimById(claimId: string): PaymentClaimRequest | undefined {
    return this.localClaims().find(c => c.claimId === claimId)
      ?? this.claims().find(c => c.claimId === claimId);
  }

  readonly verificationQueueState = signal<ClaimVerificationFilterState>({
    search: '',
    scheme: '',
    date: '',
    status: 'ALL',
    page: 1
  });

  setVerificationQueueState(patch: Partial<ClaimVerificationFilterState>): void {
    this.verificationQueueState.update(prev => ({ ...prev, ...patch }));
  }

  resetVerificationQueueState(): void {
    this.verificationQueueState.set({
      search: '',
      scheme: '',
      date: '',
      status: 'ALL',
      page: 1
    });
  }

  getVerificationQueueClaims(): readonly PaymentClaimRequest[] {
    const local = this.localClaims();
    const merged = [
      ...local,
      ...this.claims().filter(c => !local.some(l => l.claimId === c.claimId))
    ];
    return merged.filter(c => c.claimStatus !== 'DRAFT');
  }

  raiseAuditorQueryForLine(
    claimId: string,
    claimLineId: string,
    input: {
      targetKind: 'document' | 'field';
      targetKey: string;
      targetLabel: string;
      message: string;
    }
  ): { ok: true; claim: PaymentClaimRequest } | { ok: false; error: string } {
    const claim = this.getClaimById(claimId);
    if (!claim) return { ok: false, error: 'Claim not found.' };
    if (!input.message.trim()) return { ok: false, error: 'Correction message is required.' };

    const policy = this.getPolicyById(claim.policyVersionId);
    const maxQueries = policy?.maxQueryCount ?? 3;
    const usedQueries = claim.revisions?.length ?? 0;
    if (usedQueries >= maxQueries) {
      return {
        ok: false,
        error: `Maximum query/resubmission limit (${maxQueries}) reached under this scheme policy.`
      };
    }

    const now = new Date();
    const deadlineDays = policy?.queryResponseDays ?? 7;
    const deadlineAt = new Date(now.getTime() + deadlineDays * 86400000).toISOString().slice(0, 10);
    const lines = claim.lines.map(l =>
      l.claimLineId === claimLineId ? { ...l, lineStatus: 'QUERY_RAISED' as const } : l
    );

    const updated: PaymentClaimRequest = {
      ...claim,
      claimStatus: 'QUERY_RAISED',
      lines,
      auditorRemarks: input.message.trim(),
      auditorQuery: {
        claimLineId,
        question: input.message.trim(),
        raisedBy: 'Auditor',
        raisedAt: now.toISOString(),
        responseDeadlineAt: deadlineAt,
        affectedTarget: {
          kind: input.targetKind,
          key: input.targetKey,
          label: input.targetLabel
        }
      },
      availableActions: ['RESUBMIT', 'VIEW_DOCUMENTS']
    };
    this.saveLocalClaim(this.readLocalClaims(), updated);
    return { ok: true, claim: updated };
  }

  addAuditorPenaltyForLine(
    claimId: string,
    claimLineId: string,
    input: {
      category: DeductionCategory;
      mode: 'FIXED' | 'PERCENTAGE';
      calculationBase: PenaltyCalculationBase;
      value: number;
      reason: string;
      supportingProofName?: string;
    }
  ): { ok: true; claim: PaymentClaimRequest; amount: number } | { ok: false; error: string } {
    const claim = this.getClaimById(claimId);
    if (!claim) return { ok: false, error: 'Claim not found.' };
    const line = claim.lines.find(l => l.claimLineId === claimLineId);
    if (!line) return { ok: false, error: 'Selected installment line not found.' };
    if (!input.reason.trim()) return { ok: false, error: 'Deduction reason is required.' };
    if (!Number.isFinite(input.value) || input.value <= 0) {
      return { ok: false, error: 'Enter a valid positive amount or percentage.' };
    }

    const computedAmount = this.computeDeductionAmount(line, input.mode, input.calculationBase, input.value);
    const deduction: ClaimDeduction = {
      deductionId: `ded-${Date.now()}`,
      claimId,
      claimLineId,
      category: input.category,
      reason: input.reason.trim(),
      amount: computedAmount,
      mode: input.mode,
      calculationBase: input.calculationBase,
      rateOrAmount: input.value,
      supportingProofName: input.supportingProofName,
      addedByRole: 'AUDITOR',
      addedAt: new Date().toISOString()
    };

    const deductions = [...claim.deductions, deduction];
    const lineDeductionTotal = deductions
      .filter(d => d.claimLineId === claimLineId)
      .reduce((sum, d) => sum + d.amount, 0);

    const lines = claim.lines.map(l =>
      l.claimLineId === claimLineId
        ? {
          ...l,
          deductionAmount: lineDeductionTotal,
          netPayableAmount: Math.max(0, l.grossAmount - lineDeductionTotal)
        }
        : l
    );

    const updated: PaymentClaimRequest = {
      ...claim,
      deductions,
      lines,
      breakdown: calculateClaimBreakdown(lines, deductions)
    };
    this.saveLocalClaim(this.readLocalClaims(), updated);
    return { ok: true, claim: updated, amount: computedAmount };
  }

  approveLineForPayment(
    claimId: string,
    claimLineId: string
  ): { ok: true; claim: PaymentClaimRequest } | { ok: false; error: string } {
    const claim = this.getClaimById(claimId);
    if (!claim) return { ok: false, error: 'Claim not found.' };
    if (claim.settlement.settlementStatus === 'SETTLED') {
      return { ok: false, error: 'Claim is already settled and cannot be modified.' };
    }
    const target = claim.lines.find(l => l.claimLineId === claimLineId);
    if (!target) return { ok: false, error: 'Selected installment line not found.' };

    const policy = this.getPolicyById(claim.policyVersionId);
    const rule = policy?.installmentRules.find(r => r.installmentRuleId === target.installmentRuleId);
    if (rule?.dependsOnPrevious) {
      const priorIncomplete = claim.lines.find(
        l => l.sequence < target.sequence && l.lineStatus !== 'APPROVED'
      );
      if (priorIncomplete) {
        return {
          ok: false,
          error: `Review order requires "${priorIncomplete.installmentTitle}" to be approved before "${target.installmentTitle}".`
        };
      }
    }

    const lines = claim.lines.map(l =>
      l.claimLineId === claimLineId ? { ...l, lineStatus: 'APPROVED' as const } : l
    );
    const allApproved = lines.every(l => l.lineStatus === 'APPROVED');

    const updated: PaymentClaimRequest = {
      ...claim,
      lines,
      claimStatus: allApproved ? 'APPROVED_FOR_PAYMENT' : claim.claimStatus,
      availableActions: allApproved ? ['INITIATE_SETTLEMENT', 'VIEW_DOCUMENTS'] : claim.availableActions
    };
    this.saveLocalClaim(this.readLocalClaims(), updated);
    return { ok: true, claim: updated };
  }

  computeDeductionAmount(
    line: PaymentClaimLine,
    mode: 'FIXED' | 'PERCENTAGE',
    base: PenaltyCalculationBase,
    value: number
  ): number {
    if (!Number.isFinite(value) || value <= 0) return 0;
    if (mode === 'FIXED') return Math.round(value);
    const baseAmount =
      base === 'ELIGIBLE_CLAIM_AMOUNT'
        ? Math.max(0, line.grossAmount - line.deductionAmount)
        : line.grossAmount;
    return Math.round((baseAmount * value) / 100);
  }

  computeClaimSettlementSummary(claim: PaymentClaimRequest): {
    approvedLines: readonly PaymentClaimLine[];
    gross: number;
    previousReleasesCredited: number;
    balanceBeforeDeduction: number;
    penalties: number;
    approvedNet: number;
    dependencyMessage: string;
    isBlockedByDependency: boolean;
    eligibleForAdjustmentSettlement: boolean;
    isPendingOrUncertainTransfer: boolean;
  } {
    const approvedLines = claim.lines.filter(l => l.lineStatus === 'APPROVED');
    const sourceLines = approvedLines.length > 0 ? approvedLines : claim.lines;
    const gross = sourceLines.reduce((sum, l) => sum + l.grossAmount, 0);
    const previousReleasesCredited = claim.settlement.previousReleasesCredited ?? 0;
    const balanceBeforeDeduction = Math.max(0, gross - previousReleasesCredited);
    const lineDeductions = sourceLines.reduce((sum, l) => sum + l.deductionAmount, 0);
    const claimLevelDeductions = claim.deductions
      .filter(d => !d.claimLineId)
      .reduce((sum, d) => sum + d.amount, 0);
    const penalties = lineDeductions + claimLevelDeductions;
    const approvedNet = Math.max(0, balanceBeforeDeduction - penalties);

    const pendingPriorLine = claim.lines.find(
      l => l.lineStatus !== 'APPROVED' && approvedLines.some(a => a.sequence > l.sequence)
    );
    const isPendingOrUncertainTransfer =
      claim.settlement.settlementStatus === 'PROCESSING' ||
      claim.settlement.settlementStatus === 'QUEUED' ||
      Boolean(claim.settlement.reconciliationRequired);

    const isBlockedByDependency = Boolean(pendingPriorLine) || isPendingOrUncertainTransfer;
    const dependencyMessage = isPendingOrUncertainTransfer
      ? 'Pending/uncertain transfer requires reconciliation before retrying.'
      : pendingPriorLine
        ? `Awaiting approval of ${pendingPriorLine.installmentTitle}`
        : 'Ready for settlement';

    const eligibleForAdjustmentSettlement =
      approvedLines.length > 0 && approvedNet === 0 && gross > 0 && previousReleasesCredited + penalties >= gross;

    return {
      approvedLines,
      gross,
      previousReleasesCredited,
      balanceBeforeDeduction,
      penalties,
      approvedNet,
      dependencyMessage,
      isBlockedByDependency,
      eligibleForAdjustmentSettlement,
      isPendingOrUncertainTransfer
    };
  }

  getAwaitingSettlementClaims(): readonly PaymentClaimRequest[] {
    const local = this.localClaims();
    const merged = [
      ...local,
      ...this.claims().filter(c => !local.some(l => l.claimId === c.claimId))
    ];
    return merged.filter(
      c =>
        c.settlement.settlementStatus !== 'SETTLED' &&
        (c.claimStatus === 'APPROVED_FOR_PAYMENT' ||
          c.lines.some(l => l.lineStatus === 'APPROVED') ||
          c.settlement.settlementStatus === 'PROCESSING' ||
          c.settlement.settlementStatus === 'QUEUED')
    );
  }

  getSchemeSettlementHistory(): readonly PaymentClaimRequest[] {
    const local = this.localClaims();
    const merged = [
      ...local,
      ...this.claims().filter(c => !local.some(l => l.claimId === c.claimId))
    ];
    return merged.filter(c => c.settlement.settlementStatus === 'SETTLED' || c.claimStatus === 'SETTLED');
  }

  recordFinanceSettlement(
    claimId: string,
    input: {
      paymentMode: 'NEFT' | 'RTGS' | 'PFMS' | 'ECS' | 'ADJUSTMENT';
      paymentDate: string;
      transactionRef: string;
      allocations: readonly ClaimSettlementLineAllocation[];
      settledByAdjustment?: boolean;
      remarks?: string;
    }
  ): { ok: true; claim: PaymentClaimRequest } | { ok: false; error: string } {
    const claim = this.getClaimById(claimId);
    if (!claim) return { ok: false, error: 'Claim not found.' };
    const summary = this.computeClaimSettlementSummary(claim);
    if (summary.isPendingOrUncertainTransfer) {
      return { ok: false, error: 'Reconcile the pending/uncertain transfer before recording a new transfer.' };
    }
    if (!input.settledByAdjustment && (!input.transactionRef.trim() || !input.paymentDate.trim())) {
      return { ok: false, error: 'Payment date and transaction reference are required.' };
    }

    const totalAllocated = input.allocations.reduce((sum, a) => sum + a.allocatedAmount, 0);
    const updated: PaymentClaimRequest = {
      ...claim,
      claimStatus: 'SETTLED',
      settlement: {
        ...claim.settlement,
        settlementStatus: 'SETTLED',
        paymentMode: input.settledByAdjustment ? 'ADJUSTMENT' : input.paymentMode,
        utrNumber: input.settledByAdjustment ? `ADJ-${claim.claimNumber}` : input.transactionRef.trim(),
        treasuryRef: input.settledByAdjustment ? `ADJ-${claim.claimId}` : input.transactionRef.trim(),
        settledAmount: input.settledByAdjustment ? 0 : totalAllocated,
        settledAt: input.paymentDate || new Date().toISOString().slice(0, 10),
        remarks: input.remarks?.trim() || (input.settledByAdjustment ? 'Settled by Adjustment (covered by deductions)' : 'Confirmed transfer recorded'),
        settledByAdjustment: Boolean(input.settledByAdjustment),
        reconciliationRequired: false,
        lineAllocations: input.allocations
      },
      availableActions: ['VIEW_DOCUMENTS']
    };
    this.saveLocalClaim(this.readLocalClaims(), updated);
    return { ok: true, claim: updated };
  }

  reconcilePendingTransfer(
    claimId: string,
    outcome: 'CONFIRMED' | 'FAILED_RETRYABLE',
    details: { transactionRef?: string; paymentDate?: string; note: string }
  ): { ok: true; claim: PaymentClaimRequest } | { ok: false; error: string } {
    const claim = this.getClaimById(claimId);
    if (!claim) return { ok: false, error: 'Claim not found.' };
    if (!details.note.trim()) return { ok: false, error: 'Reconciliation note is required.' };

    if (outcome === 'CONFIRMED') {
      if (!details.transactionRef?.trim()) {
        return { ok: false, error: 'Confirmed transaction reference (UTR) is required.' };
      }
      const summary = this.computeClaimSettlementSummary(claim);
      const allocations: ClaimSettlementLineAllocation[] = summary.approvedLines.map(l => ({
        claimLineId: l.claimLineId,
        installmentTitle: l.installmentTitle,
        allocatedAmount: l.netPayableAmount
      }));
      const updated: PaymentClaimRequest = {
        ...claim,
        claimStatus: 'SETTLED',
        settlement: {
          ...claim.settlement,
          settlementStatus: 'SETTLED',
          utrNumber: details.transactionRef.trim(),
          settledAt: details.paymentDate?.trim() || new Date().toISOString().slice(0, 10),
          settledAmount: summary.approvedNet,
          reconciliationRequired: false,
          reconciliationNote: details.note.trim(),
          lineAllocations: allocations
        }
      };
      this.saveLocalClaim(this.readLocalClaims(), updated);
      return { ok: true, claim: updated };
    }

    const retryable: PaymentClaimRequest = {
      ...claim,
      settlement: {
        ...claim.settlement,
        settlementStatus: 'FAILED',
        reconciliationRequired: false,
        reconciliationNote: details.note.trim()
      }
    };
    this.saveLocalClaim(this.readLocalClaims(), retryable);
    return { ok: true, claim: retryable };
  }

  saveClaimWorkflowDraft(claim: PaymentClaimRequest): boolean {
    const breakdown = calculateClaimBreakdown(claim.lines, claim.deductions);
    const updated: PaymentClaimRequest = {
      ...claim,
      isCombinedClaim: claim.lines.length > 1,
      breakdown
    };
    return this.saveLocalClaim(this.readLocalClaims(), updated);
  }

  submitClaimWorkflow(
    claim: PaymentClaimRequest,
    options?: { simulateFailure?: boolean }
  ): { ok: true; claim: PaymentClaimRequest } | { ok: false; error: string; claim: PaymentClaimRequest } {
    const breakdown = calculateClaimBreakdown(claim.lines, claim.deductions);
    const draftCopy: PaymentClaimRequest = {
      ...claim,
      isCombinedClaim: claim.lines.length > 1,
      breakdown
    };
    // Persist draft before attempting submission so recoverable failures never lose user work.
    this.saveLocalClaim(this.readLocalClaims(), draftCopy);

    if (options?.simulateFailure) {
      return {
        ok: false,
        error: 'Temporary submission error. Your draft and uploaded evidence are safely preserved—please try again.',
        claim: draftCopy
      };
    }

    const now = new Date().toISOString();
    const prior = this.getClaimById(claim.claimId);
    const isQueryResubmission = claim.claimStatus === 'QUERY_RAISED' || prior?.claimStatus === 'QUERY_RAISED';
    let revisions = [...(claim.revisions ?? prior?.revisions ?? [])];
    if (isQueryResubmission && prior) {
      const snapshot: ClaimRevisionSnapshot = {
        revisionNo: revisions.length + 1,
        savedAt: prior.submittedAt ?? now,
        note: prior.draftNote,
        ucType: prior.ucType,
        caDetails: prior.caDetails ?? null,
        priorReleaseInfo: prior.priorReleaseInfo,
        documents: prior.documents,
        lines: prior.lines
      };
      revisions = [...revisions, snapshot];
    }

    const submittedLines: PaymentClaimLine[] = claim.lines.map(line => {
      const priorLine = prior?.lines.find(l => l.claimLineId === line.claimLineId);
      const keepApproved = isQueryResubmission && (line.lineStatus === 'APPROVED' || priorLine?.lineStatus === 'APPROVED');
      return {
        ...line,
        lineStatus: keepApproved ? 'APPROVED' : 'PENDING',
        netPayableAmount: Math.max(0, line.grossAmount - line.deductionAmount)
      };
    });

    const submitted: PaymentClaimRequest = {
      ...draftCopy,
      claimStatus: 'SUBMITTED',
      submittedAt: isQueryResubmission && prior?.submittedAt ? prior.submittedAt : now,
      lines: submittedLines,
      breakdown: calculateClaimBreakdown(submittedLines, claim.deductions),
      availableActions: ['VIEW_DOCUMENTS'],
      revisions
    };
    this.saveLocalClaim(this.readLocalClaims(), submitted);
    return { ok: true, claim: submitted };
  }

  saveDraftPolicy(policy: SchemePaymentPolicyVersion): SchemePaymentPolicyVersion {
    const saved: SchemePaymentPolicyVersion = {
      ...policy,
      status: 'DRAFT',
      updatedAt: new Date().toISOString()
    };
    this.upsertPolicy(saved);
    return saved;
  }

  publishPolicy(policy: SchemePaymentPolicyVersion): SchemePaymentPolicyVersion {
    const now = new Date().toISOString();
    const published: SchemePaymentPolicyVersion = {
      ...policy,
      status: 'ACTIVE',
      updatedAt: now
    };
    this.scenarios.update(list => {
      const updated = list.map(s => {
        if (s.policy.policyVersionId === published.policyVersionId) {
          return { ...s, policy: published };
        }
        if (s.policy.schemeId === published.schemeId && s.policy.status === 'ACTIVE') {
          return { ...s, policy: { ...s.policy, status: 'ARCHIVED' as const, updatedAt: now } };
        }
        return s;
      });
      const exists = updated.some(s => s.policy.policyVersionId === published.policyVersionId);
      if (exists) return updated;
      return [
        ...updated,
        {
          scenarioId: `custom-${published.policyVersionId}`,
          label: `${published.schemeName} (v${published.versionNumber})`,
          description: 'Preview policy created in Policy Editor.',
          isTestData: !!published.isTestData,
          policy: published,
          milestones: [],
          claims: []
        }
      ];
    });
    return published;
  }

  createNewDraftFromPublished(publishedPolicyVersionId: string): SchemePaymentPolicyVersion | null {
    const source = this.getPolicyById(publishedPolicyVersionId);
    if (!source) return null;
    const maxVersion = Math.max(
      source.versionNumber,
      ...this.policies().filter(p => p.schemeId === source.schemeId).map(p => p.versionNumber)
    );
    const nextVersion = maxVersion + 1;
    const newId = `${source.policyVersionId.replace(/-V\d+$/i, '')}-V${nextVersion}-${Date.now().toString().slice(-4)}`;
    const draft: SchemePaymentPolicyVersion = {
      ...source,
      policyVersionId: newId,
      versionNumber: nextVersion,
      status: 'DRAFT',
      updatedAt: new Date().toISOString(),
      installmentRules: source.installmentRules.map((r, i) => ({
        ...r,
        installmentRuleId: `${newId}-INST-${i + 1}`,
        policyVersionId: newId
      }))
    };
    this.upsertPolicy(draft);
    return draft;
  }

  private upsertPolicy(policy: SchemePaymentPolicyVersion): void {
    this.scenarios.update(list => {
      const idx = list.findIndex(s => s.policy.policyVersionId === policy.policyVersionId);
      if (idx >= 0) {
        return list.map((s, i) => (i === idx ? { ...s, policy } : s));
      }
      return [
        ...list,
        {
          scenarioId: `draft-${policy.policyVersionId}`,
          label: `${policy.schemeName} (v${policy.versionNumber} Draft)`,
          description: 'Draft policy created in Policy Editor.',
          isTestData: !!policy.isTestData,
          policy,
          milestones: [],
          claims: []
        }
      ];
    });
  }
}
