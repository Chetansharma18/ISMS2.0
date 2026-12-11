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
  addedByRole: string;
  addedAt: string;
}

export interface ClaimSettlement {
  settlementId: string;
  claimId: string;
  settlementStatus: SettlementStatus;
  paymentMode?: 'NEFT' | 'RTGS' | 'PFMS' | 'ECS';
  utrNumber?: string | null;
  treasuryRef?: string | null;
  settledAmount?: number | null;
  settledAt?: string | null;
  remarks?: string | null;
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
  isPreview?: boolean;
  isTestData?: boolean;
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
