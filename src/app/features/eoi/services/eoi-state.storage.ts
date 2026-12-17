<<<<<<< HEAD
import { Injectable } from '@angular/core';
=======
import { Injectable, inject } from '@angular/core';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
import { createPersistedStore, PersistedStore } from '../../../core/services/persisted-store';
import type {
  ApplicantResponse,
  IpaDocumentData,
  SanctionOrderDocumentData
} from './eoi-state.models';

<<<<<<< HEAD
=======

>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
/** API record of resource SANCTION_DOCUMENTS: the sanction order of one scheme. */
export interface SanctionDocumentRecord {
  /** The scheme id. */
  id: string;
  data: SanctionOrderDocumentData | null;
  released: boolean;
  updatedAt: string;
}

/** API record of resource IPA_DOCUMENTS: the IPA of one application. */
export interface IpaDocumentRecord {
  /** `${schemeId}__${appId}` */
  id: string;
  schemeId: string;
  appId: string;
  data: IpaDocumentData | null;
  released: boolean;
  /** Every e-signed copy, oldest first. */
  issued: IpaDocumentData[];
  updatedAt: string;
}

const ipaRecordId = (schemeId: string, appId: string): string => `${schemeId}__${appId}`;
const byLatest = <T extends { updatedAt: string }>(a: T, b: T): number => b.updatedAt.localeCompare(a.updatedAt);

/**
<<<<<<< HEAD
 * Persistence for EoiStateService: resources EOI_RESPONSES, SANCTION_DOCUMENTS and IPA_DOCUMENTS, loaded from the API
 * once and kept in memory so the document editors can read synchronously; every save is sent to the API. Nothing is
 * kept in the browser's storage.
=======
 * Persistence for EoiStateService: resources EOI_RESPONSES, SANCTION_DOCUMENTS and IPA_DOCUMENTS, loaded once and
 * kept in memory so the document editors can keep reading synchronously; every save is sent to the API.
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
 */
@Injectable({
  providedIn: 'root'
})
export class EoiStorage {
<<<<<<< HEAD
  readonly remoteResponses: PersistedStore<ApplicantResponse> = createPersistedStore<ApplicantResponse>({
    dataKey: 'EOI_RESPONSES'
  });
=======
  private readonly storage = inject(StorageService);

  readonly remoteResponses: PersistedStore<ApplicantResponse> = createPersistedStore<ApplicantResponse>({ dataKey: 'EOI_RESPONSES' });
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  private readonly sanctionDocs = createPersistedStore<SanctionDocumentRecord>({ dataKey: 'SANCTION_DOCUMENTS' });
  private readonly ipaDocs = createPersistedStore<IpaDocumentRecord>({ dataKey: 'IPA_DOCUMENTS' });

