import '@angular/compiler';
import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DataEngineService } from '../../core/services/data-engine.service';
import { CourseMasterComponent } from './course-master.component';

/** The screen loads the Sector Master's names on creation: create it in an injection context with a stub. */
function create(): CourseMasterComponent {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: DataEngineService, useValue: { for: () => ({ getAll: () => of([]) }) } }]
  });
  return TestBed.runInInjectionContext(() => new CourseMasterComponent());
}

describe('CourseMasterComponent', () => {
  it("configures 8 compact table columns: the course plus the IPA's days and Min. MC", () => {
    const comp = create();
    expect(comp.config.title).toBe('Course Master');
    expect(comp.config.entityLabel).toBe('Course');
    expect(comp.config.dataKey).toBe('COURSES');

    // The course, the IPA's Duration (days R / NR, hours) and the Min. MC (printed in the IPA's qualification box).
    expect(comp.config.columns.length).toBe(8);
    const keys = comp.config.columns.map(c => c.key);
    expect(keys).toEqual(['sNo', 'jobRoleName', 'jobRoleCode', 'sector', 'nsqfLevel', 'totalQpHours', 'daysResidential', 'qualificationDetails']);
    expect(comp.config.columns.find(c => c.key === 'qualificationDetails')?.label).toBe('Min. MC');
  });

  it('has no Valid Up To or separate Min. Qual. field: the IPA Min. Qual. is always *As per MC', () => {
    const comp = create();
    const keys = [...comp.config.fields.map(f => f.key), ...comp.config.viewColumns!.map(c => c.key)];
    expect(keys).not.toContain('courseValidUpToDate');
    expect(keys).not.toContain('minQualification');
    expect(keys).toContain('qualificationDetails');
  });

  it('provides all 12+ comprehensive detail columns for the View modal', () => {
    const comp = create();
    expect(comp.config.viewColumns).toBeDefined();
    expect(comp.config.viewColumns!.length).toBeGreaterThanOrEqual(12);

    const viewKeys = comp.config.viewColumns!.map(c => c.key);
    expect(viewKeys).toContain('sector');
    expect(viewKeys).toContain('jobRoleName');
    expect(viewKeys).toContain('jobRoleCode');
    expect(viewKeys).toContain('version');
    expect(viewKeys).toContain('nsqfLevel');
    expect(viewKeys).toContain('commonNormsCategory');
    expect(viewKeys).toContain('theoryDurationHours');
    expect(viewKeys).toContain('practicalOjtDurationHours');
    expect(viewKeys).toContain('itSoftSkillTrainingHours');
    expect(viewKeys).toContain('totalQpHours');
    expect(viewKeys).toContain('remark');
  });

  it('includes sector dropdown filter on table top', () => {
    const comp = create();
    expect(comp.config.filters).toBeDefined();
    const sectorFilter = comp.config.filters!.find(f => f.key === 'sector');
    expect(sectorFilter).toBeDefined();
    expect(sectorFilter?.label).toBe('Sector');
  });
});
