import {
  BatchPaymentMilestone,
  ClaimDeduction,
  PaymentClaimLine,
  PaymentClaimRequest,
  SchemePaymentPolicyVersion,
  SchemePaymentPreviewScenario
} from '../../../features/scheme-payments/models/scheme-payment.model';
import { calculateClaimBreakdown } from '../../../features/scheme-payments/utils/payment-breakdown.util';

// ---------------------------------------------------------------------------
// Scenario 1: Halfway-complete SAMARTH batch (2-installment policy)
// ---------------------------------------------------------------------------
const samarthPolicy: SchemePaymentPolicyVersion = {
  policyVersionId: 'POL-SAM-2026-V1',
  schemeId: 'SCH-SAMARTH-01',
  schemeCode: 'SAMARTH',
  schemeName: 'SAMARTH Skill Training Scheme',
  schemeCategory: 'Samarth',
  versionNumber: 1,
  effectiveFrom: '2026-01-01',
  effectiveTo: null,
  allowCombinedClaims: false,
  maxClaimWindowDays: 45,
  status: 'ACTIVE',
  updatedAt: '2026-03-10T11:20:00Z',
  installmentRules: [
    {
      installmentRuleId: 'RULE-SAM-INST-1',
      policyVersionId: 'POL-SAM-2026-V1',
      schemeId: 'SCH-SAMARTH-01',
      sequence: 1,
      code: 'INST_1',
      title: '1st Installment (Batch Commencement)',
      percentage: 30,
      eligibleTrigger: 'Batch approved and 100% Aadhaar-verified enrollment completed',
      claimDeadlineDays: 30,
      requiredDocuments: [
        {
          docTypeCode: 'BATCH_COMMENCEMENT_CERT',
          label: 'Batch Commencement Certificate',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        },
        {
          docTypeCode: 'ENROLLMENT_ROSTER',
          label: 'Verified Aspirant Roster',
          mandatory: true,
          acceptedExtensions: ['.pdf', '.xlsx'],
          maxSizeMb: 5
        }
      ]
    },
    {
      installmentRuleId: 'RULE-SAM-INST-2',
      policyVersionId: 'POL-SAM-2026-V1',
      schemeId: 'SCH-SAMARTH-01',
      sequence: 2,
      code: 'INST_2',
      title: '2nd Installment (Mid-Term & Assessment Readiness)',
      percentage: 70,
      eligibleTrigger: '50% training hours completed with minimum 75% biometric attendance',
      claimDeadlineDays: 45,
      requiredDocuments: [
        {
          docTypeCode: 'BIOMETRIC_ATTENDANCE_SUMMARY',
          label: 'Biometric Attendance Summary (Mid-Term)',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        },
        {
          docTypeCode: 'TP_INVOICE',
          label: 'Signed Tax Invoice',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        }
      ]
    }
  ]
};

