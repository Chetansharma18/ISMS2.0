import { describe, expect, it } from 'vitest';
import { apiPathOf, itemsOf, linkOf, unwrap } from './order-api';

describe('order-api helpers', () => {
  it('turns backend links into HttpService paths, only for our API', () => {
    expect(apiPathOf('/api/mou/7/accept')).toBe('/mou/7/accept');
    expect(apiPathOf('/api/ipa?eoiRefNo=X')).toBe('/ipa?eoiRefNo=X');
    expect(apiPathOf('https://evil.test/api/x')).toBeNull();
    expect(apiPathOf('//evil.test/api/x')).toBeNull();
    expect(apiPathOf('/other/x')).toBeNull();
  });

  it('offers an action only when the backend sent it', () => {
    const actions = { accept: { method: 'POST' as const, url: '/api/mou/7/accept' }, reject: null };
    expect(linkOf(actions, 'accept')?.url).toBe('/api/mou/7/accept');
    expect(linkOf(actions, 'reject')).toBeNull();
    expect(linkOf(actions, 'missing')).toBeNull();
    expect(linkOf(null, 'accept')).toBeNull();
  });

  it('reads list and record envelopes', () => {
    expect(itemsOf([{ id: 1 }])).toEqual([{ id: 1 }]);
    expect(itemsOf({ items: [{ id: 2 }], totalCount: 1 })).toEqual([{ id: 2 }]);
    expect(itemsOf({ Items: [{ id: 3 }] })).toEqual([{ id: 3 }]);
    expect(itemsOf({ data: { items: [{ id: 4 }] } })).toEqual([{ id: 4 }]);
    expect(unwrap({ data: { id: 5 } })).toEqual({ id: 5 });
    expect(unwrap({ id: 6 })).toEqual({ id: 6 });
  });
});
