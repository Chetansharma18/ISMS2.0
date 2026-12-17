/** Shape every environment file must follow, so a missing setting is a compile error. */
export interface AppEnvironment {
  production: boolean;
  /** Base URL of the backend API. Relative ('/api') when served behind a proxy or the same host. */
  apiUrl: string;
  api: {
    /** Sent as the `x-client` header on every API request. */
    clientId: string;
    /**
     * Sent as the `x-api-key` header on every API request; the backend requires it, so it must not be empty
     * (a unit test checks every environment file). Public: it identifies the client, it is not a secret.
     */
    apiKey: string;
    /** Send cookies (HttpOnly session cookies) with API requests. */
    withCredentials: boolean;
    /** Requests taking longer than this fail with a timeout error. 0 disables the timeout. */
    timeoutMs: number;
  };
  sso: {
    /** RajSSO login page the Login button sends the user to. */
    loginUrl: string;
  };
<<<<<<< HEAD
  aspirantPortal: {
    /** Enables direct redirection to the dedicated Aspirants registration portal when an approved URL is configured. */
    enabled: boolean;
    /** Approved external Aspirants portal URL (set per environment). */
    registrationUrl: string;
  };
=======
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
}
