import { Injectable } from '@angular/core';
import { createPersistedStore } from '../../../core/services/persisted-store';
import type { TpIpa } from '../models/tp-ipa.model';

/** The IPAs issued to the signed-in training partner (resource `TP_IPAS`, read-only, from the API). */
@Injectable({ providedIn: 'root' })
export class TpIpaService {
  private readonly store = createPersistedStore<TpIpa>({
    dataKey: 'TP_IPAS',
    idKey: 'ipaId',
    writable: false
  });

  readonly ipas = this.store.items.asReadonly();

  find(ipaId: string): TpIpa | undefined {
    return this.ipas().find(ipa => ipa.ipaId === ipaId);
  }
}
