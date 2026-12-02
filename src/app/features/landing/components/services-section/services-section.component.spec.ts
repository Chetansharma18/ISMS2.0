import { TestBed } from '@angular/core/testing';
import {
  MOBILE_APP_SERVICES,
  ServicesSectionComponent
} from './services-section.component';

describe('ServicesSectionComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ServicesSectionComponent]
    }).compileComponents();
  });

  it('renders the official ISMS 2.0 Mobile Application heading, preview, and no promotional stats', () => {
    const fixture = TestBed.createComponent(ServicesSectionComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const heading = el.querySelector('#mobile-app-heading');
    const preview = el.querySelector('img.mobile-app-section__image') as HTMLImageElement | null;

    expect(heading?.textContent?.replace(/\s+/g, ' ').trim()).toBe('ISMS 2.0 Mobile Application');
    expect(preview?.getAttribute('src')).toBe('/mobile-app-phone.png');
    expect(el.textContent).toContain('Mobile-Based Scheme Management');
    expect(el.textContent).not.toContain('1K+');
    expect(el.textContent).not.toContain('4.8');
    expect(el.textContent).not.toContain('200+');
  });

  it('renders the four mobile application services, secure access line, and availability notice', () => {
    const fixture = TestBed.createComponent(ServicesSectionComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const serviceItems = Array.from(el.querySelectorAll('.mobile-app-section__service'));

    expect(serviceItems.length).toBe(MOBILE_APP_SERVICES.length);
    expect(serviceItems.map((node) => node.textContent?.trim())).toEqual(
      MOBILE_APP_SERVICES.map((service) => service.label)
    );
    expect(el.textContent).toContain('Secure, role-based access for authorized stakeholders.');
    expect(el.textContent).toContain('Mobile application access will be available shortly.');
  });

  it('renders Download Mobile Application action when configured as available', () => {
    const fixture = TestBed.createComponent(ServicesSectionComponent);
    fixture.componentInstance.appStatus.set('available');
    fixture.componentInstance.downloadUrl.set('https://example.gov.in/isms-app');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const downloadLink = el.querySelector('a[href="https://example.gov.in/isms-app"]');
    expect(downloadLink?.textContent?.trim()).toContain('Download Mobile Application');
  });
});
