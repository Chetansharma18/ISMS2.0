import { Injectable, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';
import { DataEngineService } from './data-engine.service';
import {
  SchemeRequirementMapping,
  SchemeCustomField,
  EoiRequirementSnapshot,
  MappedSchemeDetail,
  RequirementType
} from '../models/scheme-requirements.model';
import {
  DocMasterItem,
  AnnexureMasterItem
} from '../models/admin-masters.model';

const STORAGE_KEY_REQUIREMENTS = 'ISMS_SCHEME_REQUIREMENT_MAPPINGS';
const STORAGE_KEY_CUSTOM_FIELDS = 'ISMS_SCHEME_CUSTOM_FIELDS';
const STORAGE_KEY_SNAPSHOTS = 'ISMS_EOI_REQUIREMENT_SNAPSHOTS';

@Injectable({
  providedIn: 'root'
})
export class SchemeRequirementsService {
  private storage = inject(StorageService);
  private dataEngine = inject(DataEngineService);

  readonly mappings = signal<SchemeRequirementMapping[]>([]);
  readonly customFields = signal<SchemeCustomField[]>([]);
  readonly snapshots = signal<EoiRequirementSnapshot[]>([]);

  constructor() {
    this.initializeStore();
  }

  /** Restores the scheme requirement mappings, custom fields and snapshots saved in this browser. */
  private initializeStore(): void {
    this.mappings.set(this.storage.getItem<SchemeRequirementMapping[]>(STORAGE_KEY_REQUIREMENTS) ?? []);
    this.customFields.set(this.storage.getItem<SchemeCustomField[]>(STORAGE_KEY_CUSTOM_FIELDS) ?? []);
    this.snapshots.set(this.storage.getItem<EoiRequirementSnapshot[]>(STORAGE_KEY_SNAPSHOTS) ?? []);
  }

  // =========================================================================
  // SCHEME REQUIREMENTS QUERY & MUTATION
  // =========================================================================

  /**
   * Retrieves all documents, annexures, and custom dynamic fields mapped to a given scheme.
   */
  getRequirementsForScheme(schemeIdOrName: string): {
    documents: SchemeRequirementMapping[];
    annexures: SchemeRequirementMapping[];
    customFields: SchemeCustomField[];
  } {
    const key = (schemeIdOrName || '').trim().toLowerCase();
    const allMappings = this.mappings();

    const matches = allMappings.filter(
      m => m.status !== 'Inactive' && (
        m.schemeId.toLowerCase() === key ||
        m.schemeName.trim().toLowerCase() === key ||
        (m.schemeCode && m.schemeCode.toLowerCase() === key)
      )
    );

    const documents = matches
      .filter(m => m.requirementType === 'DOCUMENT')
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const annexures = matches
      .filter(m => m.requirementType === 'ANNEXURE')
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const customFields = this.customFields()
      .filter(f => f.status !== 'Inactive' && (
        f.schemeId.toLowerCase() === key ||
        f.schemeName.trim().toLowerCase() === key ||
        (f.schemeCode && f.schemeCode.toLowerCase() === key)
      ))
      .sort((a, b) => a.order - b.order);

    return { documents, annexures, customFields };
  }

  /**
   * Retrieves scheme custom proposal fields for a given scheme name.
   */
  getCustomFieldsForScheme(schemeIdOrName: string): SchemeCustomField[] {
    return this.getRequirementsForScheme(schemeIdOrName).customFields;
  }

  /**
   * Retrieves all schemes currently associated with a given Master Item ID with complete scheme metadata.
   */
  getSchemesForMasterItem(masterItemId: string, type: RequirementType): MappedSchemeDetail[] {
    return this.mappings()
      .filter(m => m.masterItemId === masterItemId && m.requirementType === type && m.status !== 'Inactive')
      .map(m => ({
        mappingId: m.id,
        schemeId: m.schemeId,
        schemeName: m.schemeName,
        schemeCode: m.schemeCode,
        isMandatory: m.isMandatory,
        status: m.status
      }));
  }

  /**
   * Adds a new requirement mapping, preventing duplicate active mappings for the same scheme.
   */
  addMapping(mapping: Omit<SchemeRequirementMapping, 'id' | 'createdAt' | 'updatedAt'>): SchemeRequirementMapping {
    const current = this.mappings();
    const duplicate = current.find(
      m => m.schemeName.trim().toLowerCase() === mapping.schemeName.trim().toLowerCase() &&
           m.masterItemId === mapping.masterItemId &&
           m.requirementType === mapping.requirementType &&
           m.status !== 'Inactive'
    );

    if (duplicate) {
      // If already mapped, return existing
      return duplicate;
    }

    const newMapping: SchemeRequirementMapping = {
      ...mapping,
      id: `srm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const updated = [...current, newMapping];
    this.mappings.set(updated);
    this.storage.setItem(STORAGE_KEY_REQUIREMENTS, updated);
    return newMapping;
  }

  /**
   * Removes a mapping by marking it inactive or filtering it out.
   */
  removeMapping(mappingId: string): void {
    const updated = this.mappings().filter(m => m.id !== mappingId);
    this.mappings.set(updated);
    this.storage.setItem(STORAGE_KEY_REQUIREMENTS, updated);
  }

  /**
   * Toggles the Mandatory status of an individual mapping for a specific scheme.
   */
  toggleMandatory(mappingId: string): void {
    const updated = this.mappings().map(m => {
      if (m.id === mappingId) {
        return { ...m, isMandatory: !m.isMandatory, updatedAt: Date.now() };
      }
      return m;
    });
    this.mappings.set(updated);
    this.storage.setItem(STORAGE_KEY_REQUIREMENTS, updated);
  }

  /**
   * Creates a brand-new master item (Document or Annexure) in the central repository
   * and immediately binds it to the specified scheme.
   */
  createAndMapMasterItem(
    schemeId: string,
    schemeName: string,
    type: RequirementType,
    itemData: { name: string; category?: string; description?: string; templateFileName?: string; templateVersion?: string },
    isMandatory: boolean = true
  ): SchemeRequirementMapping {
    const masterId = `${type === 'DOCUMENT' ? 'doc' : 'annex'}-${Date.now()}`;
    const code = `${type === 'DOCUMENT' ? 'DOC' : 'ANNEX'}-${Date.now().toString().slice(-4)}`;

    // Add to central data engine
    if (type === 'DOCUMENT') {
      const docItem: Partial<DocMasterItem> = {
        id: masterId,
        docName: itemData.name.trim(),
        schemes: [schemeName.trim()],
        status: 'Active'
      };
      this.dataEngine.for<DocMasterItem>('DOC_MASTERS').create(docItem).subscribe();
    } else {
      const annexItem: Partial<AnnexureMasterItem> = {
        id: masterId,
        annexureName: itemData.name.trim(),
        schemes: [schemeName.trim()],
        status: 'Active'
      };
      this.dataEngine.for<AnnexureMasterItem>('ANNEXURE_MASTERS').create(annexItem).subscribe();
    }

    // Create relational mapping
    return this.addMapping({
      schemeId,
      schemeName: schemeName.trim(),
      requirementType: type,
      masterItemId: masterId,
      masterItemCode: code,
      masterItemName: itemData.name.trim(),
      category: itemData.category || (type === 'DOCUMENT' ? 'Compliance & Verification' : 'Official Format'),
      isMandatory,
      displayOrder: this.mappings().length + 1,
      templateFileName: itemData.templateFileName,
      templateVersion: itemData.templateVersion || '1.0',
      completionMethod: 'DOWNLOAD_UPLOAD',
      maxSizeMb: 25,
      acceptedFormats: ['PDF', 'JPEG', 'PNG', 'TXT'],
      status: 'Active'
    });
  }

  // =========================================================================
  // SCHEME CUSTOM FIELDS MUTATION
  // =========================================================================

  saveCustomField(field: Omit<SchemeCustomField, 'id' | 'createdAt'> & { id?: string }): SchemeCustomField {
    const current = this.customFields();
    const id = field.id || `scf-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newField: SchemeCustomField = {
      ...field,
      id,
      createdAt: Date.now()
    };

    let updated: SchemeCustomField[];
    if (field.id) {
      updated = current.map(f => (f.id === field.id ? newField : f));
    } else {
      updated = [...current, newField];
    }

    this.customFields.set(updated);
    this.storage.setItem(STORAGE_KEY_CUSTOM_FIELDS, updated);
    return newField;
  }

  createCustomField(field: Omit<SchemeCustomField, 'id' | 'createdAt'> & { id?: string }): SchemeCustomField {
    return this.saveCustomField(field);
  }

  deleteCustomField(fieldId: string): void {
    this.removeCustomField(fieldId);
  }

  removeCustomField(fieldId: string): void {
    const updated = this.customFields().filter(f => f.id !== fieldId);
    this.customFields.set(updated);
    this.storage.setItem(STORAGE_KEY_CUSTOM_FIELDS, updated);
  }

  // =========================================================================
  // IMMUTABLE EOI REQUIREMENT SNAPSHOTS
  // =========================================================================

  /**
   * Captures an immutable freeze of all scheme requirements at publication time.
   */
  createEoiSnapshot(eoiRefNo: string, schemeName: string): EoiRequirementSnapshot {
    const reqs = this.getRequirementsForScheme(schemeName);
    const snapshot: EoiRequirementSnapshot = {
      eoiRefNo,
      schemeId: reqs.documents[0]?.schemeId || reqs.annexures[0]?.schemeId || 'sch-default',
      schemeName,
      version: '1.0.0',
      publishedAt: Date.now(),
      documents: JSON.parse(JSON.stringify(reqs.documents)),
      annexures: JSON.parse(JSON.stringify(reqs.annexures)),
      customFields: JSON.parse(JSON.stringify(reqs.customFields))
    };

    const updated = [...this.snapshots().filter(s => s.eoiRefNo !== eoiRefNo), snapshot];
    this.snapshots.set(updated);
    this.storage.setItem(STORAGE_KEY_SNAPSHOTS, updated);
    return snapshot;
  }

  getEoiSnapshot(eoiRefNo: string): EoiRequirementSnapshot | null {
    return this.snapshots().find(s => s.eoiRefNo === eoiRefNo) || null;
  }
}
