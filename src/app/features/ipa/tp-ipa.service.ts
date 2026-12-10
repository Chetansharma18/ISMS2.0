import { Injectable, inject, signal } from '@angular/core';
import { isMockEnabled } from '../../core/mock/mock.config';
import { TP_IPAS } from '../../core/mock/data/tp-ipas.mock';
import { IpaApiService } from '../ipa-orders/ipa-api.service';
import type { MyIpa } from '../ipa-orders/ipa.models';
import type { IpaCourseRow } from '../eoi/services/eoi-state.models';
import type { TpIpa } from './tp-ipa.model';

/** A published IPA from the backend, in the shape the training partner's screens (IPA list, SDC registration) use. */
export function toTpIpa(ipa: MyIpa): TpIpa {
  const courses: IpaCourseRow[] = ipa.lines.map((l, i) => ({
    id: String(i + 1), district: l.districtName ?? '', sector: l.sectorName ?? '', courseName: l.courseName ?? '', courseCode: l.courseCode ?? '',
    durationDays: 0, durationHours: 0, mandatoryOjt: '', minEdu: '', minAge: '', rnr: '', rCat: '', costC: 0, costH: 0, costToolkit: '',
    totalCostPerTrainee: 0, approvedTrainees: l.traineesPerBatch, costPerBatch: 0, cycles: l.cycles, totalBudget: 0, perDayHours: 0
  }));
  return {
    ipaId: `IPA-${ipa.id}`, apiId: ipa.id, ipaNumber: ipa.ipaNo, schemeId: String(ipa.eoiId), schemeTitle: ipa.schemeName, refNo: ipa.eoiRefNo,
    category: '', scheme: ipa.schemeName, schemeCategory: '', tpName: '', courses
  };
}

/**
 * The IPAs issued to the signed-in training partner: the published IPAs from the backend (GET /my/ipa), or the dummy
 * list while the TP_IPAS resource runs on mock data.
 */
@Injectable({ providedIn: 'root' })
export class TpIpaService {
  private readonly api = inject(IpaApiService);
  private readonly list = signal<TpIpa[]>(isMockEnabled('TP_IPAS') ? [...TP_IPAS] : []);
  readonly ipas = this.list.asReadonly();
  readonly loadError = signal('');

  constructor() {
    if (!isMockEnabled('TP_IPAS')) this.reload();
  }

  reload(): void {
    this.api.mine().subscribe({
      next: list => {
        this.loadError.set('');
        this.list.set(list.map(toTpIpa));
      },
      error: () => this.loadError.set('Your IPAs could not be loaded.')
    });
  }

  find(ipaId: string): TpIpa | undefined {
    return this.ipas().find(ipa => ipa.ipaId === ipaId);
  }
}
