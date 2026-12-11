import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';
import { unwrapData } from '../http/response-adapter';
import { hasFilledOtrFromRegStatus } from '../../features/profile/profile-view.util';
import type { OtrRegistrationStatusDto } from '../../features/registration/models/otr-api.model';
import { EoiDraftService } from '../services/eoi-draft.service';
import { TableAccessService } from '../permissions/table-access.service';
import { PopupService } from '../../shared/ui/popup/services/popup.service';
import type { PopupRef } from '../../shared/ui/popup/services/popup-ref';
import type { PublicTenderItem } from '../../features/landing/services/public-tender.service';

export interface PendingEoiIntent {
  tenderId: string;
  eoiId?: number;
  refNo: string;
  title: string;
  createdAt: number;
}

const INTENT_TTL_MS = 15 * 60 * 1000;

/**
 * Coordinates the public "Apply for EOI" authentication & continuation workflow:
 * - Unauthenticated users are sent straight to the SSO login page (the chosen EOI is kept as the pending intent).
 * - Authenticated users verify tender availability, role authorization, OTR completion, and existing draft/application before navigating.
 */
@Injectable({ providedIn: 'root' })
export class EoiContinuationService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly eoiDrafts = inject(EoiDraftService);
  private readonly popup = inject(PopupService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly http = inject(HttpService);
  /** The EOI the user chose before signing in, kept in memory only (not in the browser's storage). */
  private pendingIntent: PendingEoiIntent | null = null;

  async applyForTender(tender: PublicTenderItem, onBeforeNavigate?: () => void): Promise<void> {
    if (tender.status !== 'Open') {
      await this.popup.alert({
        title: 'Applications Closed',
        message: 'Applications for this EOI are no longer being accepted.',
        variant: 'info'
      });
      return;
    }

    const user = this.auth.currentUser();
    if (!user) {
      this.savePendingIntent(tender);
      onBeforeNavigate?.();
      this.auth.proceedToSsoLogin();
      return;
    }

    await this.continueAuthenticatedUser(tender, onBeforeNavigate);
  }

  /** Called after SSO sign-in completes to resume a pending EOI application if one was saved. */
  async resumePendingIntentIfAny(): Promise<boolean> {
    const intent = this.consumePendingIntent();
    if (!intent) return false;

    const synthetic: PublicTenderItem = {
      id: intent.tenderId,
      eoiId: intent.eoiId,
      refNo: intent.refNo,
      title: intent.title,
      date: '',
      category: 'EOI',
      isNew: true,
      status: 'Open'
    };

    await this.continueAuthenticatedUser(synthetic);
    return true;
  }

  hasPendingIntent(): boolean {
    return this.peekPendingIntent() !== null;
  }

  /**
   * Consumes any pending EOI intent after SSO sign-in and returns a validated internal route
   * (or `undefined` if the user's role is not permitted to apply, showing a restriction notice).
   */
  resolvePostLoginRedirect(role: string): string | undefined {
    const intent = this.consumePendingIntent();
    if (!intent) return undefined;

    if (!this.canApply()) return undefined;

    if (!this.isOtrReady()) {
      this.pendingIntent = intent;
      return '/registration';
    }

    const refNo = encodeURIComponent(intent.refNo || intent.tenderId);
    if (intent.eoiId) {
      return `/scheme-form?eoiId=${encodeURIComponent(String(intent.eoiId))}&refNo=${refNo}`;
    }
    return `/tenders?viewRefNo=${refNo}`;
  }

  savePendingIntent(tender: PublicTenderItem): void {
    const intent: PendingEoiIntent = {
      tenderId: tender.id,
      eoiId: tender.eoiId,
      refNo: tender.refNo || tender.id,
      title: tender.title,
      createdAt: Date.now()
    };
    this.pendingIntent = intent;
  }

  consumePendingIntent(): PendingEoiIntent | null {
    const intent = this.peekPendingIntent();
    this.pendingIntent = null;
    return intent;
  }

  private peekPendingIntent(): PendingEoiIntent | null {
    const raw = this.pendingIntent;
    if (!raw || !raw.tenderId || !raw.createdAt) return null;
    if (Date.now() - raw.createdAt > INTENT_TTL_MS) {
      this.pendingIntent = null;
      return null;
    }
    return raw;
  }

  private async continueAuthenticatedUser(tender: PublicTenderItem, onBeforeNavigate?: () => void): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    // The Apply button is disabled without the permission; this guards other callers (e.g. a resumed intent).
    if (!this.canApply()) return;

    // Asked of the backend (GET /otr/me/reg-status): the prompt shows only when the user has no registration at all.
    if (!(await this.hasOrganisationRegistration())) {
      const ref: PopupRef<unknown> = this.popup.open({
        title: 'Organization Registration Form Required',
        message:
          'Fill in the Organization Registration Form before applying for this EOI.',
        mode: 'info',
        size: 'sm',
        closeOnBackdrop: false,
        secondaryAction: {
          label: 'Cancel',
          variant: 'secondary',
          handler: (): void => ref.close({ action: 'secondary' })
        },
        primaryAction: {
          label: 'Fill Organization Registration Form',
          variant: 'primary',
          handler: (): void => {
            this.savePendingIntent(tender);
            ref.close({ action: 'primary' });
            onBeforeNavigate?.();
            void this.router.navigate(['/registration']);
          }
        }
      });
      return;
    }

    const refNo = tender.refNo || tender.id;
    onBeforeNavigate?.();

    if (tender.eoiId) {
      void this.router.navigate(['/scheme-form'], {
        queryParams: { eoiId: tender.eoiId, refNo }
      });
      return;
    }

    void this.router.navigate(['/tenders'], { queryParams: { viewRefNo: refNo } });
  }

  /** The signed-in role may apply for an EOI: POST on EoiApplications in GET /auth/permissions. */
  canApply(): boolean {
    return !!this.auth.currentUser() && this.tableAccess.can('EoiApplications', 'POST');
  }

  /** The last answer of GET /otr/me/reg-status (null: not asked yet). */
  private registrationExists: boolean | null = null;

  /**
   * True when the backend holds any Organization Registration Form of the user (submitted, in draft, or any step
   * saved). When the check fails the applicant goes on, and the application form shows the backend's own answer.
   */
  private async hasOrganisationRegistration(): Promise<boolean> {
    try {
      const status = await firstValueFrom(
        this.http.call<OtrRegistrationStatusDto>(API_ENDPOINTS.OTR.REG_STATUS, { flags: { skipErrorToast: true, skipCache: true } })
      );
      this.registrationExists = hasFilledOtrFromRegStatus(unwrapData(status) as OtrRegistrationStatusDto);
    } catch {
      this.registrationExists = true;
    }
    return this.registrationExists;
  }

  /** For the synchronous redirect after sign-in: the last known answer (unknown counts as registered). */
  private isOtrReady(): boolean {
    return this.registrationExists !== false;
  }
}