const samarthMilestones: readonly BatchPaymentMilestone[] = [
  {
    batchId: 'BATCH-SAM-2026-041',
    batchCode: 'SAM-JPR-2026-041',
    schemeId: 'SCH-SAMARTH-01',
    schemeName: 'SAMARTH Skill Training Scheme',
    schemeCategory: 'Samarth',
    policyVersionId: 'POL-SAM-2026-V1',
    installmentRuleId: 'RULE-SAM-INST-1',
    sequence: 1,
    installmentTitle: '1st Installment (Batch Commencement)',
    percentage: 30,
    eligible: false,
    eligibilityReasons: ['Already claimed and settled via CLM-SAM-1001.'],
    deadlineAt: '2026-04-15T23:59:59Z',
    requiredDocuments: samarthPolicy.installmentRules[0].requiredDocuments,
    grossAmount: 180000,
    alreadyClaimedAmount: 180000,
    claimableAmount: 0,
    milestoneStatus: 'SETTLED'
  },
  {
    batchId: 'BATCH-SAM-2026-041',
    batchCode: 'SAM-JPR-2026-041',
    schemeId: 'SCH-SAMARTH-01',
    schemeName: 'SAMARTH Skill Training Scheme',
    schemeCategory: 'Samarth',
    policyVersionId: 'POL-SAM-2026-V1',
    installmentRuleId: 'RULE-SAM-INST-2',
    sequence: 2,
    installmentTitle: '2nd Installment (Mid-Term & Assessment Readiness)',
    percentage: 70,
    eligible: true,
    eligibilityReasons: [
      'Batch has completed 54% of scheduled training hours.',
      'Biometric attendance average is 82% (meets 75% threshold).'
    ],
    canPrepareClaim: true,
    conditions: [
      { id: 'training-hours', label: 'Scheduled training hours', status: 'MET', measurement: '54% of scheduled training hours completed.' },
      { id: 'biometric-attendance', label: 'Biometric attendance', status: 'MET', measurement: '82% attendance against a 75% threshold.' }
    ],
    deadlineAt: '2026-12-31T23:59:59Z',
    requiredDocuments: samarthPolicy.installmentRules[1].requiredDocuments,
    grossAmount: 420000,
    alreadyClaimedAmount: 0,
    claimableAmount: 420000,
    milestoneStatus: 'ELIGIBLE'
  }
];

const samarthLines1: readonly PaymentClaimLine[] = [
  {
    claimLineId: 'CLML-SAM-1001-1',
    claimId: 'CLM-SAM-1001',
    installmentRuleId: 'RULE-SAM-INST-1',
    installmentCode: 'INST_1',
    installmentTitle: '1st Installment (Batch Commencement)',
    sequence: 1,
    percentage: 30,
    grossAmount: 180000,
    deductionAmount: 3600,
    netPayableAmount: 176400,
    lineStatus: 'APPROVED'
  }
];

const samarthDeductions1: readonly ClaimDeduction[] = [
  {
    deductionId: 'DED-SAM-1001-1',
    claimId: 'CLM-SAM-1001',
    claimLineId: 'CLML-SAM-1001-1',
    category: 'TDS',
    reason: '2% TDS under Section 194C',
    amount: 3600,
    addedByRole: 'Finance',
    addedAt: '2026-04-02T10:15:00Z'
  }
];

const samarthClaim1: PaymentClaimRequest = {
  claimId: 'CLM-SAM-1001',
  claimNumber: 'PAY/SAM/2026/001',
  schemeId: 'SCH-SAMARTH-01',
  schemeName: 'SAMARTH Skill Training Scheme',
  schemeCategory: 'Samarth',
  policyVersionId: 'POL-SAM-2026-V1',
  batchId: 'BATCH-SAM-2026-041',
  batchCode: 'SAM-JPR-2026-041',
  tpId: 'TP-RAJ-008',
  tpName: 'Aravalli Skill Academy Pvt. Ltd.',
  isCombinedClaim: false,
  lines: samarthLines1,
  deductions: samarthDeductions1,
  breakdown: calculateClaimBreakdown(samarthLines1, samarthDeductions1),
  documents: [
    {
      documentId: 'DOC-SAM-1',
      docTypeCode: 'BATCH_COMMENCEMENT_CERT',
      label: 'Batch Commencement Certificate',
      fileName: 'sam-commencement-041.pdf',
      url: '/api/files/DOC-SAM-1/download',
      uploadedAt: '2026-03-25T09:30:00Z',
      linkExpiresAt: '2026-12-31T23:59:59Z',
      isLinkExpired: false
    }
  ],
  claimStatus: 'SETTLED',
  settlement: {
    settlementId: 'SET-SAM-1001',
    claimId: 'CLM-SAM-1001',
    settlementStatus: 'SETTLED',
    paymentMode: 'PFMS',
    utrNumber: 'PFMS26040598124',
    treasuryRef: 'TR-RAJ-2026-8831',
    settledAmount: 176400,
    settledAt: '2026-04-05T14:20:00Z',
    remarks: 'Settled via PFMS.'
  },
  availableActions: ['VIEW_DOCUMENTS'],
  eligibilityReasons: ['1st installment eligibility verified against enrollment roster.'],
  deadlineAt: '2026-04-15T23:59:59Z',
  submittedAt: '2026-03-25T10:00:00Z',
  auditorRemarks: 'Approved without query.',
  isPreview: true,
  isTestData: false
};

