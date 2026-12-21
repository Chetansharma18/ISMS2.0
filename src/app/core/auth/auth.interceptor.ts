import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { Observable, catchError, defer, switchMap, throwError } from 'rxjs';
import { isApiUrl } from '../config/api.config';
import { SKIP_AUTH } from '../http/http-context';
import { AuthApiService } from './auth-api.service';
import { SessionExpiryService } from './session-expiry.service';
import { accessTokenExpired, needsSessionRefresh } from './session-expiry.util';
import { TokenService } from './token.service';
import { StorageService } from '../services/storage.service';

/** The signed-in portal user, kept by AuthService (its STORAGE_KEY). */
const SIGNED_IN_USER_KEY = 'isms_user';

/**
 * Authentication for API requests:
 * - attaches `Authorization: Bearer <token>` when TokenService holds one (cookie sessions need nothing extra);
 * - before sending, when the session's access token is known to be expired (`access_token_expires_at` cookie) or a
 *   refresh is already under way, waits for one shared refresh. So no call goes out with an expired token: none
 *   fails with 401, and a public endpoint (e.g. GET /news) is never answered as for an anonymous visitor;
 * - while a refresh is under way no request is sent: every call, including one started at the same moment, waits
 *   for the refresh's answer and then goes out with the new token;
 * - on a 401 anyway (or a 400/403 saying the access token is missing or expired, see session-expiry.util), refreshes
 *   the session once (parallel failures share one refresh) and replays the request. A request that was already on
 *   its way with the old token when a refresh finished is simply replayed: it never starts a second refresh, which
 *   would reuse the already-used refresh token and end the session;
 * - when the refresh fails, ends the portal session once (SessionExpiryService): one message, back to the home page,
 *   and the waiting calls are not sent.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isApiUrl(req.url) || req.context.get(SKIP_AUTH)) return next(req);

  const tokens = inject(TokenService);
  const authApi = inject(AuthApiService);
  const sessionExpiry = inject(SessionExpiryService);
  const doc = inject(DOCUMENT, { optional: true });
  const storage = inject(StorageService);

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

  const send = (): Observable<HttpEvent<unknown>> =>
    defer(() => {
      // Which session this request goes out with: compared on a 401 below.
      const sentWithGeneration = authApi.refreshGeneration;
      return next(withToken(req)).pipe(
        catchError((error: unknown) => {
          // 401, or an endpoint that checks the session itself and answers 400/403 "access token is required".
          if (!(error instanceof HttpErrorResponse) || !needsSessionRefresh(error.status, error.error)) {
            return throwError(() => error);
          }
          // Mid role switch the old session is gone on purpose and the new one is being opened: no refresh, no redirect.
          if (authApi.sessionPaused) {
            return throwError(() => error);
          }
          // Sent with the old token before a refresh that has finished since: replay with the new token, no new refresh.
          if (!authApi.refreshing && authApi.refreshGeneration > sentWithGeneration) {
            return next(withToken(req));
          }
          // Otherwise one shared refresh (joined when already under way), then the replay.
          return refreshThen(error, () => next(withToken(req)));
        })
      );
    });

  const sessionExpiredError = () =>
    new HttpErrorResponse({ status: 401, statusText: 'Session expired', url: req.urlWithParams });

  // Decided when the request is about to go out: while a refresh is under way (or the access token is known to be
  // expired) it waits for the one shared refresh and is sent after its answer. After the refresh it is sent directly:
  // the refresh is still marked "under way" at the moment it answers, so checking again there would loop.
  // Only a signed-in portal user waits for the refresh up front: a visitor with a left-over expiry cookie (signed out,
  // session ended elsewhere) sends public calls (news, open EOIs) straight away instead of waiting on a refresh that
  // can only fail. A 401 still refreshes once below.
  return defer(() => {
    const signedIn = !!storage.getItem<unknown>(SIGNED_IN_USER_KEY);
    if (!authApi.sessionPaused && (authApi.refreshing || (signedIn && accessTokenExpired(doc?.cookie, Date.now())))) {
      return refreshThen(sessionExpiredError(), send);
    }
    return send();
  });
};
