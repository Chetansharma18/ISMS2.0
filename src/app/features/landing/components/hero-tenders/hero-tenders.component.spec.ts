import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, afterEach } from 'vitest';
import { HttpService } from '../../../../core/http/http.service';
import { HeroTendersComponent } from './hero-tenders.component';

function notice(id: number, title: string) {
  return { id, refNo: `REF-${id}`, title, status: 'Open', dateOfOpening: '01 Feb 2026' };
}

describe('HeroTendersComponent', () => {
  const setup = async (response$: Observable<unknown>) => {
    await TestBed.configureTestingModule({
      imports: [HeroTendersComponent],
      providers: [{ provide: HttpService, useValue: { call: () => response$ } }]
    }).compileComponents();
    const fixture: ComponentFixture<HeroTendersComponent> = TestBed.createComponent(HeroTendersComponent);
    fixture.detectChanges();
    return fixture;
  };

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows blank loading placeholders instead of mock data when the backend fails', async () => {
    const fixture = await setup(throwError(() => new Error('Network error')));
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('[aria-label="Loading published tenders"] > div').length).toBe(3);
    expect(el.textContent).not.toContain('MMKVY');
    expect(el.querySelector('button[aria-label="View all published tenders"]')).toBeNull();
  });

  it('hides the View All button when fewer than 3 tenders exist', async () => {
    const fixture = await setup(of({ items: [notice(1, 'Tender 1'), notice(2, 'Tender 2')] }));
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Tender 1');
    expect(el.textContent).toContain('Tender 2');
    expect(el.querySelector('button[aria-label="View all published tenders"]')).toBeNull();
  });

  it('shows the View All button when 3 or more tenders exist', async () => {
    const fixture = await setup(of({ items: [notice(1, 'T1'), notice(2, 'T2'), notice(3, 'T3')] }));
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('button[aria-label="View all published tenders"]')).not.toBeNull();
  });
});
