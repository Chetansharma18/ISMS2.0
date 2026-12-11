import { Injectable, inject } from '@angular/core';
import { Observable, finalize, map, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { API_ENDPOINTS } from '../config/api.config';
import { HttpService } from '../http/http.service';
import type { CurrentUserResponse, LoginStepResponse, LogoutResponse, TwoStepMethod } from './auth-api.models';
import { TokenService } from './token.service';

/** Whatever token fields a session / refresh response carries; all optional because cookie sessions send none. */
interface TokenResponse {
  accessToken?: string | null;
  token?: string | null;
  data?: { accessToken?: string | null; token?: string | null } | null;
}

function extractAccessToken(res: TokenResponse | null | undefined): string | null {
  return res?.accessToken ?? res?.token ?? res?.data?.accessToken ?? res?.data?.token ?? null;
}

/**
 * Backend calls of the session itself. The sign-in steps (login token, role, second factor) carry their one-time
 * tokens in HttpOnly cookies set by the backend, so the bodies only hold the user's choices.
 * Used by SsoLoginFlowService, AuthService and the auth interceptor; screens never call these directly.
 */
@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpService);
  private readonly tokens = inject(TokenService);
  private refreshInFlight$: Observable<void> | null = null;

  private get client(): string {
    return environment.api.clientId;
  }

  // ---- Sign-in steps ------------------------------------------------------------------------

  /** Exchanges the login_callback_token cookie (set by the SSO callback) for the session or the next step. */
  verifyLoginToken(token?: string | null): Observable<LoginStepResponse> {
    return this.http.call<LoginStepResponse>(API_ENDPOINTS.AUTH.VERIFY_LOGIN_TOKEN, {
      // The backend uses the cookie when present, otherwise this token (handed over in the return URL).
      body: token ? { token, client: this.client } : { client: this.client },
      flags: { skipAuth: true, skipErrorToast: true }
    });
  }

  /** Chooses the role to sign in with when the user holds several. */
  selectRole(roleId: number): Observable<LoginStepResponse> {
    return this.http.call<LoginStepResponse>(API_ENDPOINTS.AUTH.SELECT_ROLE, {
      body: { roleId, client: this.client },
      flags: { skipAuth: true, skipErrorToast: true }
    });
  }

  /**
   * Starts a role switch for the signed-in user. On success the backend keeps the current session intact until
   * verification finishes and returns a fresh login token for the new role (`loginCallbackToken`, also set as a cookie
   * for web), which `verifyLoginToken` exchanges (running 2FA when the new role needs it).
   */
  switchRole(roleId: number): Observable<LoginStepResponse> {
    return this.http.call<LoginStepResponse>(API_ENDPOINTS.AUTH.SWITCH_ROLE, {
      body: { roleId, client: this.client },
      flags: { skipErrorToast: true }
    });
  }

  /**
   * True between a successful switch-role and the end of the new sign-in steps. The old session no longer exists then,
   * so a 401 from a background call must not try a refresh or send the user to the sign-in page (auth interceptor).
   */
  sessionPaused = false;

  /** Sends the OTP of the pending second-factor challenge to the user's registered mobile. */
  sendOtp(): Observable<unknown> {
    return this.http.call(API_ENDPOINTS.AUTH.TWO_STEP_SEND_OTP, {
      body: {},
      flags: { skipAuth: true, skipErrorToast: true }
    });
  }

  /** Verifies the OTP or PIN; on success the backend sets the session cookies. */
  verifyTwoStep(method: TwoStepMethod, code: string): Observable<LoginStepResponse> {
    return this.http.call<LoginStepResponse>(API_ENDPOINTS.AUTH.TWO_STEP_VERIFY, {
      body: { method, code, client: this.client },
      flags: { skipAuth: true, skipErrorToast: true }
    });
  }

  /** Checks whether the signed-in user currently has a security PIN set on the backend. */
  getPinStatus(): Observable<{ success?: boolean; isPinSet?: boolean }> {
    return this.http.call(API_ENDPOINTS.AUTH.TWO_STEP_PIN_STATUS, {
      flags: { skipErrorToast: true }
    });
  }

  /** Sends a verification OTP for resetting an existing security PIN. */
  sendPinResetOtp(): Observable<{ success?: boolean; message?: string; tempOtp?: string }> {
    return this.http.call(API_ENDPOINTS.AUTH.TWO_STEP_PIN_SEND_OTP, {
      body: {},
      flags: { skipErrorToast: true }
    });
  }

  /**
   * Sets or resets the security PIN. With `setupToken` (sign-in, nothing set up yet) it works before the session
   * exists; without it the signed-in session is used (profile) and requires verification (`currentPin` or `otpCode`)
   * when replacing an existing PIN.
   */
  setPin(
    pin: string,
    setupTokenOrOptions?:
      | string
      | null
      | { setupToken?: string | null; confirmPin?: string; currentPin?: string; otpCode?: string }
  ): Observable<{ success?: boolean; message?: string }> {
    const opts = typeof setupTokenOrOptions === 'string' || setupTokenOrOptions == null
      ? { setupToken: setupTokenOrOptions }
      : setupTokenOrOptions;
    const body: Record<string, string> = { pin };
    if (opts.confirmPin) body['confirmPin'] = opts.confirmPin;
    if (opts.currentPin) body['currentPin'] = opts.currentPin;
    if (opts.otpCode) body['otpCode'] = opts.otpCode;
    if (opts.setupToken) body['setupToken'] = opts.setupToken;
    return this.http.call(API_ENDPOINTS.AUTH.TWO_STEP_SET, {
      params: { type: 'pin' },
      body,
      flags: { skipErrorToast: true, skipAuth: !!opts.setupToken }
    });
  }

  // ---- Session ------------------------------------------------------------------------------

  /** True while a refresh is under way: other API calls wait for it instead of going out with the old token. */
  get refreshing(): boolean {
    return this.refreshInFlight$ !== null;
  }

  /**
   * Counts the successful refreshes. A request notes it when sent: if it fails with 401 and the count has grown since,
   * it was sent with the old token before that refresh, so it is replayed with the new one instead of refreshing again
   * (a second refresh would reuse the refresh token the first one already used, and fail).
   */
  get refreshGeneration(): number {
    return this._refreshGeneration;
  }
  private _refreshGeneration = 0;

  /** `refresh()`, shared: requests failing with 401 at the same time wait for one refresh call. */
  refreshOnce(): Observable<void> {
    this.refreshInFlight$ ??= this.refresh().pipe(
      tap(() => this._refreshGeneration++),
      finalize(() => (this.refreshInFlight$ = null)),
      shareReplay({ bufferSize: 1, refCount: false })
    );
    return this.refreshInFlight$;
  }

  /**
   * Asks the backend for a new access token (the refresh token travels as an HttpOnly cookie).
   * A token in the body, when there is one, replaces the stored bearer token.
   */
  refresh(): Observable<void> {
    return this.http
      .call<TokenResponse>(API_ENDPOINTS.AUTH.REFRESH_TOKEN, {
        body: { client: this.client },
        flags: { skipAuth: true, skipErrorToast: true, skipLoading: true }
      })
      .pipe(
        map(res => {
          const token = extractAccessToken(res);
          if (token) this.tokens.setAccessToken(token);
        })
      );
  }

  /** The signed-in user with roles and permissions, or a 401 when there is no session. */
  session(): Observable<CurrentUserResponse> {
    return this.http.call<CurrentUserResponse>(API_ENDPOINTS.AUTH.SESSION, { flags: { skipErrorToast: true } });
  }

  /** Where "Back to SSO" posts and the SSO token it posts (`{ url, fieldName, token }`). */
  backToSsoTarget(): Observable<{ url?: string; fieldName?: string; token?: string }> {
    return this.http.call(API_ENDPOINTS.AUTH.BACK_TO_SSO_TARGET, { flags: { skipErrorToast: true } });
  }

  /** Extends the RajSSO session; call every few minutes while the user is active. */
  keepAlive(): Observable<unknown> {
    return this.http.call(API_ENDPOINTS.AUTH.KEEP_ALIVE, {
      body: {},
      flags: { skipErrorToast: true, skipLoading: true }
    });
  }

  /** Ends the server session and clears its cookies. `redirectUrl` completes the sign-out at RajSSO. */
  logout(): Observable<LogoutResponse> {
    return this.http.call<LogoutResponse>(API_ENDPOINTS.AUTH.LOGOUT, {
      body: {},
      flags: { skipAuth: true, skipErrorToast: true }
    });
  }
}
