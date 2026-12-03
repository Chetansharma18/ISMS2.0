import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SchemeRequirementsModalComponent } from './scheme-requirements-modal.component';
import { HttpService, EndpointCallOptions } from '../../core/http/http.service';
import { EndpointDef } from '../../core/config/api.config';
import { NotificationService } from '../../core/services/notification.service';
import { SchemeMasterItem } from '../../core/models/admin-masters.model';
import { environment } from '../../../environments/environment';

interface RecordedCall {
  method: string;
  url: string;
  body?: unknown;
}

describe('SchemeRequirementsModalComponent (Doc & Annexure Master API mapping)', () => {
  let calls: RecordedCall[];
  let prevUseMockData: boolean;
  let apiDocs: any[];
  let apiAnnexures: any[];

  const scheme: SchemeMasterItem = {
    sNo: 1,
    id: '5',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana',
    schemeCategory: 'Rajvik, samarth',
    amount: 50000,
    processFees: 2000,
    status: 'Active'
  };

  beforeEach(() => {
    prevUseMockData = environment.useMockData ?? false;
    environment.useMockData = false;
    calls = [];

    apiDocs = [
      {
        id: 1,
        documentName: 'Company PAN Card',
        category: 'Statutory',
        applicableSchemes: [
          { id: 1, schemeName: 'Other Scheme' },
          { id: 5, schemeName: 'Mukhya Mantri Yuva Kaushal Yojana' }
        ],
        allowedExtensions: '.pdf,.jpg,.png',
        maxFileSizeMb: 10,
        isMandatory: true,
        isActive: true
      },
      {
        id: 2,
        documentName: 'GST Registration Certificate',
        category: 'Statutory',
        applicableSchemes: [{ id: 1, schemeName: 'Other Scheme' }],
        allowedExtensions: '.pdf',
        maxFileSizeMb: 5,
        isMandatory: false,
        isActive: true
      },
      {
        id: 3,
        documentName: 'Sole Scheme Doc',
        category: 'Statutory',
        applicableSchemes: [{ id: 5, schemeName: 'Mukhya Mantri Yuva Kaushal Yojana' }],
        allowedExtensions: '.pdf',
        maxFileSizeMb: 5,
        isMandatory: false,
        isActive: true
      },
      {
        id: 4,
        documentName: 'Archived Document',
        category: 'Statutory',
        applicableSchemes: [
          { id: 1, schemeName: 'Other Scheme' },
          { id: 5, schemeName: 'Mukhya Mantri Yuva Kaushal Yojana' }
        ],
        allowedExtensions: '.pdf',
        maxFileSizeMb: 5,
        isMandatory: false,
        isActive: false
      }
    ];

    apiAnnexures = [
      {
        id: 10,
        annexureName: 'Annexure-1: Covering Letter',
        applicableSchemes: [
          { id: 1, schemeName: 'Other Scheme' },
          { id: 5, schemeName: 'Mukhya Mantri Yuva Kaushal Yojana' }
        ],
        allowedExtensions: '.pdf',
        maxFileSizeMb: 5,
        isMandatory: true,
        isActive: true
      },
      {
        id: 11,
        annexureName: 'Annexure-2: Affidavit',
        applicableSchemes: [{ id: 1, schemeName: 'Other Scheme' }],
        allowedExtensions: '.pdf',
        maxFileSizeMb: 5,
        isMandatory: false,
        isActive: true
      }
    ];

    const mockHttp = {
      call: (endpoint: EndpointDef, opts: EndpointCallOptions = {}) => {
        const url = typeof endpoint.url === 'function' ? endpoint.url(opts.id ?? '') : endpoint.url;
        calls.push({ method: endpoint.method, url, body: opts.body });

        if (endpoint.method === 'GET' && url === '/master/doc-masters') {
          return of({ items: apiDocs });
        }
        if (endpoint.method === 'GET' && url === '/master/annexures') {
          return of({ items: apiAnnexures });
        }
        if (endpoint.method === 'PUT' && url.startsWith('/master/doc-masters/')) {
          const id = Number(opts.id);
          const found = apiDocs.find(d => d.id === id);
          return of({ ...found, ...(opts.body as object) });
        }
        if (endpoint.method === 'PUT' && url.startsWith('/master/annexures/')) {
          const id = Number(opts.id);
          const found = apiAnnexures.find(a => a.id === id);
          return of({ ...found, ...(opts.body as object) });
        }
        if (endpoint.method === 'PATCH' && url.startsWith('/master/doc-masters/') && url.endsWith('/status')) {
          const id = Number(opts.id);
          const found = apiDocs.find(d => d.id === id);
          return of({ ...found, ...(opts.body as object) });
        }
        if (endpoint.method === 'PATCH' && url.startsWith('/master/annexures/') && url.endsWith('/status')) {
          const id = Number(opts.id);
          const found = apiAnnexures.find(a => a.id === id);
          return of({ ...found, ...(opts.body as object) });
        }
        return throwError(() => new Error(`Unexpected call: ${endpoint.method} ${url}`));
      }
    };

    TestBed.configureTestingModule({
      imports: [SchemeRequirementsModalComponent],
      providers: [
        { provide: HttpService, useValue: mockHttp },
        NotificationService
      ]
    });
  });

  afterEach(() => {
    environment.useMockData = prevUseMockData;
    TestBed.resetTestingModule();
  });

  function createFixture(): ComponentFixture<SchemeRequirementsModalComponent> {
    const fixture = TestBed.createComponent(SchemeRequirementsModalComponent);
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('scheme', scheme);
    fixture.detectChanges();
    return fixture;
  }

  it('loads scheme-mapped and active available docs and annexures from the backend APIs', () => {
    const fixture = createFixture();
    const comp = fixture.componentInstance;

    expect(calls.map(c => `${c.method} ${c.url}`)).toEqual([
      'GET /master/doc-masters',
      'GET /master/annexures'
    ]);

    expect(comp.documents().map(d => d.masterItemName)).toEqual([
      'Company PAN Card',
      'Sole Scheme Doc'
    ]);
    expect(comp.documents()[0].maxSizeMb).toBe(10);
    expect(comp.documents()[0].acceptedFormats).toEqual(['PDF', 'JPG', 'PNG']);

    // Inactive document ("Archived Document") is excluded from Available Documents
    expect(comp.unselectedDocs().map(d => d.docName)).toEqual(['GST Registration Certificate']);

    expect(comp.annexures().map(a => a.masterItemName)).toEqual(['Annexure-1: Covering Letter']);
    expect(comp.unselectedAnnexures().map(a => a.annexureName)).toEqual(['Annexure-2: Affidavit']);
  });

  it('defers API updates until Done is pressed, then updates Doc Master and Annexure Master mappings', () => {
    const fixture = createFixture();
    const comp = fixture.componentInstance;
    let closed = false;
    comp.close.subscribe(() => {
      closed = true;
    });

    // 1. Add GST Registration Certificate (Mandatory = true)
    comp.newDocMandatory = true;
    comp.toggleDocCheckbox('GST Registration Certificate');
    comp.addSelectedDocumentsToScheme();

    // 2. Toggle Company PAN Card from Mandatory to Optional
    const pan = comp.documents().find(d => d.masterItemName === 'Company PAN Card')!;
    comp.toggleDocMandatory(pan);

    // 3. Remove Annexure-1: Covering Letter (still has scheme 1) and add Annexure-2 (Optional)
    const annex1 = comp.annexures().find(a => a.masterItemName === 'Annexure-1: Covering Letter')!;
    comp.removeAnnexMapping(annex1);
    comp.newAnnexMandatory = false;
    comp.toggleAnnexCheckbox('Annexure-2: Affidavit');
    comp.addSelectedAnnexuresToScheme();

    // No PUT calls should have fired before pressing Done
    expect(calls.filter(c => c.method === 'PUT')).toHaveLength(0);
    expect(closed).toBe(false);

    // Press Done
    comp.saveAndClose();

    const putCalls = calls.filter(c => c.method === 'PUT');
    expect(putCalls).toEqual([
      {
        method: 'PUT',
        url: '/master/doc-masters/1',
        body: { isMandatory: false }
      },
      {
        method: 'PUT',
        url: '/master/doc-masters/2',
        body: { isMandatory: true, schemeIds: [1, 5] }
      },
      {
        method: 'PUT',
        url: '/master/annexures/10',
        body: { schemeIds: [1] }
      },
      {
        method: 'PUT',
        url: '/master/annexures/11',
        body: { isMandatory: false, schemeIds: [1, 5] }
      }
    ]);
    expect(closed).toBe(true);
  });

  it('closes without PUT calls when Done is pressed with no changes', () => {
    const fixture = createFixture();
    const comp = fixture.componentInstance;
    let closed = false;
    comp.close.subscribe(() => {
      closed = true;
    });

    comp.saveAndClose();

    expect(calls.filter(c => c.method === 'PUT')).toHaveLength(0);
    expect(closed).toBe(true);
  });

  it('deactivates a document via status PATCH when removing its only applicable scheme on Done', () => {
    const fixture = createFixture();
    const comp = fixture.componentInstance;
    const notifications = TestBed.inject(NotificationService);
    let closed = false;
    comp.close.subscribe(() => {
      closed = true;
    });

    const soleDoc = comp.documents().find(d => d.masterItemName === 'Sole Scheme Doc')!;
    comp.removeDocMapping(soleDoc);
    comp.saveAndClose();

    const mutatingCalls = calls.filter(c => c.method !== 'GET');
    expect(mutatingCalls).toEqual([
      {
        method: 'PATCH',
        url: '/master/doc-masters/3/status',
        body: { isActive: false }
      }
    ]);
    expect(closed).toBe(true);
    expect(notifications.notifications().some(n => n.type === 'success')).toBe(true);
  });
});
