/**
 * Stage 0 typed frontend contracts for the ISMS 2.0 Scheme-wise Payment Module.
 *
 * Keeps all domain identifiers strictly distinct:
 * - schemeId
 * - policyVersionId
 * - batchId
 * - installmentRuleId
 * - claimId
 * - claimLineId
 *
 * Keeps policy rules, document-link expiry, claim status, and settlement status distinct.
 */

export type ClaimStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'QUERY_RAISED'
  | 'RESUBMITTED'
  | 'APPROVED_FOR_PAYMENT'
  | 'REJECTED'
  | 'SETTLED';

export type SettlementStatus =
  | 'NOT_STARTED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'SETTLED'
  | 'FAILED';

export type AuditorClaimAction =
  | 'RAISE_QUERY'
  | 'ADD_PENALTY'
  | 'APPROVE_FOR_PAYMENT';

export type ClaimAvailableAction =
  | 'SUBMIT'
  | 'RESUBMIT'
  | 'WITHDRAW'
  | 'VIEW_DOCUMENTS'
  | AuditorClaimAction
  | 'INITIATE_SETTLEMENT'
  | 'CONFIRM_SETTLEMENT';

export type DeductionCategory = 'PENALTY' | 'TDS' | 'RECOVERY' | 'ADJUSTMENT';

export interface RequiredPaymentDocumentRule {
  docTypeCode: string;
  label: string;
  mandatory: boolean;
  acceptedExtensions: readonly string[];
  maxSizeMb: number;
}

export type PayoutBasis = 'PER_TRAINEE_HOUR' | 'FIXED_TRANCHE' | 'OUTCOME_LINKED';
export type AttendanceBasis = 'BIOMETRIC' | 'MANUAL_REGISTER' | 'HYBRID';
export type BatchTimingPhase = 'ONGOING_BATCH' | 'AFTER_BATCH';
export type MissedClaimTreatment = 'FORFEIT' | 'ALLOW_WITH_LATE_FEE' | 'CARRY_FORWARD_NEXT_INSTALLMENT';
export type PenaltyCalculationBase = 'GROSS_INSTALLMENT' | 'ELIGIBLE_CLAIM_AMOUNT' | 'PER_DAY_DELAY';

export interface FinancialComponentRule {
  enabled: boolean;
  rate: number;
}

export interface PolicyFinancialComponents {
  trainingCost: FinancialComponentRule;
  hostelCost: FinancialComponentRule;
  toolkitCost: FinancialComponentRule;
  incentiveCost: FinancialComponentRule;
}

export interface SchemeInstallmentRule {
  installmentRuleId: string;
  policyVersionId: string;
  schemeId: string;
  sequence: number;
  code: string;
  title: string;
  percentage: number;
  eligibleTrigger: string;
  milestoneTriggers?: readonly string[];
  milestoneThresholds?: Readonly<Record<string, number>>;
  batchPhase?: BatchTimingPhase;
  batchStartDate?: string;
  batchDurationDays?: number;
  batchCompletionPercent?: number;
  batchEndDate?: string;
  claimDeadlineDays: number;
  thresholdPercent?: number;
  attendanceBasis?: AttendanceBasis;
  outcomeRequirements?: string;
  exemptions?: string;
  dependsOnPrevious?: boolean;
  requiredDocuments: readonly RequiredPaymentDocumentRule[];
}

export interface SchemePaymentPolicyVersion {
  policyVersionId: string;
  schemeId: string;
  schemeCode: string;
  schemeName: string;
  schemeCategory: string;
  versionNumber: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  eligibleCategories?: readonly string[];
  payoutBasis?: PayoutBasis;
  financialComponents?: PolicyFinancialComponents;
  allowCombinedClaims: boolean;
  maxClaimWindowDays: number;
  lateCutoffDays?: number;
  ucTemplateName?: string;
  /** Stored independently from scheme claim deadline / late cutoff. */
  ucLinkValidityDays?: number;
  missedClaimTreatment?: MissedClaimTreatment;
  maxQueryCount?: number;
  queryResponseDays?: number;
  penaltyCalculationBase?: PenaltyCalculationBase;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  updatedAt?: string;
  installmentRules: readonly SchemeInstallmentRule[];
  isTestData?: boolean;
  scenarioTag?: string;
}

export interface ClaimDocumentRef {
  documentId: string;
  docTypeCode: string;
  label: string;
  fileName: string;
  url: string;
  uploadedAt: string;
  /** Document-link expiry is tracked independently from policy rules, claim status, and settlement status. */
  linkExpiresAt: string;
  isLinkExpired: boolean;
}

export interface BatchPaymentMilestone {
  batchId: string;
  batchCode: string;
  schemeId: string;
  schemeName: string;
  schemeCategory: string;
  policyVersionId: string;
  installmentRuleId: string;
  sequence: number;
  installmentTitle: string;
  percentage: number;
  eligible: boolean;
  eligibilityReasons: readonly string[];
  conditions?: readonly MilestoneCondition[];
  eligibleFrom?: string | null;
  estimatedAmount?: number | null;
  missingSources?: readonly string[];
  canPrepareClaim?: boolean;
  ucLink?: { url: string; expiresAt: string | null; expired: boolean };
  deadlineAt: string;
  requiredDocuments: readonly RequiredPaymentDocumentRule[];
  grossAmount: number;
  alreadyClaimedAmount: number;
  claimableAmount: number;
  milestoneStatus: 'LOCKED' | 'ELIGIBLE' | 'CLAIMED' | 'SETTLED' | 'EXPIRED';
}

export interface MilestoneCondition {
  id: string;
  label: string;
  status: 'MET' | 'PENDING' | 'MISSING_SOURCE';
  measurement?: string;
}

