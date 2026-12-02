import { Injectable, inject } from '@angular/core';
import { StorageService } from '../services/storage.service';
import { MOCK_CONFIG, isMockEnabled } from './mock.config';
import { PaginatedResponse, QueryOptions } from '../models/common.model';
import {
  MOCK_SCHEMES,
  MOCK_USERS,
  MOCK_MANAGEMENT_USERS,
  MOCK_SDC_CENTRES,
  MOCK_BATCHES,
  MOCK_ASPIRANTS,
  MOCK_IPA_LIST,
  MOCK_EOI_APPLICANTS,
  MOCK_SECTORS,
  MOCK_COURSES,
  MOCK_DISTRICTS,
  MOCK_SANCTION_ORDERS,
  MOCK_GRIEVANCES,
  MOCK_ADMIN_GRIEVANCES,
  MOCK_SUBMITTED_TENDERS,
  MOCK_COURSE_MASTER_ITEMS,
  MOCK_SECTOR_MASTER_ITEMS,
  MOCK_DESIGNATION_MASTER_ITEMS,
  MOCK_DISTRICT_BLOCK_MASTER_ITEMS,
  MOCK_DISTRICT_MASTER_ITEMS,
  MOCK_EOI_CATEGORY_ITEMS,
  MOCK_PERMISSION_MASTER_ITEMS,
  MOCK_SCHEME_MASTER_ITEMS,
  MOCK_USER_ROLE_MASTER_ITEMS,
  MOCK_SCHEME_CATEGORY_MASTER_ITEMS,
  MOCK_REMARK_MASTER_ITEMS,
  MOCK_GRADING_MASTER_ITEMS,
  MOCK_DOC_MASTER_ITEMS,
  MOCK_ANNEXURE_MASTER_ITEMS,
  MOCK_TWO_STEP_VERIFICATION_ITEMS,
  MOCK_CAMERA_BATCHES,
  MOCK_DYNAMIC_FORM_BUILDER_ITEMS
} from './data';

/** Canonical definition lives in core/models; re-exported for existing callers. */
export type { QueryOptions };

/** Same shape as the canonical PaginatedResponse in core/models; kept as an alias for existing callers. */
export type QueryResult<T> = PaginatedResponse<T>;

/** Views a stored record as a string-keyed bag for dynamic (key-driven) property reads. */
export function asRecord(item: unknown): Record<string, unknown> {
  return item as Record<string, unknown>;
}

/**
 * Centralized Mock Database Service
 * Provides in-memory data store with search, pagination, filtering, persistence,
 * and standard CRUD semantics for all resources.
 */
@Injectable({
  providedIn: 'root'
})
export class MockDatabaseService {
  private readonly storage = inject(StorageService);
  private readonly store = new Map<string, any[]>();

