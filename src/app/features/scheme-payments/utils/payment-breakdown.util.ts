import {
  ClaimAmountBreakdown,
  ClaimAmountLineSummary,
  ClaimDeduction,
  PaymentClaimLine
} from '../models/scheme-payment.model';

function roundInr(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * Single authoritative frontend calculation breakdown helper reused across
 * Training Partner, Auditor, and Finance screens.
 * Production payable amounts remain authoritative on the backend.
 */
export function calculateClaimBreakdown(
  lines: readonly PaymentClaimLine[],
  deductions: readonly ClaimDeduction[]
): ClaimAmountBreakdown {
  const grossClaimAmount = roundInr(lines.reduce((sum, l) => sum + (l.grossAmount || 0), 0));

  let penaltyAmount = 0;
  let tdsAmount = 0;
  let recoveryAmount = 0;
  let adjustmentAmount = 0;

  for (const d of deductions) {
    const amt = d.amount || 0;
    if (d.category === 'PENALTY') penaltyAmount += amt;
    else if (d.category === 'TDS') tdsAmount += amt;
    else if (d.category === 'RECOVERY') recoveryAmount += amt;
    else if (d.category === 'ADJUSTMENT') adjustmentAmount += amt;
  }

  penaltyAmount = roundInr(penaltyAmount);
  tdsAmount = roundInr(tdsAmount);
  recoveryAmount = roundInr(recoveryAmount);
  adjustmentAmount = roundInr(adjustmentAmount);

  const totalDeductions = roundInr(penaltyAmount + tdsAmount + recoveryAmount + adjustmentAmount);
  const netPayableAmount = roundInr(Math.max(0, grossClaimAmount - totalDeductions));

  const lineBreakdown: ClaimAmountLineSummary[] = lines.map(line => {
    const lineDeductions = roundInr(
      deductions
        .filter(d => d.claimLineId === line.claimLineId)
        .reduce((sum, d) => sum + (d.amount || 0), 0)
    );
    const effectiveDeduction = lineDeductions > 0 ? lineDeductions : roundInr(line.deductionAmount || 0);
    return {
      claimLineId: line.claimLineId,
      installmentRuleId: line.installmentRuleId,
      installmentTitle: line.installmentTitle,
      grossAmount: roundInr(line.grossAmount),
      deductionAmount: effectiveDeduction,
      netPayableAmount: roundInr(Math.max(0, line.grossAmount - effectiveDeduction))
    };
  });

  return {
    currency: 'INR',
    grossClaimAmount,
    penaltyAmount,
    tdsAmount,
    recoveryAmount,
    adjustmentAmount,
    totalDeductions,
    netPayableAmount,
    lineBreakdown
  };
}