export interface BatchPaymentAssignment {
  batchId: string;
  policyVersionId: string;
  sanctionReference: string | null;
}

export interface PaymentClaimLine {
  claimLineId: string;
  claimId: string;
  installmentRuleId: string;
  installmentCode: string;
  installmentTitle: string;
  sequence: number;
  percentage: number;
  grossAmount: number;
  deductionAmount: number;
  netPayableAmount: number;
  lineStatus: 'PENDING' | 'VERIFIED' | 'QUERY_RAISED' | 'APPROVED' | 'REJECTED';
}

export interface ClaimDeduction {
  deductionId: string;
  claimId: string;
  claimLineId?: string | null;
  category: DeductionCategory;
  reason: string;
  amount: number;
  mode?: 'FIXED' | 'PERCENTAGE';
  calculationBase?: PenaltyCalculationBase;
  rateOrAmount?: number;
  supportingProofName?: string;
  addedByRole: string;
  addedAt: string;
}

export interface ClaimSettlementLineAllocation {
  claimLineId: string;
  installmentTitle: string;
  allocatedAmount: number;
  settledByAdjustment?: boolean;
}

export interface ClaimSettlement {
  settlementId: string;
  claimId: string;
  settlementStatus: SettlementStatus;
  paymentMode?: 'NEFT' | 'RTGS' | 'PFMS' | 'ECS' | 'ADJUSTMENT';
  utrNumber?: string | null;
  treasuryRef?: string | null;
  settledAmount?: number | null;
  settledAt?: string | null;
  remarks?: string | null;
  previousReleasesCredited?: number;
  settledByAdjustment?: boolean;
  reconciliationRequired?: boolean;
  reconciliationNote?: string | null;
  lineAllocations?: readonly ClaimSettlementLineAllocation[];
}

export interface ClaimAmountLineSummary {
  claimLineId: string;
  installmentRuleId: string;
  installmentTitle: string;
  grossAmount: number;
  deductionAmount: number;
  netPayableAmount: number;
}

/** Single calculation breakdown reused across TP, Auditor, and Finance screens. */
export interface ClaimAmountBreakdown {
  currency: 'INR';
  grossClaimAmount: number;
  penaltyAmount: number;
  tdsAmount: number;
  recoveryAmount: number;
  adjustmentAmount: number;
  totalDeductions: number;
  netPayableAmount: number;
  lineBreakdown: readonly ClaimAmountLineSummary[];
}

export interface PaymentClaimRequest {
  claimId: string;
  claimNumber: string;
  schemeId: string;
  schemeName: string;
  schemeCategory: string;
  policyVersionId: string;
  batchId: string;
  batchCode: string;
  tpId: string;
  tpName: string;
  /** True when one claim request bundles multiple installment lines. */
  isCombinedClaim: boolean;
  lines: readonly PaymentClaimLine[];
  deductions: readonly ClaimDeduction[];
  breakdown: ClaimAmountBreakdown;
  documents: readonly ClaimDocumentRef[];
  claimStatus: ClaimStatus;
  settlement: ClaimSettlement;
  availableActions: readonly ClaimAvailableAction[];
  eligibilityReasons: readonly string[];
  deadlineAt?: string | null;
  submittedAt?: string | null;
  auditorRemarks?: string | null;
  draftNote?: string;
  queryResponseDraft?: string;
  ucType?: UcType;
  caDetails?: ClaimCaDetails | null;
  priorReleaseInfo?: string;
  auditorQuery?: ClaimAuditorQuery | null;
  revisions?: readonly ClaimRevisionSnapshot[];
  isPreview?: boolean;
  isTestData?: boolean;
}

export type UcType = 'INTERIM' | 'FINAL';

export interface ClaimCaDetails {
  firmName: string;
  caName: string;
  membershipNo: string;
  udin: string;
}

export interface ClaimAuditorQuery {
  claimLineId?: string;
  question: string;
  responseDeadlineAt?: string | null;
  affectedTarget?: {
    kind: 'document' | 'field';
    key: string;
    label: string;
  } | null;
  raisedBy?: string | null;
  raisedAt?: string | null;
}

export interface ClaimRevisionSnapshot {
  revisionNo: number;
  savedAt: string;
  note?: string;
  ucType?: UcType;
  caDetails?: ClaimCaDetails | null;
  priorReleaseInfo?: string;
  documents: readonly ClaimDocumentRef[];
  lines: readonly PaymentClaimLine[];
}

export interface SchemePaymentPreviewScenario {
  scenarioId: string;
  label: string;
  description: string;
  isTestData: boolean;
  policy: SchemePaymentPolicyVersion;
  assignment?: BatchPaymentAssignment;
  milestones: readonly BatchPaymentMilestone[];
  claims: readonly PaymentClaimRequest[];
}

export type FinancialComponentMappingState =
  | 'SCHEME_RATE'
  | 'CATEGORY_RATE'
  | 'RESOLVED_FROM_IPA'
  | 'NOT_APPLICABLE'
  | 'MAPPING_UNAVAILABLE';

export interface MappedFinancialComponentRow {
  component: string;
  state: FinancialComponentMappingState;
  /** Verified numeric rate/cap (including verified ₹0), or null when batch/IPA-resolved, N/A, or unavailable. */
  rateOrCap: number | null;
  unit: string;
  source: string;
  applicability?: string;
}

export interface MappedSchemeDetails {
  schemeId: string;
  schemeCode: string;
  schemeName: string;
  schemeCategory: string;
  beneficiaryGroups: readonly string[];
  payoutBasisLabel?: string;
  components: readonly MappedFinancialComponentRow[];
  hasCategorySpecificRates: boolean;
  ipaReference?: string | null;
  sanctionReference?: string | null;
}
