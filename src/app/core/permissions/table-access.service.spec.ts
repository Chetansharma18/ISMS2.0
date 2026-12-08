import { describe, expect, it } from 'vitest';
import { ApiError } from '../http/api-error';
import { isTransientError } from './table-access.service';

describe('TableAccessService: retrying GET /auth/permissions', () => {
  it('retries too-many-requests, connection and server errors', () => {
    expect(isTransientError(new ApiError(429, 'Too many requests'))).toBe(true);
    expect(isTransientError(new ApiError(0, 'Offline'))).toBe(true);
    expect(isTransientError(new ApiError(503, 'Unavailable'))).toBe(true);
  });

  it('does not retry answers that will not change on their own', () => {
    expect(isTransientError(new ApiError(401, 'Signed out'))).toBe(false);
    expect(isTransientError(new ApiError(403, 'Forbidden'))).toBe(false);
    expect(isTransientError(new ApiError(400, 'Bad request'))).toBe(false);
    expect(isTransientError(new Error('no status'))).toBe(false);
  });
});
