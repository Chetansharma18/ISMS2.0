import { Injectable, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { API_ENDPOINTS } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { toPaginated } from '../../../core/http/response-adapter';
import type { EoiOpenNotice } from '../../tenders/services/eoi-config.model';

export type PublicTenderStatus = 'Open' | 'Upcoming' | 'Closed' | 'Cancelled';

export interface PublicTenderDocument {
  id?: string;
  title: string;
  fileName: string;
  documentType?: string;
  url?: string;
}

export interface PublicTenderItem {
  id: string;
  eoiId?: number;
  refNo?: string;
  eoiRefNo?: string;
  date: string;
  closingDate?: string;
  startDate?: string;
  preBidDate?: string;
  clarificationDeadline?: string;
  openingDate?: string;
  category: string;
  schemeName?: string;
  schemeCategory?: string;
  issuingAuthority?: string;
  tenderType?: string;
  isNew: boolean;
  status: PublicTenderStatus;
  title: string;
  estimatedBudget?: number | string;
  emdAmount?: number | string;
  processingFee?: number | string;
  applicationFee?: number | string;
  eligibleOrganizations?: string;
  qualificationCriteria?: string;
  experienceRequirements?: string;
  requiredDocuments?: string[];
  termsAndConditions?: string;
  description?: string;
  scopeOfWork?: string;
  applicationInstructions?: string;
  documents?: PublicTenderDocument[];
}

export const PUBLIC_TENDERS: PublicTenderItem[] = [
  {
    id: 'RSLDC/EOI/MMKVY Cat I II III/2026-27/01',
    refNo: 'RSLDC/EOI/MMKVY Cat I II III/2026-27/01',
    date: '23 Jan 2026',
    category: 'MMKVY',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: true,
    status: 'Open',
    title: 'Expression of Interest for submission of proposal to undertake the Skill Training under MMKVY Scheme',
    description: 'Invitation for proposals from eligible Training Partners for implementation of short-term skill training programs under MMKVY across Rajasthan.',
    documents: [
      { title: 'EOI Notice & Guidelines', fileName: 'MMKVY_EOI_Notice_2026_27.pdf', documentType: 'EOI Document', url: '/dummy.pdf' }
    ]
  },
  {
    id: 'RSLDC/EOI/MNSKSY/2025-26/01',
    refNo: 'RSLDC/EOI/MNSKSY/2025-26/01',
    date: '17 Feb 2026',
    category: 'MNSKSY',
    schemeName: 'Mukhya Mantri Nari Shakti Kaushal Samarthya Yojana (MNSKSY)',
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: true,
    status: 'Open',
    title: 'Expression of Interest (EOI) MNSKSY in RSLDC.',
    description: 'Proposals invited from eligible training organizations for women-focused skill development initiatives under MNSKSY.',
    documents: [
      { title: 'MNSKSY EOI Document', fileName: 'MNSKSY_EOI_2025_26.pdf', documentType: 'EOI Document', url: '/dummy.pdf' }
    ]
  },
  {
    id: 'RSLDC/EOI/MMKVY Cat I II III/2024-25/01',
    refNo: 'RSLDC/EOI/MMKVY Cat I II III/2024-25/01',
    date: '26 Sep 2024',
    category: 'MMKVY',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: false,
    status: 'Closed',
    title: 'Expression of Interest for submission of proposal to undertake the Skill Training under MMKVY Scheme'
  },
  {
    id: 'RSLDC/EOI/IMSHAKTI/2024-25/01',
    refNo: 'RSLDC/EOI/IMSHAKTI/2024-25/01',
    date: '26 Sep 2024',
    category: 'IM_Shakti',
    schemeName: 'Indira Mahila Shakti Kaushal Samarthya Yojana',
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: false,
    status: 'Closed',
    title: 'Expression of Interest for submission of proposal to undertake the Skill Training under IM Shakti Scheme'
  },
  {
    id: 'RSLDC/EOI2023-24/Cat-III/RAJKVik RTD',
    refNo: 'RSLDC/EOI2023-24/Cat-III/RAJKVik RTD',
    date: '02 May 2023',
    category: 'RAJKVIKRTD',
    schemeName: 'RAJKVIK (Recruit-Train-Deploy)',
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: false,
    status: 'Closed',
    title: "EOI for Recruit-Train-Deploy (RTD) model under Mukhya Mantri Kaushal Vikas Yojana Category-1 'Rojgar Aadharit Jan Kaushal Vikas Karyakram (MMKVY-CAT-III RAJKVIK)' scheme of RSLDC"
  },
  {
    id: 'RSLDC/MMYKY2/EoI23-24/01',
    refNo: 'RSLDC/MMYKY2/EoI23-24/01',
    date: '05 Jul 2023',
    category: 'MMYKY',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana (MMYKY 2.0)',
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: false,
    status: 'Closed',
    title: 'EoI for MMYKY 2.0 for RSLDC'
  }
];

function mapNoticeToPublicTender(notice: EoiOpenNotice): PublicTenderItem {
  const n = notice as unknown as Record<string, unknown>;
  const ref = String(n['refNo'] ?? n['eoiRefNo'] ?? `EOI-${notice.id}`);
  const rawStatus = String(n['status'] ?? 'Open').toLowerCase();
  const status: PublicTenderStatus = rawStatus.includes('cancel')
    ? 'Cancelled'
    : rawStatus.includes('upcom')
      ? 'Upcoming'
      : rawStatus.includes('clos') || rawStatus.includes('expir')
        ? 'Closed'
        : 'Open';

  return {
    id: ref,
    eoiId: typeof notice.id === 'number' ? notice.id : undefined,
    refNo: ref,
    eoiRefNo: ref,
    date: String(n['dateOfOpening'] ?? n['publishedDate'] ?? n['createdAt'] ?? ''),
    closingDate: n['dateOfClosing'] ? String(n['dateOfClosing']) : undefined,
    category: String(n['eoiCategoryName'] ?? n['schemeCategoryName'] ?? 'EOI'),
    schemeName: String(n['schemeName'] ?? n['title'] ?? ''),
    schemeCategory: n['schemeCategoryName'] ? String(n['schemeCategoryName']) : undefined,
    issuingAuthority: 'Rajasthan Skill & Livelihoods Development Corporation (RSLDC)',
    tenderType: 'Expression of Interest (EOI)',
    isNew: status === 'Open',
    status,
    title: String(n['title'] ?? n['schemeName'] ?? ref),
    emdAmount: n['emdAmount'] as number | undefined,
    processingFee: n['processingFee'] as number | undefined,
    description: n['description'] ? String(n['description']) : undefined
  };
}

@Injectable({ providedIn: 'root' })
export class PublicTenderService {
  private readonly http = inject(HttpService, { optional: true });

  readonly tenders = signal<PublicTenderItem[]>(environment.useMockData ? PUBLIC_TENDERS : []);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);
  private loadedOnce = false;

  loadPublicTenders(force = false): void {
    if (this.loading() || (this.loadedOnce && !force)) return;
    if (!this.http || environment.useMockData) {
      this.tenders.set(PUBLIC_TENDERS);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.http
      .call<unknown>(API_ENDPOINTS.EOI_APPLY.NOTICES, {
        params: { page: 1, pageSize: 50 },
        flags: { skipErrorToast: true }
      })
      .pipe(
        map(res => toPaginated<EoiOpenNotice>(res).items.map(mapNoticeToPublicTender)),
        catchError(() => {
          this.error.set('Unable to load tenders.');
          return of(null);
        })
      )
      .subscribe(items => {
        this.loading.set(false);
        this.loadedOnce = true;
        this.tenders.set(items ?? []);
      });
  }
}