  // Initial seed definitions
  private readonly seeds: Record<string, any[]> = {
    SCHEMES: MOCK_SCHEMES,
    USERS: MOCK_MANAGEMENT_USERS,
    SDC: MOCK_SDC_CENTRES,
    BATCHES: MOCK_BATCHES,
    ASPIRANTS: MOCK_ASPIRANTS,
    IPA: MOCK_IPA_LIST,
    EOI: MOCK_EOI_APPLICANTS,
    SECTORS: MOCK_SECTOR_MASTER_ITEMS,
    COURSES: MOCK_COURSE_MASTER_ITEMS,
    DISTRICTS: MOCK_DISTRICT_BLOCK_MASTER_ITEMS,
    DISTRICT_MASTERS: MOCK_DISTRICT_MASTER_ITEMS,
    SANCTION_ORDERS: MOCK_SANCTION_ORDERS,
    GRIEVANCES: MOCK_GRIEVANCES,
    ADMIN_GRIEVANCES: MOCK_ADMIN_GRIEVANCES,
    SUBMITTED_TENDERS: MOCK_SUBMITTED_TENDERS,
    CAMERA_BATCHES: MOCK_CAMERA_BATCHES,
    DESIGNATIONS: MOCK_DESIGNATION_MASTER_ITEMS,
    EOI_CATEGORIES: MOCK_EOI_CATEGORY_ITEMS,
    PERMISSIONS: MOCK_PERMISSION_MASTER_ITEMS,
    SCHEME_MASTERS: MOCK_SCHEME_MASTER_ITEMS,
    USER_ROLES: MOCK_USER_ROLE_MASTER_ITEMS,
    SCHEME_CATEGORIES: MOCK_SCHEME_CATEGORY_MASTER_ITEMS,
    REMARK_MASTERS: MOCK_REMARK_MASTER_ITEMS,
    GRADING_MASTERS: MOCK_GRADING_MASTER_ITEMS,
    DOC_MASTERS: MOCK_DOC_MASTER_ITEMS,
    ANNEXURE_MASTERS: MOCK_ANNEXURE_MASTER_ITEMS,
    TWO_STEP_VERIFICATION: MOCK_TWO_STEP_VERIFICATION_ITEMS,
    DYNAMIC_FORM_BUILDER: MOCK_DYNAMIC_FORM_BUILDER_ITEMS
  };

