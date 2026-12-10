import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { OtrFormService } from '../../features/registration/services/otr-form.service';
import { EoiDraftService } from '../services/eoi-draft.service';
import { StorageService } from '../services/storage.service';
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

const PENDING_EOI_KEY = 'isms_pending_eoi_intent';
const INTENT_TTL_MS = 15 * 60 * 1000;
const ADMIN_ROLES = new Set(['super_admin', 'dept_admin', 'dept_user', 'scheme_oic']);

/**
 * Coordinates the public "Apply for EOI" authentication & continuation workflow:
 * - Unauthenticated users see "SSO Login Required" (Cancel returns to Tender Details; Login with SSO saves intent & redirects).
 * - Authenticated users verify tender availability, role authorization, OTR completion, and existing draft/application before navigating.
 */
@Injectable({ providedIn: 'root' })
export class EoiContinuationService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly otrForm = inject(OtrFormService);
  private readonly eoiDrafts = inject(EoiDraftService);
  private readonly storage = inject(StorageService);
  private readonly popup = inject(PopupService);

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
      const ref: PopupRef<unknown> = this.popup.open({
        title: 'SSO Login Required',
        message:
          'To apply for this Expression of Interest (EOI), you are required to sign in using your Rajasthan SSO ID. Please log in through Rajasthan SSO to continue with the application process.',
        mode: 'info',
        size: 'sm',
        closeOnBackdrop: false,
        secondaryAction: {
          label: 'Cancel',
          variant: 'secondary',
          handler: (): void => ref.close({ action: 'secondary' })
        },
        primaryAction: {
          label: 'Login with SSO',
          variant: 'primary',
          handler: (): void => {
            this.savePendingIntent(tender);
            ref.close({ action: 'primary' });
            onBeforeNavigate?.();
            this.auth.triggerSsoRedirect();
          }
        }
      });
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

    if (ADMIN_ROLES.has(role)) {
      void this.popup.alert({
        title: 'Application Access Restricted',
        message:
          'Your current user role is not authorized to submit an application for this EOI. Please sign in using an eligible applicant account or contact the concerned department for assistance.',
        variant: 'info'
      });
      return undefined;
    }

    if (!this.isOtrReady()) {
      this.storage.setSessionItem(PENDING_EOI_KEY, intent);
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
    this.storage.setSessionItem(PENDING_EOI_KEY, intent);
  }

  consumePendingIntent(): PendingEoiIntent | null {
    const intent = this.peekPendingIntent();
    this.storage.removeSessionItem(PENDING_EOI_KEY);
    return intent;
  }

  private peekPendingIntent(): PendingEoiIntent | null {
    const raw = this.storage.getSessionItem<PendingEoiIntent>(PENDING_EOI_KEY);
    if (!raw || !raw.tenderId || !raw.createdAt) return null;
    if (Date.now() - raw.createdAt > INTENT_TTL_MS) {
      this.storage.removeSessionItem(PENDING_EOI_KEY);
      return null;
    }
    return raw;
  }

  private async continueAuthenticatedUser(tender: PublicTenderItem, onBeforeNavigate?: () => void): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    if (ADMIN_ROLES.has(user.role)) {
      await this.popup.alert({
        title: 'Application Access Restricted',
        message:
          'Your current user role is not authorized to submit an application for this EOI. Please sign in using an eligible applicant account or contact the concerned department for assistance.',
        variant: 'info'
      });
      return;
    }

    if (!this.isOtrReady()) {
      const ref: PopupRef<unknown> = this.popup.open({
        title: 'One Time Registration Required',
        message:
          'Your One Time Registration (OTR) profile must be completed before applying for this EOI. Please complete the required registration information to continue.',
        mode: 'info',
        size: 'sm',
        closeOnBackdrop: false,
        secondaryAction: {
          label: 'Cancel',
          variant: 'secondary',
          handler: (): void => ref.close({ action: 'secondary' })
        },
        primaryAction: {
          label: 'Complete One Time Registration',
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

  private isOtrReady(): boolean {
    const user = this.auth.currentUser();
    if (user?.role === 'existing_user') return true;
    return this.otrForm.formData().status === 'Submitted';
  }
}
