/**
 * Blacklist Master DTOs matching `BlacklistMaster.cs` and `MasterDtos.cs` on the backend (`/api/master/blacklists`).
 */

export interface BlacklistRecord {
  id: number;
  pan: string;
  reason: string;
  ssoid: string;
  name: string;
  organisationName: string;
  address: string;
  aadhaarMasked: string | null;
  isActive: boolean;
  blockedAt: string;
  blockedBySsoId: string;
  blockedByName: string;
  revokedAt: string | null;
  revokedBySsoId: string | null;
  revokedByName: string | null;
  revokeReason: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface BlacklistSearchResult {
  pan: string;
  ssoId: string;
  name: string;
  organisationName: string;
  address: string;
  aadhaar: string | null;
  alreadyBlacklisted: boolean;
  activeBlacklistId: number | null;
  activeReason: string | null;
  blacklistedAt: string | null;
}

export interface BlacklistApplicationRow {
  applicationId: number;
  applicationNo: string;
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  status: string;
  /** "OnHold" | "Closed" | "Draft" | "None" */
  state: string;
  missedPublishedResult: boolean;
  processFeeRefund: string;
  emdRefund: string;
}

export interface BlacklistMasterDetail {
  blacklist: BlacklistRecord;
  heldApplications: number;
  applications: BlacklistApplicationRow[];
}

export interface BlacklistFormField {
  key: string;
  label: string;
  type: 'text' | 'textarea';
  required: boolean;
  readOnly: boolean;
  minLength?: number;
  maxLength?: number;
  placeholder?: string;
  searchAction?: {
    method: string;
    url: string;
    param: string;
  };
}

export interface BlacklistFormSchema {
  title: string;
  endpoint: string;
  fields: BlacklistFormField[];
}
