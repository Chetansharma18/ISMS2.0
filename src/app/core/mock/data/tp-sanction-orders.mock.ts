import type { TpSanctionOrder } from '../../../features/eoi/services/tp-sanction-order.model';
import { resolveMock } from '../mock.config';

export type { TpSanctionOrder };

/**
 * Dummy sanction orders shown on the training partner's Sanction Order page, as the partner sees them:
 * only the orders that sanction them, with their own district, sector, grade and target.
 * Not linked to the real applications or to the login yet.
 */


export const TP_SANCTION_ORDERS: TpSanctionOrder[] = resolveMock([
  {
    id: 'MMKVY-01',
    orderNo: 'RSLDC/SO/2026-27/0147',
    schemeTitle: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    refNo: 'RSLDC/EOI/2026/MMKVY-01',
    category: 'Rajvik',
    district: 'Alwar',
    sector: 'Handicraft & Local Resource Based Skills',
    grade: 'A+',
    target: 90,
    releasedOn: '14 Oct 2026, 12:40 AM'
  }
]);
