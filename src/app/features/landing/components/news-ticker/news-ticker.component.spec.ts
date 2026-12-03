import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { buildApiUrl } from '../../../../core/config/api.config';
import { provideApiHttp } from '../../../../core/http/http.providers';
import { NewsTickerComponent } from './news-ticker.component';

describe('NewsTickerComponent', () => {
  let fixture: ComponentFixture<NewsTickerComponent>;
  let component: NewsTickerComponent;
  let backend: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewsTickerComponent],
      providers: [provideApiHttp(), provideHttpClientTesting()]
    }).compileComponents();

    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NewsTickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    backend.verify();
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('fetches news from /api/news and displays continuous sliding announcements', () => {
    const req = backend.expectOne(r => r.url === buildApiUrl('/news'));
    expect(req.request.method).toBe('GET');
    req.flush({
      items: [
        {
          id: 1,
          title: 'EOI for Empanelment of Training Partners',
          content: null,
          attachmentUrl: '/api/media/uploads/news/eoi.pdf?token=abc',
          createdAt: '2026-11-22T10:00:00Z',
          status: true
        }
      ],
      totalCount: 1,
      page: 1,
      pageSize: 10
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ticker-track')).not.toBeNull();
    expect(el.textContent).toContain('Latest News');
    expect(el.textContent).toContain('EOI for Empanelment of Training Partners');
    expect(el.textContent).not.toMatch(/\b(HI|EN)\b/);
    expect(el.querySelector('button[aria-label="Previous announcement"]')).toBeNull();
    expect(el.querySelector('button[aria-label="Next announcement"]')).toBeNull();
  });

  it('shows empty state when no announcements exist', () => {
    backend.expectOne(r => r.url === buildApiUrl('/news')).flush({ items: [], totalCount: 0, page: 1, pageSize: 10 });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No new announcements at present.');
    expect(el.querySelector('.ticker-track')).toBeNull();
  });
});
