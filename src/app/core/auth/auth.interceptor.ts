import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { Observable, catchError, switchMap, throwError } from 'rxjs';
import { isApiUrl } from '../config/api.config';
import { SKIP_AUTH } from '../http/http-context';
import { AuthApiService } from './auth-api.service';
import { SessionExpiryService } from './session-expiry.service';
import { accessTokenExpired, needsSessionRefresh } from './session-expiry.util';
import { TokenService } from './token.service';

/**
 * Authentication for API requests:
 * - attaches `Authorization: Bearer <token>` when TokenService holds one (cookie sessions need nothing extra);
 * - before sending, when the session's access token is known to be expired (`access_token_expires_at` cookie) or a
 *   refresh is already under way, waits for one shared refresh. So no call goes out with an expired token: none
 *   fails with 401, and a public endpoint (e.g. GET /news) is never answered as for an anonymous visitor;
 * - on a 401 anyway (or a 400/403 saying the access token is missing or expired, see session-expiry.util), refreshes
 *   the session once (parallel failures share one refresh) and replays the request;
 * - when the refresh fails, ends the portal session once (SessionExpiryService): one message, back to the home page,
 *   and the waiting calls are not sent.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiUrl(req.url) || req.context.get(SKIP_AUTH)) return next(req);

  const tokens = inject(TokenService);
  const authApi = inject(AuthApiService);
  const sessionExpiry = inject(SessionExpiryService);
  const doc = inject(DOCUMENT, { optional: true });

  const withToken = (request: HttpRequest<unknown>): HttpRequest<unknown> => {
    const token = tokens.getAccessToken();
    return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  };

  /** One shared refresh; when it fails the session ends and `error` is passed on instead of sending the request. */
  const refreshThen = <T>(error: unknown, then: () => Observable<T>): Observable<T> =>
    authApi.refreshOnce().pipe(
      catchError(() => {
        tokens.clear();
        // Ends the portal session once and sends the user home (Login there opens RajSSO).
        sessionExpiry.expire();
        return throwError(() => error);
      }),
      switchMap(then)
    );

  const send = () =>
    next(withToken(req)).pipe(
      catchError((error: unknown) => {
        // 401, or an endpoint that checks the session itself and answers 400/403 "access token is required".
        if (!(error instanceof HttpErrorResponse) || !needsSessionRefresh(error.status, error.error)) {
          return throwError(() => error);
        }
        // Mid role switch the old session is gone on purpose and the new one is being opened: no refresh, no redirect.
        if (authApi.sessionPaused) {
          return throwError(() => error);
        }
        return refreshThen(error, () => next(withToken(req)));
      })
    );

  // Refresh first (shared) instead of sending a call that is bound to fail or to be answered anonymously.
  if (!authApi.sessionPaused && (authApi.refreshing || accessTokenExpired(doc?.cookie, Date.now()))) {
    const expired = new HttpErrorResponse({ status: 401, statusText: 'Session expired', url: req.urlWithParams });
    return refreshThen(expired, send);
  }
  return send();
};