// ---------------------------------------------------------------------------
// Scenario 2: Halfway-complete Nari Shakti batch (2-installment policy)
// ---------------------------------------------------------------------------
const nariShaktiPolicy: SchemePaymentPolicyVersion = {
  policyVersionId: 'POL-NS-2026-V1',
  schemeId: 'SCH-NARI-SHAKTI-01',
  schemeCode: 'NARI_SHAKTI',
  schemeName: 'Nari Shakti Kaushal Vikas Yojana',
  schemeCategory: 'Saksham',
  versionNumber: 1,
  effectiveFrom: '2026-02-01',
  effectiveTo: null,
  allowCombinedClaims: false,
  maxClaimWindowDays: 45,
  status: 'ACTIVE',
  updatedAt: '2026-02-14T09:45:00Z',
  installmentRules: [
    {
      installmentRuleId: 'RULE-NS-INST-1',
      policyVersionId: 'POL-NS-2026-V1',
      schemeId: 'SCH-NARI-SHAKTI-01',
      sequence: 1,
      code: 'INST_1',
      title: '1st Installment (Mobilization & Commencement)',
      percentage: 40,
      eligibleTrigger: 'Batch commencement verified with women beneficiary enrollment',
      claimDeadlineDays: 30,
      requiredDocuments: [
        {
          docTypeCode: 'COMMENCEMENT_PROOF',
          label: 'Center Commencement Proof',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        }
      ]
    },
    {
      installmentRuleId: 'RULE-NS-INST-2',
      policyVersionId: 'POL-NS-2026-V1',
      schemeId: 'SCH-NARI-SHAKTI-01',
      sequence: 2,
      code: 'INST_2',
      title: '2nd Installment (Completion & Placement Tracking)',
      percentage: 60,
      eligibleTrigger: '100% training completion and assessment certification',
      claimDeadlineDays: 45,
      requiredDocuments: [
        {
          docTypeCode: 'ASSESSMENT_RESULT',
          label: 'Assessment & Certification Sheet',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        }
      ]
    }
  ]
};

const nariShaktiMilestones: readonly BatchPaymentMilestone[] = [
  {
    batchId: 'BATCH-NS-2026-019',
    batchCode: 'NS-UDR-2026-019',
    schemeId: 'SCH-NARI-SHAKTI-01',
    schemeName: 'Nari Shakti Kaushal Vikas Yojana',
    schemeCategory: 'Saksham',
    policyVersionId: 'POL-NS-2026-V1',
    installmentRuleId: 'RULE-NS-INST-1',
    sequence: 1,
    installmentTitle: '1st Installment (Mobilization & Commencement)',
    percentage: 40,
    eligible: false,
    eligibilityReasons: ['Claim CLM-NS-2001 approved for payment; awaiting finance settlement.'],
    ucLink: { url: '/api/files/DOC-NS-UC/download', expiresAt: '2026-12-01T00:00:00Z', expired: true },
    deadlineAt: '2026-12-20T23:59:59Z',
    requiredDocuments: nariShaktiPolicy.installmentRules[0].requiredDocuments,
    grossAmount: 240000,
    alreadyClaimedAmount: 240000,
    claimableAmount: 0,
    milestoneStatus: 'CLAIMED'
  },
  {
    batchId: 'BATCH-NS-2026-019',
    batchCode: 'NS-UDR-2026-019',
    schemeId: 'SCH-NARI-SHAKTI-01',
    schemeName: 'Nari Shakti Kaushal Vikas Yojana',
    schemeCategory: 'Saksham',
    policyVersionId: 'POL-NS-2026-V1',
    installmentRuleId: 'RULE-NS-INST-2',
    sequence: 2,
    installmentTitle: '2nd Installment (Completion & Placement Tracking)',
    percentage: 60,
    eligible: false,
    eligibilityReasons: [
      'Batch is at 52% training completion.',
      'Assessment & certification upload is required after 100% completion.'
    ],
    conditions: [
      { id: 'training-hours', label: 'Training completion', status: 'PENDING', measurement: '52% of scheduled training completed against a 100% requirement.' },
      { id: 'assessment', label: 'Assessment and certification upload', status: 'PENDING' }
    ],
    estimatedAmount: 360000,
    deadlineAt: '2027-02-15T23:59:59Z',
    requiredDocuments: nariShaktiPolicy.installmentRules[1].requiredDocuments,
    grossAmount: 360000,
    alreadyClaimedAmount: 0,
    claimableAmount: 0,
    milestoneStatus: 'LOCKED'
  }
];

