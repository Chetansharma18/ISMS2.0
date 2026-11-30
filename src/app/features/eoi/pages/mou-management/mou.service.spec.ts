import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { buildApiUrl } from '../../../../core/config/api.config';
import { provideApiHttp } from '../../../../core/http/http.providers';
import { DocumentViewerService } from '../../../../core/services/document-viewer.service';
import type { MouDocument } from './mou.model';
import { MouService } from './mou.service';

const URL = buildApiUrl('/mou/documents');

const DOC: MouDocument = {
  id: 'mou-1',
  title: 'MoU 1',
  fileName: 'MoU_1.pdf',
  fileSize: '1.0 MB',
  uploadedOn: '01-Jan-2026 10:00 AM',
  uploadedBy: 'Department User'
};

describe('MouService', () => {
  let backend: HttpTestingController;
  let service: MouService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideApiHttp(),
        provideHttpClientTesting(),
        { provide: DocumentViewerService, useValue: { registerFile: () => {} } }
      ]
    });
    backend = TestBed.inject(HttpTestingController);
    service = TestBed.inject(MouService);
    backend.expectOne(r => r.method === 'GET' && r.url === URL).flush([DOC]);
    // The service follows the store through toObservable, which emits when effects run.
    TestBed.tick();
  });

  afterEach(() => backend.verify());

  it('loads the MoU documents from the API', async () => {
    const list = await firstValueFrom(service.getDocuments());
    expect(list.map(d => d.id)).toEqual(['mou-1']);
  });

  it('uploads a new MoU document and sends it to the API', async () => {
    const added = await firstValueFrom(service.uploadDocument('MoU 2', null, 'MoU_2.pdf', '1.5 MB'));
    expect(added.title).toBe('MoU 2');
    expect(added.fileName).toBe('MoU_2.pdf');

    const create = backend.expectOne(r => r.method === 'POST' && r.url === URL);
    expect(create.request.body).toMatchObject({ title: 'MoU 2', fileName: 'MoU_2.pdf' });
    create.flush({ ...added });

    const list = await firstValueFrom(service.getDocuments());
    expect(list[0].id).toBe(added.id);
    expect(list.length).toBe(2);
  });

  it('deletes an MoU document through the API', async () => {
    expect(await firstValueFrom(service.deleteDocument('mou-1'))).toBe(true);
    backend.expectOne(r => r.method === 'DELETE' && r.url === `${URL}/mou-1`).flush({});
    expect((await firstValueFrom(service.getDocuments())).length).toBe(0);
  });
});
