import { Injectable, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Observable } from 'rxjs';
import { createPersistedStore } from '../../../core/services/persisted-store';
import { map } from 'rxjs/operators';
import type {
  ApplicantResponse,
  IpaDocumentData,
  SanctionOrderDocumentData,
  Scheme,
  ScrutinyDecisionInput
} from './eoi-state.models';
<<<<<<< HEAD
import {
  buildDefaultIpaData,
  buildDefaultSanctionOrderData
} from './eoi-state.seed';
=======
import { buildDefaultIpaData, buildDefaultSanctionOrderData } from './eoi-state.defaults';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
import { EoiStorage } from './eoi-state.storage';
import {
  applyScrutinyDecision,
  filterResponsesByScheme,
  findDecisionTargetIndex,
  findSchemeById,
  matchesApplicationId
} from './eoi-state.util';

// The data shapes live in eoi-state.models.ts; re-exported so existing imports keep working.
export * from './eoi-state.models';

/**
 * Public facade for EOI schemes, applicant responses and the sanction / IPA documents, all loaded from the API.
 * Blank document templates live in eoi-state.defaults.ts, pure rules in eoi-state.util.ts and the API stores in
 * eoi-state.storage.ts.
 */
@Injectable({
  providedIn: 'root'
})
export class EoiStateService {
  private readonly storage = inject(EoiStorage);

<<<<<<< HEAD
  /** Resource EOI_SCHEMES (read-only), from the API. */
  private readonly schemeStore = createPersistedStore<Scheme>({
    dataKey: 'EOI_SCHEMES',
    writable: false
  });
=======
  /** Resource EOI_SCHEMES (read-only). */
  private readonly schemeStore = createPersistedStore<Scheme>({ dataKey: 'EOI_SCHEMES', writable: false });
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

  private schemesSubject = new BehaviorSubject<Scheme[]>(this.schemeStore.items());
  public schemes$ = this.schemesSubject.asObservable();

  private responsesSubject = new BehaviorSubject<ApplicantResponse[]>([]);
  public responses$ = this.responsesSubject.asObservable();

