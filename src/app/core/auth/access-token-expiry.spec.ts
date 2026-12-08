import { describe, expect, it } from 'vitest';
import { ACCESS_TOKEN_SKEW_MS, accessTokenExpired, accessTokenExpiry } from './session-expiry.util';

describe('access token expiry (access_token_expires_at cookie)', () => {
  const at = '2026-12-08T10:00:00.0000000Z';
  const expiry = Date.parse(at);
  const cookies = `theme=dark; access_token_expires_at=${encodeURIComponent(at)}; other=1`;

  it('reads the expiry from the cookies, null when it is missing or unreadable', () => {
    expect(accessTokenExpiry(cookies)).toBe(expiry);
    expect(accessTokenExpiry('theme=dark')).toBeNull();
    expect(accessTokenExpiry('access_token_expires_at=not-a-date')).toBeNull();
    expect(accessTokenExpiry('')).toBeNull();
    expect(accessTokenExpiry(undefined)).toBeNull();
  });

  it('is expired from a little before the expiry, and never when it is unknown', () => {
    expect(accessTokenExpired(cookies, expiry - ACCESS_TOKEN_SKEW_MS - 1)).toBe(false);
    expect(accessTokenExpired(cookies, expiry - ACCESS_TOKEN_SKEW_MS)).toBe(true);
    expect(accessTokenExpired(cookies, expiry + 60_000)).toBe(true);
    expect(accessTokenExpired('theme=dark', expiry + 60_000)).toBe(false);
  });
});