  // ---- Applicant responses -------------------------------------------------------------------

<<<<<<< HEAD
  loadResponses(): ApplicantResponse[] {
=======
  loadResponses(): ApplicantResponse[] | null {
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
    return this.remoteResponses.items();
  }

  saveResponses(responses: ApplicantResponse[]): void {
    this.remoteResponses.items.set(responses);
    this.remoteResponses.persist(responses);
<<<<<<< HEAD
=======
  }

  getString(key: string): string | null {
    return this.storage.getString(key);
  }

  setString(key: string, value: string): void {
    this.storage.setString(key, value);
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  }

  // ---- Sanction orders -----------------------------------------------------------------------

  markSanctionSubmitted(schemeId: string): void {
    this.upsertSanction(schemeId, rec => ({ ...rec, released: true }));
  }

<<<<<<< HEAD
  isSanctionSubmitted(_schemeId: string): boolean {
=======
  isSanctionSubmitted(schemeId: string): boolean {
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
    return this.sanctionDocs.items().some(rec => rec.released);
  }

  /** Saved sanction order for the scheme, falling back to the most recently saved one. */
  loadSanctionOrder(schemeId: string): SanctionOrderDocumentData | null {
    return this.sanctionRecord(schemeId)?.data
      ?? [...this.sanctionDocs.items()].filter(rec => rec.data).sort(byLatest)[0]?.data
      ?? null;
  }

  /** Sanction order saved for exactly this scheme (no fallback to another scheme's order). */
  loadSchemeSanctionOrder(schemeId: string): SanctionOrderDocumentData | null {
    return this.sanctionRecord(schemeId)?.data ?? null;
  }

  /** True once the sanction order of exactly this scheme has been e-signed and released. */
  isSchemeSanctionReleased(schemeId: string): boolean {
    return !!this.sanctionRecord(schemeId)?.released;
  }

  saveSanctionOrder(schemeId: string, data: SanctionOrderDocumentData): void {
    this.upsertSanction(schemeId, rec => ({ ...rec, data }));
  }

  // ---- IPAs ----------------------------------------------------------------------------------

  /** Saved IPA for the application, then for the scheme, then the most recently saved one. */
  loadIpa(schemeId: string, appId: string): IpaDocumentData | null {
    const withData = [...this.ipaDocs.items()].filter(rec => rec.data).sort(byLatest);
    return this.ipaRecord(schemeId, appId)?.data
      ?? withData.find(rec => rec.schemeId === schemeId)?.data
      ?? withData[0]?.data
      ?? null;
  }

  /** IPA saved for exactly this application (no fallback to another company's IPA). */
  loadAppIpa(schemeId: string, appId: string): IpaDocumentData | null {
    return this.ipaRecord(schemeId, appId)?.data ?? null;
  }

  /** True once the IPA of exactly this application has been e-signed and released. */
  isIpaReleased(schemeId: string, appId: string): boolean {
    return !!this.ipaRecord(schemeId, appId)?.released;
  }

  markIpaReleased(schemeId: string, appId: string): void {
    this.upsertIpa(schemeId, appId, rec => ({ ...rec, released: true }));
  }

  /** Every IPA that was e-signed for this application, oldest first. */
  loadIssuedIpas(schemeId: string, appId: string): IpaDocumentData[] {
    return this.ipaRecord(schemeId, appId)?.issued ?? [];
  }

  /** Keeps a copy of an e-signed IPA, so later drafts for the same application do not replace it. */
  appendIssuedIpa(schemeId: string, appId: string, data: IpaDocumentData): void {
    this.upsertIpa(schemeId, appId, rec => ({ ...rec, issued: [...rec.issued, data] }));
  }

  saveIpa(schemeId: string, appId: string, data: IpaDocumentData): void {
    this.upsertIpa(schemeId, appId, rec => ({ ...rec, data }));
  }

<<<<<<< HEAD
  // ---- Records -------------------------------------------------------------------------------
=======
  // ---- Records ----------------------------------------------------------------------
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

  private sanctionRecord(schemeId: string): SanctionDocumentRecord | undefined {
    return this.sanctionDocs.items().find(rec => rec.id === schemeId);
  }

  private ipaRecord(schemeId: string, appId: string): IpaDocumentRecord | undefined {
    const id = ipaRecordId(schemeId, appId);
    return this.ipaDocs.items().find(rec => rec.id === id);
  }

  private upsertSanction(schemeId: string, change: (rec: SanctionDocumentRecord) => SanctionDocumentRecord): void {
    const current = this.sanctionRecord(schemeId) ?? { id: schemeId, data: null, released: false, updatedAt: '' };
    const next = { ...change(current), updatedAt: new Date().toISOString() };
    this.sanctionDocs.items.update(list => [next, ...list.filter(rec => rec.id !== schemeId)]);
    this.sanctionDocs.persist();
  }

  private upsertIpa(schemeId: string, appId: string, change: (rec: IpaDocumentRecord) => IpaDocumentRecord): void {
    const id = ipaRecordId(schemeId, appId);
    const current = this.ipaRecord(schemeId, appId) ?? { id, schemeId, appId, data: null, released: false, issued: [], updatedAt: '' };
    const next = { ...change(current), updatedAt: new Date().toISOString() };
    this.ipaDocs.items.update(list => [next, ...list.filter(rec => rec.id !== id)]);
    this.ipaDocs.persist();
  }
}
