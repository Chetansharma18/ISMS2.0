import { formatDate, formatTime } from '../../../shared/utils/date.util';
import type { ApplicantResponse, Scheme, ScrutinyDecisionInput } from './eoi-state.models';

/** Pure helpers behind EoiStateService (no Angular, storage or clock access). */

/** Scheme lookup used by `getSchemeById` (matches the id, or a ref number containing it). */
export function findSchemeById(schemes: Scheme[], schemeId: string): Scheme | undefined {
  return schemes.find(s => s.id === schemeId || s.refNo.includes(schemeId));
}

/** Responses belonging to a scheme; no id (or 'ALL') returns every response. */
export function filterResponsesByScheme(responses: ApplicantResponse[], schemeId?: string): ApplicantResponse[] {
  if (!schemeId || schemeId === 'ALL') return responses;
  return responses.filter(r => r.schemeId === schemeId || r.eoiRefNo.includes(schemeId));
}

<<<<<<< HEAD
/** Lookup used by `getResponseById`: the response id or its registration number. */
export function matchesApplicationId(r: ApplicantResponse, applicationId: string): boolean {
  return r.id === applicationId || r.regNumber === applicationId;
}
/** Index of the response a scrutiny decision applies to (narrower alias set than `matchesApplicationId`). */
=======
/** Lookup used by `getResponseById`: accepts the response id or the registration number. */
export function matchesApplicationId(r: ApplicantResponse, applicationId: string): boolean {
  return r.id === applicationId || r.regNumber === applicationId;
}

/** Index of the response a scrutiny decision applies to (same match as `matchesApplicationId`). */
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
export function findDecisionTargetIndex(list: ApplicantResponse[], applicationId: string): number {
  return list.findIndex(r => matchesApplicationId(r, applicationId));
}

/**
 * Returns the response with a scrutiny decision applied (immutably):
 * - REJECTED refunds the EMD, APPROVED keeps it as PAID
 * - the technical score is clamped to 0-100
 */
export function applyScrutinyDecision(
  target: ApplicantResponse,
  decision: ScrutinyDecisionInput,
  now: Date = new Date()
): ApplicantResponse {
  const isApproved = decision.status === 'APPROVED';
  const isReverted = decision.status === 'REVERTED';
  const isUnderScrutiny = decision.status === 'UNDER_SCRUTINY';
  const updatedEmdStatus = (isApproved || isReverted || isUnderScrutiny) ? 'PAID' : 'REFUNDED';
  const statusDisplay = isApproved
    ? 'Approved'
    : isReverted
      ? 'Reverted'
      : isUnderScrutiny
        ? 'Under Review'
        : 'Rejected';

  return {
    ...target,
    status: decision.status,
    statusDisplay: statusDisplay,
    emdStatus: updatedEmdStatus,
    activityLog: decision.activityLog ?? target.activityLog,
    appeal: decision.appeal !== undefined ? decision.appeal : target.appeal,
    uploadedDocuments: decision.uploadedDocuments ?? target.uploadedDocuments,
    scrutinyDetails: {
      technicalScore: Math.min(100, Math.max(0, decision.technicalScore ?? target.scrutinyDetails?.technicalScore ?? 0)),
      grade: decision.grade ?? target.scrutinyDetails?.grade,
      remarks: decision.remarks ?? target.scrutinyDetails?.remarks,
      disqualificationReason: decision.disqualificationReason !== undefined
        ? decision.disqualificationReason
        : target.scrutinyDetails?.disqualificationReason,
      approvalDocument: decision.approvalDocument ?? target.scrutinyDetails?.approvalDocument,
      shortfall: decision.shortfall ?? target.scrutinyDetails?.shortfall,
      remarksHistory: decision.remarksHistory ?? target.scrutinyDetails?.remarksHistory,
      scrutinyOfficer: decision.scrutinyOfficer || target.scrutinyDetails?.scrutinyOfficer || 'Committee Member 1',
      decisionTimestamp: `${formatDate(now)} ${formatTime(now)}`
    }
  };
}