const nariLines1: readonly PaymentClaimLine[] = [
  {
    claimLineId: 'CLML-NS-2001-1',
    claimId: 'CLM-NS-2001',
    installmentRuleId: 'RULE-NS-INST-1',
    installmentCode: 'INST_1',
    installmentTitle: '1st Installment (Mobilization & Commencement)',
    sequence: 1,
    percentage: 40,
    grossAmount: 240000,
    deductionAmount: 12000,
    netPayableAmount: 228000,
    lineStatus: 'APPROVED'
  }
];

const nariDeductions1: readonly ClaimDeduction[] = [
  {
    deductionId: 'DED-NS-2001-1',
    claimId: 'CLM-NS-2001',
    claimLineId: 'CLML-NS-2001-1',
    category: 'PENALTY',
    reason: 'Late biometric device sync (3 days)',
    amount: 7200,
    addedByRole: 'Auditor',
    addedAt: '2026-11-28T11:10:00Z'
  },
  {
    deductionId: 'DED-NS-2001-2',
    claimId: 'CLM-NS-2001',
    claimLineId: 'CLML-NS-2001-1',
    category: 'TDS',
    reason: '2% TDS under Section 194C',
    amount: 4800,
    addedByRole: 'Finance',
    addedAt: '2026-11-29T09:00:00Z'
  }
];

const nariClaim1: PaymentClaimRequest = {
  claimId: 'CLM-NS-2001',
  claimNumber: 'PAY/NS/2026/019',
  schemeId: 'SCH-NARI-SHAKTI-01',
  schemeName: 'Nari Shakti Kaushal Vikas Yojana',
  schemeCategory: 'Saksham',
  policyVersionId: 'POL-NS-2026-V1',
  batchId: 'BATCH-NS-2026-019',
  batchCode: 'NS-UDR-2026-019',
  tpId: 'TP-RAJ-021',
  tpName: 'Mewar Women Empowerment Trust',
  isCombinedClaim: false,
  lines: nariLines1,
  deductions: nariDeductions1,
  breakdown: calculateClaimBreakdown(nariLines1, nariDeductions1),
  documents: [
    {
      documentId: 'DOC-NS-1',
      docTypeCode: 'COMMENCEMENT_PROOF',
      label: 'Center Commencement Proof',
      fileName: 'ns-commencement-019.pdf',
      url: '/api/files/DOC-NS-1/download',
      uploadedAt: '2026-11-20T12:00:00Z',
      linkExpiresAt: '2026-12-01T00:00:00Z',
      isLinkExpired: true
    }
  ],
  claimStatus: 'APPROVED_FOR_PAYMENT',
  settlement: {
    settlementId: 'SET-NS-2001',
    claimId: 'CLM-NS-2001',
    settlementStatus: 'QUEUED',
    remarks: 'Queued for treasury PFMS batch.'
  },
  availableActions: ['VIEW_DOCUMENTS', 'INITIATE_SETTLEMENT'],
  eligibilityReasons: ['Commencement roster verified; 30 women trainees enrolled.'],
  deadlineAt: '2026-12-20T23:59:59Z',
  submittedAt: '2026-11-20T12:30:00Z',
  auditorRemarks: 'Approved with biometric sync penalty.',
  isPreview: true,
  isTestData: false
};

