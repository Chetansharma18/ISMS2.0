import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { FooterComponent } from './footer.component';
import { PortalMetadataService, type MetadataLoadState } from '../../services/portal-metadata.service';
import { UserManualPdfService } from '../../services/user-manual-pdf.service';

describe('FooterComponent', () => {
  const mockManualService = {
    generateUserManualPdf: vi.fn().mockResolvedValue(undefined)
  };

  const statusSignal = signal<MetadataLoadState>('unavailable');
  const visitorsSignal = signal<string | null>(null);
  const lastUpdatedSignal = signal<string | null>(null);

  const mockMetadataService = {
    status: statusSignal,
    totalVisitors: visitorsSignal,
    lastUpdated: lastUpdatedSignal,
    loadOnce: vi.fn()
  };

  beforeEach(async () => {
    mockManualService.generateUserManualPdf.mockClear();
    mockMetadataService.loadOnce.mockClear();
    statusSignal.set('unavailable');
    visitorsSignal.set(null);
    lastUpdatedSignal.set(null);

    await TestBed.configureTestingModule({
      imports: [FooterComponent],
      providers: [
        provideRouter([]),
        { provide: UserManualPdfService, useValue: mockManualService },
        { provide: PortalMetadataService, useValue: mockMetadataService }
      ]
    }).compileComponents();
  });

  it('renders continuous carousel with 4 accessible partner links, duplicate aria-hidden copy, and pause/resume toggle', () => {
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const allRenderedCards = el.querySelectorAll('.footer-partner-link');
    const accessibleCards = el.querySelectorAll('.footer-partner-link:not([aria-hidden="true"])');

    expect(allRenderedCards.length).toBe(8);
    expect(accessibleCards.length).toBe(4);

    const pauseBtn = el.querySelector('.footer-pause-btn') as HTMLButtonElement | null;
    expect(pauseBtn?.textContent).toContain('Pause scrolling');
    pauseBtn?.click();
    fixture.detectChanges();
    expect(pauseBtn?.textContent).toContain('Resume scrolling');
  });

  it('renders Total Visitors and Last Updated row with Unavailable fallback and supports formatted values', () => {
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('0141-xxxxxxx');
    expect(el.textContent).not.toContain('042,159');
    expect(el.textContent).toContain('Total Visitors:');
    expect(el.textContent).toContain('Last Updated:');
    expect(el.textContent).toContain('Not Available');

    statusSignal.set('ready');
    visitorsSignal.set('1,24,582');
    lastUpdatedSignal.set('02 Dec 2026');
    fixture.detectChanges();

    expect(el.textContent).toContain('1,24,582');
    expect(el.textContent).toContain('02 Dec 2026');
  });

  it('triggers User Manual PDF download', () => {
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const manualBtn = el.querySelector('.footer-manual-btn') as HTMLButtonElement | null;
    expect(manualBtn?.textContent).toContain('User Manual (PDF)');
    manualBtn?.click();
    expect(mockManualService.generateUserManualPdf).toHaveBeenCalledTimes(1);
  });
});
