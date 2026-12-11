import { Injectable, signal } from '@angular/core';

/** true: the user has a security PIN. false: they have none. null: not known yet. */
export type PinStatus = boolean | null;

/**
 * Whether each user has a security PIN, as the backend last reported it.
 *
 * The backend tells the frontend only during sign-in: a role that asks for a second check sends
 * `twoStepStatus.pin.isSet` with the challenge. A PIN sign-in or a successful "set PIN" also proves one exists.
 * Kept in memory per SSO ID for this session (nothing is written to the browser's storage); null until the backend
 * has said.
 */
@Injectable({ providedIn: 'root' })
export class PinStatusStore {
  private readonly all = signal<Record<string, boolean>>({});

  statusOf(ssoId: string | null | undefined): PinStatus {
    const key = this.key(ssoId);
    return key && key in this.all() ? this.all()[key] : null;
  }

  record(ssoId: string | null | undefined, isSet: boolean | null | undefined): void {
    const key = this.key(ssoId);
    if (!key || isSet === null || isSet === undefined) return;
    if (this.all()[key] === isSet) return;
    this.all.set({ ...this.all(), [key]: isSet });
  }

  private key(ssoId: string | null | undefined): string {
    return (ssoId ?? '').trim().toLowerCase();
  }
}