// ---------------------------------------------------------------------------
// Scenario 3 (TEST DATA): Illustrative 3-installment policy permitting combined claims
// ---------------------------------------------------------------------------
const threeInstallmentTestPolicy: SchemePaymentPolicyVersion = {
  policyVersionId: 'POL-TEST-3INST-V1',
  schemeId: 'SCH-TEST-3INST',
  schemeCode: 'TEST_3INST',
  schemeName: 'Illustrative Three-Installment Scheme (TEST DATA)',
  schemeCategory: 'Rajvik',
  versionNumber: 1,
  effectiveFrom: '2026-01-01',
  effectiveTo: null,
  allowCombinedClaims: true,
  maxClaimWindowDays: 60,
  status: 'DRAFT',
  updatedAt: '2026-12-05T16:10:00Z',
  isTestData: true,
  scenarioTag: 'TEST_DATA',
  installmentRules: [
    {
      installmentRuleId: 'RULE-TEST-INST-1',
      policyVersionId: 'POL-TEST-3INST-V1',
      schemeId: 'SCH-TEST-3INST',
      sequence: 1,
      code: 'INST_1',
      title: '1st Installment (Mobilization)',
      percentage: 30,
      eligibleTrigger: 'Batch commencement & Aadhaar verification',
      claimDeadlineDays: 30,
      requiredDocuments: [
        {
          docTypeCode: 'MOBILIZATION_PROOF',
          label: 'Mobilization Proof',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        }
      ]
    },
    {
      installmentRuleId: 'RULE-TEST-INST-2',
      policyVersionId: 'POL-TEST-3INST-V1',
      schemeId: 'SCH-TEST-3INST',
      sequence: 2,
      code: 'INST_2',
      title: '2nd Installment (Mid-Term Training)',
      percentage: 40,
      eligibleTrigger: '60% training hours & mid-term attendance',
      claimDeadlineDays: 45,
      requiredDocuments: [
        {
          docTypeCode: 'MIDTERM_ATTENDANCE',
          label: 'Mid-Term Attendance Sheet',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 5
        }
      ]
    },
    {
      installmentRuleId: 'RULE-TEST-INST-3',
      policyVersionId: 'POL-TEST-3INST-V1',
      schemeId: 'SCH-TEST-3INST',
      sequence: 3,
      code: 'INST_3',
      title: '3rd Installment (Certification & Placement)',
      percentage: 30,
      eligibleTrigger: 'Final assessment & 70% placement verification',
      claimDeadlineDays: 60,
      requiredDocuments: [
        {
          docTypeCode: 'PLACEMENT_PROOF',
          label: 'Placement Verification Dossier',
          mandatory: true,
          acceptedExtensions: ['.pdf'],
          maxSizeMb: 10
        }
      ]
    }
  ]
};

