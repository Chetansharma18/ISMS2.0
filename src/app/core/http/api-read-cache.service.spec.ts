import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiReadCacheService } from './api-read-cache.service';
import { StorageService } from '../services/storage.service';

describe('ApiReadCacheService', () => {
  let service: ApiReadCacheService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ApiReadCacheService,
        {
          provide: StorageService,
          useValue: {
            getItem: (key: string) => (key === 'isms_user' ? { id: 'u1', role: 'super_admin' } : null)
          }
        }
      ]
    });
    service = TestBed.inject(ApiReadCacheService);
  });

  it('deduplicates and caches identical GET reads within TTL', () => {
    let calls = 0;
    const factory = () => {
      calls++;
      return of({ ok: true });
    };

    service.getOrFetch('/api/users?page=1', factory).subscribe();
    service.getOrFetch('/api/users?page=1', factory).subscribe();

    expect(calls).toBe(1);
  });

  it('invalidates cached resource entries on mutation', () => {
    let calls = 0;
    const factory = () => {
      calls++;
      return of([{ id: 1 }]);
    };

    service.getOrFetch('/api/master/courses?page=1', factory).subscribe();
    service.invalidateForMutation('/api/master/courses/5');
    service.getOrFetch('/api/master/courses?page=1', factory).subscribe();

    expect(calls).toBe(2);
  });

  it('marks auth and notification paths as non-cacheable', () => {
    expect(service.isCacheable('/api/auth/me')).toBe(false);
    expect(service.isCacheable('/api/notifications')).toBe(false);
    expect(service.isCacheable('/api/users?page=1')).toBe(true);
  });
});
