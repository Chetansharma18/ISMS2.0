import { Injectable, inject, signal } from '@angular/core';
import { DataEngineService } from './data-engine.service';
import {
  SchemeRequirementMapping,
  SchemeCustomField,
  EoiRequirementSnapshot,
  MappedSchemeDetail,
  RequirementType
} from '../models/scheme-requirements.model';
<<<<<<< HEAD
import { DocMasterItem, AnnexureMasterItem } from '../models/admin-masters.model';
=======
import {
  DocMasterItem,
  AnnexureMasterItem
} from '../models/admin-masters.model';

const STORAGE_KEY_REQUIREMENTS = 'ISMS_SCHEME_REQUIREMENT_MAPPINGS';
const STORAGE_KEY_CUSTOM_FIELDS = 'ISMS_SCHEME_CUSTOM_FIELDS';
const STORAGE_KEY_SNAPSHOTS = 'ISMS_EOI_REQUIREMENT_SNAPSHOTS';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

/**
 * Scheme requirement mappings (documents / annexures per scheme), scheme custom fields and EOI requirement snapshots.
 * There is no backend API for these yet, so the lists start empty and live in memory only: no seed data, nothing is
 * kept in the browser's storage.
 */
@Injectable({
  providedIn: 'root'
})
export class SchemeRequirementsService {
  private dataEngine = inject(DataEngineService);

  readonly mappings = signal<SchemeRequirementMapping[]>([]);
  readonly customFields = signal<SchemeCustomField[]>([]);
  readonly snapshots = signal<EoiRequirementSnapshot[]>([]);

<<<<<<< HEAD
  /** Retrieves all documents, annexures, and custom dynamic fields mapped to a given scheme. */
=======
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
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
  getRequirementsForScheme(schemeIdOrName: string): {
    documents: SchemeRequirementMapping[];
    annexures: SchemeRequirementMapping[];
    customFields: SchemeCustomField[];
  } {
    const key = (schemeIdOrName || '').trim().toLowerCase();
    const matches = this.mappings().filter(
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

  /** Retrieves scheme custom proposal fields for a given scheme name. */
  getCustomFieldsForScheme(schemeIdOrName: string): SchemeCustomField[] {
    return this.getRequirementsForScheme(schemeIdOrName).customFields;
  }

  /** The schemes a master item (document / annexure) is mapped to. */
  getSchemesForMasterItem(masterItemId: string, type: RequirementType): MappedSchemeDetail[] {
    return this.mappings()
      .filter(m => m.masterItemId === masterItemId && m.requirementType === type && m.status !== 'Inactive')
      .map(m => ({
        mappingId: m.id,
        schemeId: m.schemeId,
        schemeName: m.schemeName,
<<<<<<< HEAD
        schemeCode: m.schemeCode || '',
        schemeCategory: '',
        categoryName: '',
        description: '',
=======
        schemeCode: m.schemeCode,
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
        isMandatory: m.isMandatory,
        status: m.status
      }));
  }

  /** Adds a new requirement mapping, preventing duplicate active mappings for the same scheme. */
  addMapping(mapping: Omit<SchemeRequirementMapping, 'id' | 'createdAt' | 'updatedAt'>): SchemeRequirementMapping {
    const current = this.mappings();
    const duplicate = current.find(
      m => m.schemeName.trim().toLowerCase() === mapping.schemeName.trim().toLowerCase() &&
           m.masterItemId === mapping.masterItemId &&
           m.requirementType === mapping.requirementType &&
           m.status !== 'Inactive'
    );
    if (duplicate) return duplicate;

    const newMapping: SchemeRequirementMapping = {
      ...mapping,
      id: `srm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    this.mappings.set([...current, newMapping]);
    return newMapping;
  }

  removeMapping(mappingId: string): void {
    this.mappings.update(list => list.filter(m => m.id !== mappingId));
  }

  toggleMandatory(mappingId: string): void {
    this.mappings.update(list =>
      list.map(m => (m.id === mappingId ? { ...m, isMandatory: !m.isMandatory, updatedAt: Date.now() } : m))
    );
  }

  /** Creates a master item (Document or Annexure) through the API and binds it to the scheme. */
  createAndMapMasterItem(
    schemeId: string,
    schemeName: string,
    type: RequirementType,
    itemData: { name: string; category?: string; description?: string; templateFileName?: string; templateVersion?: string },
    isMandatory: boolean = true
  ): SchemeRequirementMapping {
    const masterId = `${type === 'DOCUMENT' ? 'doc' : 'annex'}-${Date.now()}`;
    const code = `${type === 'DOCUMENT' ? 'DOC' : 'ANNEX'}-${Date.now().toString().slice(-4)}`;

    if (type === 'DOCUMENT') {
      const docItem: Partial<DocMasterItem> = { id: masterId, docName: itemData.name.trim(), schemes: [schemeName.trim()], status: 'Active' };
      this.dataEngine.for<DocMasterItem>('DOC_MASTERS').create(docItem).subscribe();
    } else {
      const annexItem: Partial<AnnexureMasterItem> = { id: masterId, annexureName: itemData.name.trim(), schemes: [schemeName.trim()], status: 'Active' };
      this.dataEngine.for<AnnexureMasterItem>('ANNEXURE_MASTERS').create(annexItem).subscribe();
    }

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

  saveCustomField(field: Omit<SchemeCustomField, 'id' | 'createdAt'> & { id?: string }): SchemeCustomField {
    const id = field.id || `scf-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newField: SchemeCustomField = { ...field, id, createdAt: Date.now() };
    this.customFields.update(list => (field.id ? list.map(f => (f.id === field.id ? newField : f)) : [...list, newField]));
    return newField;
  }

  createCustomField(field: Omit<SchemeCustomField, 'id' | 'createdAt'> & { id?: string }): SchemeCustomField {
    return this.saveCustomField(field);
  }

  deleteCustomField(fieldId: string): void {
    this.removeCustomField(fieldId);
  }

  removeCustomField(fieldId: string): void {
    this.customFields.update(list => list.filter(f => f.id !== fieldId));
  }

  /** Captures a freeze of all scheme requirements at publication time. */
  createEoiSnapshot(eoiRefNo: string, schemeName: string): EoiRequirementSnapshot {
    const reqs = this.getRequirementsForScheme(schemeName);
    const snapshot: EoiRequirementSnapshot = {
      eoiRefNo,
      schemeId: reqs.documents[0]?.schemeId || reqs.annexures[0]?.schemeId || '',
      schemeName,
      version: '1.0.0',
      publishedAt: Date.now(),
      documents: JSON.parse(JSON.stringify(reqs.documents)),
      annexures: JSON.parse(JSON.stringify(reqs.annexures)),
      customFields: JSON.parse(JSON.stringify(reqs.customFields))
    };
    this.snapshots.update(list => [...list.filter(s => s.eoiRefNo !== eoiRefNo), snapshot]);
    return snapshot;
  }

  getEoiSnapshot(eoiRefNo: string): EoiRequirementSnapshot | null {
    return this.snapshots().find(s => s.eoiRefNo === eoiRefNo) || null;
  }
}