const testThreeInstallmentMilestones: readonly BatchPaymentMilestone[] = [
  {
    batchId: 'BATCH-TEST-003',
    batchCode: 'TEST-KOT-2026-003',
    schemeId: 'SCH-TEST-3INST',
    schemeName: 'Illustrative Three-Installment Scheme (TEST DATA)',
    schemeCategory: 'Rajvik',
    policyVersionId: 'POL-TEST-3INST-V1',
    installmentRuleId: 'RULE-TEST-INST-1',
    sequence: 1,
    installmentTitle: '1st Installment (Mobilization)',
    percentage: 30,
    eligible: true,
    eligibilityReasons: ['TEST DATA: Eligible for combined claim with Installment 2.'],
    deadlineAt: '2026-12-30T23:59:59Z',
    requiredDocuments: threeInstallmentTestPolicy.installmentRules[0].requiredDocuments,
    grossAmount: 150000,
    alreadyClaimedAmount: 0,
    claimableAmount: 150000,
    milestoneStatus: 'CLAIMED'
  },
  {
    batchId: 'BATCH-TEST-003',
    batchCode: 'TEST-KOT-2026-003',
    schemeId: 'SCH-TEST-3INST',
    schemeName: 'Illustrative Three-Installment Scheme (TEST DATA)',
    schemeCategory: 'Rajvik',
    policyVersionId: 'POL-TEST-3INST-V1',
    installmentRuleId: 'RULE-TEST-INST-2',
    sequence: 2,
    installmentTitle: '2nd Installment (Mid-Term Training)',
    percentage: 40,
    eligible: true,
    eligibilityReasons: ['TEST DATA: Combined with Installment 1 in single request CLM-TEST-3001.'],
    deadlineAt: '2026-12-30T23:59:59Z',
    requiredDocuments: threeInstallmentTestPolicy.installmentRules[1].requiredDocuments,
    grossAmount: 200000,
    alreadyClaimedAmount: 0,
    claimableAmount: 200000,
    milestoneStatus: 'CLAIMED'
  },
  {
    batchId: 'BATCH-TEST-003',
    batchCode: 'TEST-KOT-2026-003',
    schemeId: 'SCH-TEST-3INST',
    schemeName: 'Illustrative Three-Installment Scheme (TEST DATA)',
    schemeCategory: 'Rajvik',
    policyVersionId: 'POL-TEST-3INST-V1',
    installmentRuleId: 'RULE-TEST-INST-3',
    sequence: 3,
    installmentTitle: '3rd Installment (Certification & Placement)',
    percentage: 30,
    eligible: false,
    eligibilityReasons: ['TEST DATA: Locked until final assessment & placement verification.'],
    deadlineAt: '2027-03-01T23:59:59Z',
    requiredDocuments: threeInstallmentTestPolicy.installmentRules[2].requiredDocuments,
    grossAmount: 150000,
    alreadyClaimedAmount: 0,
    claimableAmount: 0,
    milestoneStatus: 'LOCKED'
  }
];

const testCombinedLines: readonly PaymentClaimLine[] = [
  {
    claimLineId: 'CLML-TEST-3001-1',
    claimId: 'CLM-TEST-3001',
    installmentRuleId: 'RULE-TEST-INST-1',
    installmentCode: 'INST_1',
    installmentTitle: '1st Installment (Mobilization)',
    sequence: 1,
    percentage: 30,
    grossAmount: 150000,
    deductionAmount: 0,
    netPayableAmount: 150000,
    lineStatus: 'PENDING'
  },
  {
    claimLineId: 'CLML-TEST-3001-2',
    claimId: 'CLM-TEST-3001',
    installmentRuleId: 'RULE-TEST-INST-2',
    installmentCode: 'INST_2',
    installmentTitle: '2nd Installment (Mid-Term Training)',
    sequence: 2,
    percentage: 40,
    grossAmount: 200000,
    deductionAmount: 5000,
    netPayableAmount: 195000,
    lineStatus: 'PENDING'
  }
];

const testCombinedDeductions: readonly ClaimDeduction[] = [
  {
    deductionId: 'DED-TEST-3001-1',
    claimId: 'CLM-TEST-3001',
    claimLineId: 'CLML-TEST-3001-2',
    category: 'PENALTY',
    reason: 'TEST DATA: Illustrative attendance shortfall deduction',
    amount: 5000,
    addedByRole: 'Auditor',
    addedAt: '2026-12-05T10:00:00Z'
  }
];

