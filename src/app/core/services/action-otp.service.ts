import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';

/** Actions confirmed with an OTP. The id is the sanction order for sanction-*, the EOI for ipa-*. */
export type OtpAction = 'sanction-sign' | 'sanction-publish' | 'ipa-sign' | 'ipa-publish';

/** An OTP sent to the signed-in user's own mobile. `demoOtp` is set only while no SMS gateway is configured. */
export interface OtpSent {
  action: OtpAction;
  id: number;
  destinationMasked: string;
  expiresAt: string;
  resendAllowedAt: string;
  demoOtp: string | null;
}

/**
 * The one OTP call of the portal (POST /otp/send). The backend checks that the user may take the action now, sends the
 * code and keeps it; the action's own endpoint then takes `{ otp }`.
 */
@Injectable({ providedIn: 'root' })
export class ActionOtpService {
  private readonly http = inject(HttpService);

  send(action: OtpAction, id: number): Observable<OtpSent> {
    return this.http.call(API_ENDPOINTS.OTP.SEND, { body: { action, id }, flags: { skipErrorToast: true } });
  }
}
