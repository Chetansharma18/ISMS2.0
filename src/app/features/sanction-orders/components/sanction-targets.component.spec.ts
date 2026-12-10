import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { SanctionCandidate, SanctionFormSchema, SanctionLine, SanctionOrderDetail } from '../sanction-orders.models';
import { SanctionOrdersService } from '../sanction-orders.service';
import type { LineForm } from '../sanction-orders.util';
import { SanctionTargetsComponent } from './sanction-targets.component';

const onOrder: SanctionLine = {
  id: 5, applicationId: 11, applicationNo: 'APP-1', agencyName: 'Company 1', grade: 'A', districtId: 3, districtName: 'District 1',
  sectors: [{ id: 7, name: 'Sector 1' }], target: 120, gradeMinTarget: 100, gradeMaxTarget: 120, gradeRange: '120 - 100',
  districtSource: 'EoiForm', sectorSource: 'EoiForm', sortOrder: 1, actions: {}
};

const order = (lines: SanctionLine[]): SanctionOrderDetail => ({
  id: 9, eoiRefNo: 'RSLDC/EOI/1', lines, totalTarget: lines.reduce((s, l) => s + (l.target ?? 0), 0),
  companies: [{ applicationId: 13, applicationNo: 'APP-3', agencyName: 'Company 3', grade: 'B', state: 'Excluded', lineId: null, target: 0,
    places: { eoiFormDistricts: [], eoiFormSectors: [], otrDistricts: [], otrSectors: [], unmatched: [] },
    actions: { include: { method: 'DELETE', url: '/api/sanction-orders/9/exclusions/13' } } }]
} as unknown as SanctionOrderDetail);

const schema: SanctionFormSchema = {
  title: 'Sanction row', submitAction: { method: 'POST', url: '/api/sanction-orders/9/lines' },
  fields: [
    { key: 'districtId', label: 'Sanction District', type: 'select', placeholder: '4', options: [{ value: '4', label: 'District 2 (EOI form)' }] },
    { key: 'sectorIds', label: 'Sanction Sector (s)', type: 'multiselect', placeholder: '8', options: [{ value: '8', label: 'Sector 2 (EOI form)' }] },
    { key: 'target', label: 'Sanction Target', type: 'number', min: 60, max: 90, placeholder: '90', hint: 'Grade B (90 - 60): by default the Max Range.' }
  ]
};

function setup(candidates: Record<string, SanctionCandidate>) {
  const calls: string[] = [];
  const api = {
    lookup: (_: number, key: string) => {
      calls.push(`lookup ${key}`);
      const c = candidates[key];
      return c ? of(c) : throwError(() => ({ error: { message: `No empanelled agency has the Application ID '${key}'.` } }));
    },
    lineForm: (_: number, applicationId: number) => {
      calls.push(`form ${applicationId}`);
      return of(schema);
    }
  };
  TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), { provide: SanctionOrdersService, useValue: api }] });
  const fixture = TestBed.createComponent(SanctionTargetsComponent);
  fixture.componentRef.setInput('order', order([onOrder]));
  fixture.componentRef.setInput('editable', true);
  fixture.detectChanges();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const comp = fixture.componentInstance as any;
  const added: LineForm[] = [];
  const included: number[] = [];
  fixture.componentInstance.add.subscribe(row => added.push(row));
  fixture.componentInstance.include.subscribe(id => included.push(id));
  const find = (key: string) => {
    comp.entryKey.set(key);
    comp.findApplication();
  };
  return { fixture, comp, calls, added, included, find };
}

describe('SanctionTargetsComponent: Application No. entry row', () => {
  it('fills the new row from the empanelment order and adds it', () => {
    const { comp, calls, added, find } = setup({
      'APP-2': { applicationId: 12, applicationNo: 'APP-2', agencyName: 'Company 2', grade: 'B', state: 'Missing', lineCount: 0 }
    });
    find(' APP-2 ');
    expect(calls).toEqual(['lookup APP-2', 'form 12']);
    const row: LineForm = comp.pending();
    expect([row.agencyName, row.grade, row.districtId, row.sectorIds, row.target, row.gradeRange]).toEqual(['Company 2', 'B', '4', ['8'], '90', '90 - 60']);
    expect(comp.pendingDistricts().map((o: { label: string }) => o.label)).toEqual(['District 2 (EOI form)']);
    comp.addPending(row);
    expect(added.map(r => r.applicationNo)).toEqual(['APP-2']);
  });

  it('keeps unsaved edits of the other rows while a new row is fetched', () => {
    const { fixture, comp, find } = setup({
      'APP-2': { applicationId: 12, applicationNo: 'APP-2', agencyName: 'Company 2', grade: 'B', state: 'Missing', lineCount: 0 }
    });
    comp.rows()[0].target = '110';
    find('APP-2');
    fixture.detectChanges();
    expect(comp.rows()[0].target).toBe('110');
  });

  it('checks the row before adding it', () => {
    const { comp, added, find } = setup({
      'APP-2': { applicationId: 12, applicationNo: 'APP-2', agencyName: 'Company 2', grade: 'B', state: 'Missing', lineCount: 0 }
    });
    find('APP-2');
    comp.addPending({ ...comp.pending(), target: '95' });
    expect(added).toEqual([]);
    expect(comp.note().text).toContain('60 to 90');
  });

  it('points at the row of an agency already on the order without asking the backend', () => {
    const { comp, calls, find } = setup({});
    find('app-1');
    expect(calls).toEqual([]);
    expect(comp.highlight()).toBe(11);
    expect(comp.note().text).toContain('already on the order, row 1');
  });

  it('offers to bring back an agency that was left out', () => {
    const { comp, included, find } = setup({
      'APP-3': { applicationId: 13, applicationNo: 'APP-3', agencyName: 'Company 3', grade: 'B', state: 'Excluded', lineCount: 0 }
    });
    find('APP-3');
    expect(comp.pending()).toBeNull();
    expect(comp.note().bringBack).toBe(13);
    comp.include.emit(comp.note().bringBack);
    expect(included).toEqual([13]);
  });

  it('says when the Application No. is not in the empanelment order', () => {
    const { comp, find } = setup({});
    find('APP-404');
    expect(comp.pending()).toBeNull();
    expect(comp.note().kind).toBe('error');
  });

  it('clears the entry row once the agency is on the order', () => {
    const { fixture, comp, find } = setup({
      'APP-2': { applicationId: 12, applicationNo: 'APP-2', agencyName: 'Company 2', grade: 'B', state: 'Missing', lineCount: 0 }
    });
    find('APP-2');
    fixture.componentRef.setInput('order', order([onOrder, { ...onOrder, id: 6, applicationId: 12, applicationNo: 'APP-2', agencyName: 'Company 2' }]));
    fixture.detectChanges();
    expect(comp.pending()).toBeNull();
    expect(comp.entryKey()).toBe('');
    expect(comp.rows().length).toBe(2);
  });
});
