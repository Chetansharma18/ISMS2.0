import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { SCHEME_PAYMENT_PREVIEW_SCENARIOS } from '../../../core/mock/data/scheme-payments.mock';
import { isMockEnabled } from '../../../core/mock/mock.config';
import { StorageService } from '../../../core/services/storage.service';
import {
  BatchPaymentMilestone,
  ClaimAmountBreakdown,
  PaymentClaimRequest,
  PaymentClaimLine,
  SchemePaymentPolicyVersion,
  SchemePaymentPreviewScenario
} from '../models/scheme-payment.model';
import { calculateClaimBreakdown } from '../utils/payment-breakdown.util';
import { milestoneAction, milestoneClaim } from '../utils/batch-payments.util';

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
    () => !environment.production && (isMockEnabled('SCHEME_PAYMENTS') || !environment.useMockData)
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