  constructor() {
    this.initializeStore();
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === `${MOCK_CONFIG.storagePrefix}SUBMITTED_TENDERS`) {
          const fresh = this.loadFromStorage('SUBMITTED_TENDERS');
          if (fresh && Array.isArray(fresh)) {
            this.store.set('SUBMITTED_TENDERS', fresh);
          }
        }
      });
    }
  }

  /**
   * Helper to check if mock data is active for a given resource or globally
   */
  isMockActive(resourceKey?: string): boolean {
    return isMockEnabled(resourceKey);
  }

  /**
   * Initializes or reloads data into memory, attempting storage recovery if enabled.
   */
  private initializeStore(): void {
    if (!this.isMockActive()) {
      Object.keys(this.seeds).forEach(key => this.store.set(key, []));
      return;
    }
    Object.keys(this.seeds).forEach(key => {
      const stored = this.loadFromStorage(key);
      if (stored && Array.isArray(stored)) {
        if (key === 'SCHEMES') {
          const hasOldCategories = stored.some(
            item => item?.eoiCategory === 'Empanelment' || item?.eoiCategory === 'RTD (Recruit-Train-Deploy)'
          );
          const hasTargetSchemes = stored.some(
            item => item?.schemeName === 'Vishwakarma Yuva Udyami Protsahan Yojana'
          );
          if (!hasTargetSchemes || hasOldCategories) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            const sanitized = stored.filter(item => item?.status !== 'Closed');
            this.store.set(key, sanitized);
            this.saveToStorage(key, sanitized);
          }
        } else if (key === 'SCHEME_MASTERS') {
          const hasTargetSchemes = stored.some(
            item => item?.schemeName === 'Vishwakarma Yuva Udyami Protsahan Yojana'
          );
          if (!hasTargetSchemes) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            const upgraded = stored.map((item: any) => {
              if (item?.schemeName === 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)' && item?.processFees === 2000) {
                return { ...item, processFees: 10000 };
              }
              return item;
            });
            this.store.set(key, upgraded);
            this.saveToStorage(key, upgraded);
          }
        } else if (key === 'GRADING_MASTERS') {
          const hasInvalidGrades = stored.some(
            (item: any) =>
              item?.grade === 'Grade I' ||
              item?.grade === 'Grade II' ||
              item?.grade === 'Grade III' ||
              item?.grade === 'Grade 1' ||
              item?.grade === 'Grade 2' ||
              item?.grade === 'Grade 3' ||
              String(item?.grade || '').startsWith('Grade ') ||
              !item?.schemeName
          );
          if (hasInvalidGrades || stored.length < 25) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            this.store.set(key, stored);
          }
        } else if (key === 'EOI_CATEGORIES') {
          const hasOldItems = stored.some(
            item => item?.categoryTitle === 'Empanelment' || item?.categoryTitle === 'RTD (Recruit-Train-Deploy)'
          );
          if (hasOldItems) {
            const filtered = stored.filter(
              item => item?.categoryTitle !== 'Empanelment' && item?.categoryTitle !== 'RTD (Recruit-Train-Deploy)'
            );
            this.store.set(key, filtered);
            this.saveToStorage(key, filtered);
          } else {
            this.store.set(key, stored);
          }
        } else if (key === 'DOC_MASTERS') {
          const hasOldSchema = !stored || stored.length === 0 || stored.some((item: any) => !item?.docName || !Array.isArray(item?.schemes));
          if (hasOldSchema) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            const seedMap = new Map((this.seeds[key] || []).map((s: any) => [String(s.id), s]));
            const upgraded = stored.map((it: any) => {
              const seed = seedMap.get(String(it.id));
              return {
                ...it,
                docType: it.docType || seed?.docType || 'Statutory & Legal',
                allowedFormats: it.allowedFormats || seed?.allowedFormats || ['PDF', 'JPG', 'PNG'],
                maxSizeMb: it.maxSizeMb || seed?.maxSizeMb || '5 MB',
                description: it.description || seed?.description || ''
              };
            });
            const storedIds = new Set(upgraded.map((it: any) => String(it.id)));
            const missingSeeds = this.seeds[key].filter(s => !storedIds.has(String(s.id)));
            const merged = missingSeeds.length > 0 ? [...upgraded, ...this.deepClone(missingSeeds)] : upgraded;
            this.store.set(key, merged);
            this.saveToStorage(key, merged);
          }
        } else if (key === 'ANNEXURE_MASTERS') {
          const hasOldSchema = !stored || stored.length === 0 || stored.some((item: any) => !item?.annexureName || !Array.isArray(item?.schemes));
          if (hasOldSchema) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            const storedIds = new Set(stored.map((it: any) => String(it.id)));
            const missingSeeds = this.seeds[key].filter(s => !storedIds.has(String(s.id)));
            if (missingSeeds.length > 0) {
              const merged = [...stored, ...this.deepClone(missingSeeds)];
              this.store.set(key, merged);
              this.saveToStorage(key, merged);
            } else {
              this.store.set(key, stored);
            }
          }
        } else if (key === 'GRIEVANCES' || key === 'ADMIN_GRIEVANCES') {
          const hasLoginIssue = stored.some(
            (item: any) => item?.title === 'Login Issue' || (item?.description && String(item.description).includes('Unable to login'))
          );
          const lacksScheme = stored.some((item: any) => !item?.schemeName);
          if (hasLoginIssue || lacksScheme) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            this.store.set(key, stored);
          }
        } else if (key === 'USERS') {
          const hasOldRoles = stored.some(
            item =>
              item?.roleType === 'scheme oc' ||
              item?.roleType === 'mis manager' ||
              item?.roleType === 'programmer' ||
              item?.roleType === 'gm' ||
              item?.roleType === 'zc' ||
              item?.roleType === 'tp' ||
              item?.roleType === 'super admin'
          );
          if (hasOldRoles) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            this.store.set(key, stored);
          }
        } else if (key === 'PERMISSIONS') {
          const hasOldData = stored.some(
            item =>
              item?.id === 'perm-1' ||
              item?.id === 'perm-2' ||
              item?.id === 'perm-3' ||
              item?.roleType === 'Role1'
          );
          const hasSampleData = stored.some(
            item => item?.id && String(item.id).startsWith('pm-')
          );
          if (hasOldData || !stored || stored.length === 0 || !hasSampleData) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            this.store.set(key, stored);
          }
        } else if (key === 'DYNAMIC_FORM_BUILDER') {
          const hasOrgForm = stored.some(
            item => item?.formType === 'Organisation Registration Form'
          );
          const hasEoiForm = stored.some(
            item => item?.formType === 'EOI Configuration Form'
          );
          const hasApplyEoiForm = stored.some(
            item => item?.formType === 'Apply for EOI Form'
          );
          const hasDeptUserForm = stored.some(
            item => item?.formType === 'Department User Registration Form'
          );
          const hasOldRemovedForms = stored.some(
            item =>
              item?.formType === 'Training Center Inspection Form' ||
              item?.formType === 'Candidate Feedback & Verification' ||
              item?.formType === 'Company Registration Form'
          );
          if (!hasOrgForm || !hasEoiForm || !hasApplyEoiForm || !hasDeptUserForm || hasOldRemovedForms) {
            const fresh = this.deepClone(this.seeds[key]);
            this.store.set(key, fresh);
            this.saveToStorage(key, fresh);
          } else {
            this.store.set(key, stored);
          }
          const sanitized = stored.filter(item => item?.status !== 'Closed');
          this.store.set(key, sanitized);
          this.saveToStorage(key, sanitized);
        } else if (key === 'SUBMITTED_TENDERS') {
          // Sessions saved before shortfall notices existed pick up the seeded notices of the same record.
          const seeded = new Map<string, any>((this.seeds[key] as any[]).map(s => [s.id, s]));
          const sanitized = stored.map(item => {
            const seedItem = seeded.get(item.id);
            return {
              ...item,
              submittedStatus: item.id === 't-1' && seedItem?.submittedStatus ? seedItem.submittedStatus : (item.submittedStatus === 'Accepted' ? 'Approved' : item.submittedStatus),
              rejectionReason: item.rejectionReason ?? seedItem?.rejectionReason,
              appeal: (item.id === 't-1' && (!item.appeal || !item.appeal.deptRemarks)) ? seedItem?.appeal : (item.appeal ?? seedItem?.appeal),
              shortfalls: (item.id === 't-1' && (!item.shortfalls || item.shortfalls.length === 0)) ? seedItem?.shortfalls : (item.id === 't-3' ? [] : (item.shortfalls ?? seedItem?.shortfalls))
            };
          });
          this.store.set(key, sanitized);
          this.saveToStorage(key, sanitized);
        } else if (key === 'TWO_STEP_VERIFICATION') {
          const hasAuthApp = stored.some((item: any) =>
            Array.isArray(item?.authTypes) && item.authTypes.includes('Auth App')
          );
          if (hasAuthApp) {
            const sanitized = stored.map((item: any) => ({
              ...item,
              authTypes: Array.isArray(item?.authTypes)
                ? item.authTypes.filter((t: string) => t !== 'Auth App')
                : []
            }));
            this.store.set(key, sanitized);
            this.saveToStorage(key, sanitized);
          } else {
            this.store.set(key, stored);
          }
        } else {
          this.store.set(key, stored);
        }
      } else {
        this.store.set(key, this.deepClone(this.seeds[key]));
      }
    });
  }

  /**
   * Retrieves all items in a collection.
   * If mock mode is turned off, immediately returns empty list [].
   */
  getAll<T = any>(resourceKey: string): T[] {
    if (!this.isMockActive(resourceKey)) {
      return [];
    }
    const data = this.store.get(resourceKey) || [];
    return this.deepClone(data);
  }

  /**
   * Performs querying with search, filtering, sorting, and pagination.
   * If mock mode is turned off, immediately returns empty result.
   */
  query<T = any>(resourceKey: string, options: QueryOptions = {}): QueryResult<T> {
    if (!this.isMockActive(resourceKey)) {
      return {
        items: [],
        total: 0,
        page: options.page || 1,
        pageSize: options.pageSize || 10,
        totalPages: 0
      };
    }
    const raw = this.getAll<T>(resourceKey);
    let filtered = [...raw];

    // 1. Filtering
    if (options.filter && Object.keys(options.filter).length > 0) {
      filtered = filtered.filter(item => {
        return Object.entries(options.filter!).every(([k, v]) => {
          if (v === undefined || v === null || v === '') return true;
          return asRecord(item)[k] === v;
        });
      });
    }

    // 2. Full-text / Keyword Searching
    if (options.search && options.search.trim()) {
      const q = options.search.toLowerCase().trim();
      filtered = filtered.filter(item => {
        if (options.searchFields && options.searchFields.length > 0) {
          return options.searchFields.some(f => {
            const val = asRecord(item)[f];
            return val != null && String(val).toLowerCase().includes(q);
          });
        }
        return Object.values(asRecord(item)).some(val => {
          return val != null && String(val).toLowerCase().includes(q);
        });
      });
    }

    // 3. Sorting
    if (options.sort?.key) {
      const { key, direction } = options.sort;
      filtered.sort((a, b) => {
        const valA = asRecord(a)[key];
        const valB = asRecord(b)[key];
        if (valA == null) return 1;
        if (valB == null) return -1;
        if (valA < valB) return direction === 'desc' ? 1 : -1;
        if (valA > valB) return direction === 'desc' ? -1 : 1;
        return 0;
      });
    }

    // 4. Pagination
    const total = filtered.length;
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.max(1, options.pageSize || 10);
    const totalPages = Math.ceil(total / pageSize) || 1;
    const startIndex = (page - 1) * pageSize;
    const items = filtered.slice(startIndex, startIndex + pageSize);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages
    };
  }

  /**
   * Finds a single item by identifier.
   */
  getById<T = any>(resourceKey: string, id: string | number, idKey = 'id'): T | null {
    const list = this.getAll<T>(resourceKey);
    const found = list.find(item => String(asRecord(item)[idKey]) === String(id));
    return found ? this.deepClone(found) : null;
  }

  /**
   * Adds a new item to the collection.
   */
  create<T = any>(resourceKey: string, item: Partial<T>, idKey = 'id'): T {
    const list = this.getAll<T>(resourceKey);
    const newItem: any = { ...item };

    if (!newItem[idKey]) {
      newItem[idKey] = `${resourceKey.toLowerCase()}-${Date.now()}`;
    }
    if (!newItem.createdAt) {
      newItem.createdAt = new Date().toISOString();
    }
    if (newItem.sNo === undefined) {
      newItem.sNo = list.length + 1;
    }

    list.unshift(newItem);
    this.store.set(resourceKey, list);
    this.saveToStorage(resourceKey, list);

    return this.deepClone(newItem);
  }

  /**
   * Updates an existing item in the collection.
   */
  update<T = any>(resourceKey: string, id: string | number, patch: Partial<T>, idKey = 'id'): T {
    const list = this.getAll<T>(resourceKey);
    const idx = list.findIndex(item => String(asRecord(item)[idKey]) === String(id));

    if (idx === -1) {
      throw new Error(`Item with ${idKey}='${id}' not found in mock store for '${resourceKey}'`);
    }

    const updated = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
    list[idx] = updated;
    this.store.set(resourceKey, list);
    this.saveToStorage(resourceKey, list);

    return this.deepClone(updated);
  }

  /**
   * Deletes an item by identifier.
   */
  delete(resourceKey: string, id: string | number, idKey = 'id'): boolean {
    const list = this.getAll(resourceKey);
    const initialLen = list.length;
    const filtered = list.filter(item => String(item[idKey]) !== String(id));

    if (filtered.length === initialLen) {
      return false;
    }

    // Re-index sNo if applicable
    const reindexed = filtered.map((item, idx) => {
      if (item.sNo !== undefined) {
        return { ...item, sNo: idx + 1 };
      }
      return item;
    });

    this.store.set(resourceKey, reindexed);
    this.saveToStorage(resourceKey, reindexed);
    return true;
  }

  /**
   * Restores a resource or all resources back to seed data.
   */
  reset(resourceKey?: string): void {
    if (resourceKey) {
      if (this.seeds[resourceKey]) {
        const seed = this.deepClone(this.seeds[resourceKey]);
        this.store.set(resourceKey, seed);
        this.removeFromStorage(resourceKey);
      }
    } else {
      Object.keys(this.seeds).forEach(key => {
        this.store.set(key, this.deepClone(this.seeds[key]));
        this.removeFromStorage(key);
      });
    }
  }

  // --- Storage Helper Utilities ---

  /**
   * Resources whose seed data is reference data (e.g. the official Sector / Course lists).
   * A copy cached in the browser session is discarded when the seed changes, so updated
   * reference data shows up without the user having to clear their session storage.
   */
  private static readonly SEED_VERSIONED_RESOURCES = new Set(['SECTORS', 'COURSES', 'SUBMITTED_TENDERS']);

  private seedFingerprint(resourceKey: string): string {
    const json = JSON.stringify(this.seeds[resourceKey] ?? []);
    let hash = 5381;
    for (let i = 0; i < json.length; i++) {
      hash = ((hash << 5) + hash + json.charCodeAt(i)) | 0;
    }
    return `${json.length}:${hash}`;
  }

  private fingerprintKey(resourceKey: string): string {
    return `${MOCK_CONFIG.storagePrefix}${resourceKey}__seed`;
  }

  private saveToStorage(resourceKey: string, data: any[]): void {
    if (!MOCK_CONFIG.persistInStorage) return;
    this.storage.setSessionItem(`${MOCK_CONFIG.storagePrefix}${resourceKey}`, data);
    if (resourceKey === 'SUBMITTED_TENDERS') {
      this.storage.setItem(`${MOCK_CONFIG.storagePrefix}${resourceKey}`, data);
    }
    if (MockDatabaseService.SEED_VERSIONED_RESOURCES.has(resourceKey)) {
      const fp = this.seedFingerprint(resourceKey);
      this.storage.setSessionString(this.fingerprintKey(resourceKey), fp);
      if (resourceKey === 'SUBMITTED_TENDERS') {
        this.storage.setString(this.fingerprintKey(resourceKey), fp);
      }
    }
  }

  private loadFromStorage(resourceKey: string): any[] | null {
    if (!this.isMockActive(resourceKey) || !MOCK_CONFIG.persistInStorage) return null;

    if (MockDatabaseService.SEED_VERSIONED_RESOURCES.has(resourceKey)) {
      const expected = this.seedFingerprint(resourceKey);
      const sessionFp = this.storage.getSessionString(this.fingerprintKey(resourceKey));
      const localFp = this.storage.getString(this.fingerprintKey(resourceKey));
      if ((sessionFp && sessionFp !== expected) || (localFp && localFp !== expected) || (!sessionFp && !localFp)) {
        // Cached copy was saved from an older seed (or before versioning existed): drop it.
        this.removeFromStorage(resourceKey);
        return null;
      }
    }

    if (resourceKey === 'SUBMITTED_TENDERS') {
      const fromLocal = this.storage.getItem<any[]>(`${MOCK_CONFIG.storagePrefix}${resourceKey}`);
      if (fromLocal && Array.isArray(fromLocal) && fromLocal.length > 0) return fromLocal;
    }

    return this.storage.getSessionItem<any[]>(`${MOCK_CONFIG.storagePrefix}${resourceKey}`);
  }

  private removeFromStorage(resourceKey: string): void {
    this.storage.removeSessionItem(`${MOCK_CONFIG.storagePrefix}${resourceKey}`);
    if (resourceKey === 'SUBMITTED_TENDERS') {
      this.storage.removeItem(`${MOCK_CONFIG.storagePrefix}${resourceKey}`);
      this.storage.removeItem(this.fingerprintKey(resourceKey));
      this.storage.removeSessionItem(this.fingerprintKey(resourceKey));
    }
  }

  private deepClone<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj));
  }
}