  constructor() {
    // The lists follow the stores as they load from the server.
    toObservable(this.schemeStore.items).subscribe(list => {
      if (list !== this.schemesSubject.value) this.schemesSubject.next(list);
    });
    toObservable(this.storage.remoteResponses.items).subscribe(list => {
      if (list !== this.responsesSubject.value) this.responsesSubject.next(list);
    });
  }

<<<<<<< HEAD
  /** Re-reads the scrutiny records from the server. */
  resetResponses(): void {
=======
  /** Re-reads the applicant responses from the server. */
  reloadResponses(): void {
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
    this.storage.remoteResponses.reload();
  }

  private saveToStorage(responses: ApplicantResponse[]): void {
    this.storage.saveResponses(responses);
  }

  getSchemes(): Observable<Scheme[]> {
    return this.schemes$;
  }

  getSchemeById(schemeId: string): Observable<Scheme | undefined> {
    return this.schemes$.pipe(
      map(schemes => findSchemeById(schemes, schemeId))
    );
  }

  getResponses(schemeId?: string): Observable<ApplicantResponse[]> {
    return this.responses$.pipe(
      map(responses => filterResponsesByScheme(responses, schemeId))
    );
  }

  getResponseById(applicationId: string): Observable<ApplicantResponse | undefined> {
    return this.responses$.pipe(
      map(responses => responses.find(r => matchesApplicationId(r, applicationId)))
    );
  }

  /**
   * Registers a newly submitted EOI applicant response so the Department Scrutiny Desk
   * immediately sees the application, uploaded supporting documents, and document comments.
   */
  submitApplicantResponse(response: ApplicantResponse): void {
    const currentList = this.responsesSubject.getValue();
    if (currentList.some(r => r.id === response.id)) {
      return;
    }
    const updatedList = [response, ...currentList];
    this.responsesSubject.next(updatedList);
    this.saveToStorage(updatedList);
  }

  /**
   * Business Logic for Scrutiny Decision:
   * - If status is REJECTED -> automatically update emdStatus = 'REFUNDED'
   * - If status is APPROVED -> set emdStatus = 'PAID'
   * - Update state immutably and notify all subscribers
   */
  updateScrutinyDecision(applicationId: string, decision: ScrutinyDecisionInput): boolean {
    const currentList = this.responsesSubject.getValue();
    const targetIndex = findDecisionTargetIndex(currentList, applicationId);

    if (targetIndex === -1) {
      return false;
    }

    const updatedList = [...currentList];
    updatedList[targetIndex] = applyScrutinyDecision(currentList[targetIndex], decision);

    this.responsesSubject.next(updatedList);
    this.saveToStorage(updatedList);
    return true;
  }

  markSanctionSubmitted(schemeId: string): void {
    this.storage.markSanctionSubmitted(schemeId);
  }

  isSanctionSubmitted(schemeId: string): boolean {
    const currentResponses = this.responsesSubject.getValue();
    const hasPending = currentResponses.some(r => r.status === 'UNDER_SCRUTINY');
    if (hasPending) return false;

    return this.storage.isSanctionSubmitted(schemeId);
  }

  // ==========================================================================
  // SANCTION ORDER DOCUMENT STATE (PERSISTENT & SHARED ACROSS ADMIN & USER)
  // ==========================================================================
  getDefaultSanctionOrderData(schemeId: string = ''): SanctionOrderDocumentData {
    return buildDefaultSanctionOrderData(schemeId);
  }

  getSanctionOrderData(schemeId?: string): SanctionOrderDocumentData {
    const sId = schemeId || '';
    return this.storage.loadSanctionOrder(sId) ?? this.getDefaultSanctionOrderData(sId);
  }

  /** The sanction order saved for exactly this scheme (draft or released), or null. */
  getSchemeSanctionOrder(schemeId: string): SanctionOrderDocumentData | null {
    return this.storage.loadSchemeSanctionOrder(schemeId);
  }

  /** True once this scheme's sanction order has been e-signed and released. */
  isSchemeSanctionReleased(schemeId: string): boolean {
    return this.storage.isSchemeSanctionReleased(schemeId);
  }

  /** Keeps the sanction order as a draft: it is not released until it is e-signed. */
  saveSanctionOrderDraft(schemeId: string, data: SanctionOrderDocumentData): void {
    this.storage.saveSanctionOrder(schemeId, data);
  }

  saveSanctionOrderData(schemeId: string, data: SanctionOrderDocumentData): void {
    this.storage.saveSanctionOrder(schemeId, data);
    this.markSanctionSubmitted(schemeId);
  }

  // ==========================================================================
  // IN-PRINCIPLE APPROVAL (IPA) DOCUMENT STATE (PERSISTENT & SHARED)
  // ==========================================================================
  getDefaultIpaData(schemeId: string = '', appId: string = ''): IpaDocumentData {
    return buildDefaultIpaData(schemeId, appId);
  }

  getIpaData(schemeId?: string, appId?: string): IpaDocumentData {
    const sId = schemeId || '';
    const aId = appId || '';
    return this.storage.loadIpa(sId, aId) ?? this.getDefaultIpaData(sId, aId);
  }

  saveIpaData(schemeId: string, appId: string, data: IpaDocumentData): void {
    this.storage.saveIpa(schemeId, appId, data);
  }

  /** The IPA saved for exactly this application (draft or released), or null. */
  getAppIpa(schemeId: string, appId: string): IpaDocumentData | null {
    return this.storage.loadAppIpa(schemeId, appId);
  }

  /** True once this application's IPA has been e-signed and released. */
  isIpaReleased(schemeId: string, appId: string): boolean {
    return this.storage.isIpaReleased(schemeId, appId);
  }

  /** Saves the IPA and marks it released (it has been e-signed). */
  saveIpaReleased(schemeId: string, appId: string, data: IpaDocumentData): void {
    this.storage.saveIpa(schemeId, appId, data);
    this.storage.appendIssuedIpa(schemeId, appId, data);
    this.storage.markIpaReleased(schemeId, appId);
  }

  /** How many IPAs have been e-signed for this application. */
  getIssuedIpaCount(schemeId: string, appId: string): number {
    const issued = this.storage.loadIssuedIpas(schemeId, appId).length;
    // An IPA released before copies were kept still counts as one.
    return issued > 0 ? issued : this.storage.isIpaReleased(schemeId, appId) ? 1 : 0;
  }

  /** The IPA that was e-signed last for this application, or null when none has been. */
  getLatestIssuedIpa(schemeId: string, appId: string): IpaDocumentData | null {
    const issued = this.getIssuedIpas(schemeId, appId);
    return issued.length > 0 ? issued[issued.length - 1] : null;
  }

  /** Every IPA that was e-signed for this application, oldest first. */
  getIssuedIpas(schemeId: string, appId: string): IpaDocumentData[] {
    const issued = this.storage.loadIssuedIpas(schemeId, appId);
    if (issued.length > 0) return issued;
    // An IPA released before copies were kept is read from the saved document.
    const legacy = this.storage.isIpaReleased(schemeId, appId) ? this.storage.loadAppIpa(schemeId, appId) : null;
    return legacy ? [legacy] : [];
  }
}
