import '@angular/compiler';
import { describe, it, expect, beforeEach } from 'vitest';
import { createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { of } from 'rxjs';
import { SchemeRequirementsService } from './scheme-requirements.service';
import { StorageService } from './storage.service';
import { DataEngineService } from './data-engine.service';
import { HttpService } from '../http/http.service';
import type { SchemeRequirementMapping } from '../models/scheme-requirements.model';

const SCHEME = 'Scheme 1';

function mapping(masterItemId: string, requirementType: SchemeRequirementMapping['requirementType']) {
  return {
    schemeId: 'sch-1',
    schemeName: SCHEME,
    requirementType,
    masterItemId,
    masterItemName: `Item ${masterItemId}`,
    isMandatory: true,
    displayOrder: 1,
    status: 'Active' as const
  };
}

describe('SchemeRequirementsService', () => {
  let service: SchemeRequirementsService;

  beforeEach(() => {
    localStorage.clear();
    const mockHttp = { call: () => of({}) };
    const injector = createEnvironmentInjector([
      { provide: HttpService, useValue: mockHttp },
      StorageService,
      DataEngineService,
      SchemeRequirementsService
    ], null as any);
    service = runInInjectionContext(injector, () => injector.get(SchemeRequirementsService));
  });

  it('starts empty when nothing has been saved', () => {
    expect(service.mappings()).toEqual([]);
    expect(service.customFields()).toEqual([]);
    expect(service.snapshots()).toEqual([]);
  });

  it('adds a mapping, prevents active duplicates and lists it for the scheme', () => {
    const doc = service.addMapping(mapping('doc-1', 'DOCUMENT'));
    const dup = service.addMapping(mapping('doc-1', 'DOCUMENT'));
    service.addMapping(mapping('annex-1', 'ANNEXURE'));

    expect(dup.id).toBe(doc.id);
    expect(service.mappings().length).toBe(2);
    const reqs = service.getRequirementsForScheme(SCHEME);
    expect(reqs.documents.map(d => d.masterItemId)).toEqual(['doc-1']);
    expect(reqs.annexures.map(a => a.masterItemId)).toEqual(['annex-1']);
    expect(service.getSchemesForMasterItem('doc-1', 'DOCUMENT').map(s => s.schemeName)).toEqual([SCHEME]);
  });

  it('toggles mandatory status and removes a mapping', () => {
    const doc = service.addMapping(mapping('doc-1', 'DOCUMENT'));
    service.toggleMandatory(doc.id);
    expect(service.mappings()[0].isMandatory).toBe(false);
    service.removeMapping(doc.id);
    expect(service.mappings()).toEqual([]);
  });

  it('keeps scheme-specific custom fields', () => {
    service.saveCustomField({
      schemeId: 'sch-1',
      schemeName: SCHEME,
      fieldKey: 'centres',
      label: 'Number of Centres',
      type: 'number',
      mandatory: true,
      order: 1,
      status: 'Active'
    });
    const fields = service.getCustomFieldsForScheme(SCHEME);
    expect(fields.map(f => f.fieldKey)).toEqual(['centres']);
  });

  it('creates an immutable EOI requirement snapshot upon publication', () => {
    service.addMapping(mapping('doc-1', 'DOCUMENT'));
    service.addMapping(mapping('annex-1', 'ANNEXURE'));
    const snapshot = service.createEoiSnapshot('RSLDC/EOI/TEST/2026/01', SCHEME);
    expect(snapshot.eoiRefNo).toBe('RSLDC/EOI/TEST/2026/01');
    expect(snapshot.documents.length).toBe(1);
    expect(snapshot.annexures.length).toBe(1);
    expect(service.getEoiSnapshot('RSLDC/EOI/TEST/2026/01')).toEqual(snapshot);
  });
});