const testCombinedClaim: PaymentClaimRequest = {
  claimId: 'CLM-TEST-3001',
  claimNumber: 'PAY/TEST/2026/3001',
  schemeId: 'SCH-TEST-3INST',
  schemeName: 'Illustrative Three-Installment Scheme (TEST DATA)',
  schemeCategory: 'Rajvik',
  policyVersionId: 'POL-TEST-3INST-V1',
  batchId: 'BATCH-TEST-003',
  batchCode: 'TEST-KOT-2026-003',
  tpId: 'TP-TEST-001',
  tpName: 'Kota Kaushal Kendra (Test Partner)',
  isCombinedClaim: true,
  lines: testCombinedLines,
  deductions: testCombinedDeductions,
  breakdown: calculateClaimBreakdown(testCombinedLines, testCombinedDeductions),
  documents: [
    {
      documentId: 'DOC-TEST-1',
      docTypeCode: 'MOBILIZATION_PROOF',
      label: 'Mobilization Proof',
      fileName: 'test-mobilization-003.pdf',
      url: '/api/files/DOC-TEST-1/download',
      uploadedAt: '2026-12-04T09:00:00Z',
      linkExpiresAt: '2027-01-15T23:59:59Z',
      isLinkExpired: false
    },
    {
      documentId: 'DOC-TEST-2',
      docTypeCode: 'MIDTERM_ATTENDANCE',
      label: 'Mid-Term Attendance Sheet',
      fileName: 'test-midterm-003.pdf',
      url: '/api/files/DOC-TEST-2/download',
      uploadedAt: '2026-12-04T09:05:00Z',
      linkExpiresAt: '2027-01-15T23:59:59Z',
      isLinkExpired: false
    }
  ],
  claimStatus: 'SUBMITTED',
  settlement: {
    settlementId: 'SET-TEST-3001',
    claimId: 'CLM-TEST-3001',
    settlementStatus: 'NOT_STARTED'
  },
  availableActions: ['VIEW_DOCUMENTS', 'RAISE_QUERY', 'ADD_PENALTY', 'APPROVE_FOR_PAYMENT'],
  eligibilityReasons: [
    'TEST DATA: Policy POL-TEST-3INST-V1 has allowCombinedClaims = true.',
    'TEST DATA: Combined claim bundles Installment 1 (30%) and Installment 2 (40%).'
  ],
  deadlineAt: '2026-12-30T23:59:59Z',
  submittedAt: '2026-12-04T09:30:00Z',
  isPreview: true,
  isTestData: true
};

export const SCHEME_PAYMENT_PREVIEW_SCENARIOS: readonly SchemePaymentPreviewScenario[] = [
  {
    scenarioId: 'samarth-halfway',
    label: 'SAMARTH — Halfway Batch',
    description: '2-installment SAMARTH batch with 1st installment settled and 2nd installment eligible.',
    isTestData: false,
    policy: samarthPolicy,
    assignment: { batchId: 'BATCH-SAM-2026-041', policyVersionId: samarthPolicy.policyVersionId, sanctionReference: 'DEMO-SAN-SAM-041' },
    milestones: samarthMilestones,
    claims: [samarthClaim1]
  },
  {
    scenarioId: 'nari-shakti-halfway',
    label: 'Nari Shakti — Halfway Batch',
    description: '2-installment Nari Shakti batch with 1st installment queued for settlement and expired doc link.',
    isTestData: false,
    policy: nariShaktiPolicy,
    assignment: { batchId: 'BATCH-NS-2026-019', policyVersionId: nariShaktiPolicy.policyVersionId, sanctionReference: 'DEMO-SAN-NS-019' },
    milestones: nariShaktiMilestones,
    claims: [nariClaim1]
  },
  {
    scenarioId: 'three-installment-combined-test',
    label: 'Illustrative 3-Installment Policy (TEST DATA)',
    description: 'TEST DATA: Illustrative 3-installment policy allowing combined claims (1 claim with 2 lines).',
    isTestData: true,
    policy: threeInstallmentTestPolicy,
    assignment: { batchId: 'BATCH-TEST-003', policyVersionId: threeInstallmentTestPolicy.policyVersionId, sanctionReference: 'DEMO-SAN-TEST-003' },
    milestones: testThreeInstallmentMilestones,
    claims: [testCombinedClaim]
  }
];
