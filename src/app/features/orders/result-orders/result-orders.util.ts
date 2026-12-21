import type { BadgeVariant } from '../../../shared/components/table/table.types';

/** One row of GET /api/eoi/result-orders (EoiResultOrderRowDto). Times are UTC without a zone. */
export interface ResultOrderRow {
  id: number;
  eoiId: number;
  refNo: string;
  schemeName: string;
  /** Empanelment | Rejection */
  type: string;
  round: number;
  version: number;
  orderNo: string;
  /** Draft | Final | Signed | Published | Superseded | Discarded */
  status: string;
  applicationCount: number;
  isLatest: boolean;
  /** A decision changed after this draft was generated. */
  isStale: boolean;
  generatedAt: string;
  /** The order's signing authority. */
  signerName: string | null;
  signedBy: string | null;
  signedAt: string | null;
  publishedAt: string | null;
  hasSignedCopy: boolean;
  /** The signed-in user is this order's signing authority and may e-sign it now. */
  canESign: boolean;
  sNo?: number;
}

export const RESULT_ORDER_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  Draft: { label: 'Draft', variant: 'submitted' },
  Final: { label: 'Signed copy uploaded', variant: 'info' },
  Signed: { label: 'Signed', variant: 'success' },
  Published: { label: 'Released', variant: 'success' },
  Superseded: { label: 'Superseded', variant: 'neutral' },
  Discarded: { label: 'Discarded', variant: 'danger' }
};

export function resultOrderStatus(row: Pick<ResultOrderRow, 'status'>): { label: string; variant: BadgeVariant } {
  return RESULT_ORDER_STATUS[row.status] ?? { label: row.status, variant: 'neutral' };
}
