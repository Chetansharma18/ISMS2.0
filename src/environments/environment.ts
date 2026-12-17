import type { AppEnvironment } from './environment.model';

/**
 * Development settings, used by `ng serve` and every non-production build.
 * `apiUrl` is relative so requests go through the dev proxy (proxy.conf.json) and stay same-origin.
 */
export const environment: AppEnvironment = {
  production: false,
  apiUrl: '/api',
  api: {
    clientId: 'web',
    // Mandatory `x-api-key` header: the backend rejects API requests without it (MISSING_API_KEY). Identifies the
    // client only: anything in the browser bundle is public, so it must never be treated as a secret.
    apiKey: 'isms-secret-api-key-2026',
    withCredentials: true,
    timeoutMs: 30000
  },
  sso: {
    loginUrl: 'https://ssotest.rajasthan.gov.in/signin'
<<<<<<< HEAD
  },
  aspirantPortal: {
    enabled: false,
    registrationUrl: ''
=======
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  }
};
