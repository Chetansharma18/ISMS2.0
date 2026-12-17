import { ComponentFixture, TestBed } from '@angular/core/testing';
<<<<<<< HEAD
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { buildApiUrl } from '../../../../core/config/api.config';
import { provideApiHttp } from '../../../../core/http/http.providers';
=======
import { describe, expect, it, beforeEach } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
import { NewsTickerComponent } from './news-ticker.component';
import { PublicNewsService } from '../../services/public-news.service';
import type { PublicNewsItem } from '../../services/public-news.util';

describe('NewsTickerComponent', () => {
  let fixture: ComponentFixture<NewsTickerComponent>;
  let component: NewsTickerComponent;
  let backend: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewsTickerComponent],
<<<<<<< HEAD
      providers: [provideApiHttp(), provideHttpClientTesting()]
=======
      providers: [provideHttpClient(), provideHttpClientTesting()]
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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

<<<<<<< HEAD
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

=======
  it('shows the portal news (published result orders) before the sample announcements', () => {
    const order: PublicNewsItem = {
      id: 'news-1001', date: '01 Dec, 2026', title: 'Final Empanelment Order: Scheme 1 (RSLDC/EOI/01)', content: '',
      attachmentPath: '/media/news/12_2026/a.pdf?token=t', fileName: 'a.pdf', lang: 'en', isResultOrder: true
    };
    TestBed.inject(PublicNewsService).items.set([order]);
    const items = component.tickerItems();
    expect(items[0]).toMatchObject({ id: 'news-1001', text: order.title, news: order });
    expect(items.length).toBe(component.announcements.length + 1);
  });

  it('renders language badges and lang attributes in the ticker track', () => {
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ticker-track')).not.toBeNull();
    expect(el.textContent).toContain('Latest News');
    expect(el.textContent).toContain('EOI for Empanelment of Training Partners');
    expect(el.textContent).not.toMatch(/\b(HI|EN)\b/);
    expect(el.querySelector('button[aria-label="Previous announcement"]')).toBeNull();
    expect(el.querySelector('button[aria-label="Next announcement"]')).toBeNull();
  });

  it('opens an announcement through its own view action', () => {
    backend.expectOne(r => r.url === buildApiUrl('/news')).flush({
      items: [
        {
          id: 12,
          title: 'Mega Skill Exhibition',
          createdAt: '2026-12-07T10:41:47.86',
          status: true,
          actions: { view: { method: 'GET', url: '/api/news/12' } }
        }
      ],
      totalCount: 1,
      page: 1,
      pageSize: 10
    });
    fixture.detectChanges();

    component.openAnnouncementDetails(component.announcements()[0]);
    const detail = backend.expectOne(r => r.url === buildApiUrl('/news/12'));
    expect(detail.request.method).toBe('GET');
    detail.flush({ id: 12, title: 'Mega Skill Exhibition', content: 'Full schedule' });
    expect(component.selectedAnnouncement()?.text).toBe('Full schedule');
  });

  it('opens an announcement through the list\'s view template', () => {
    backend.expectOne(r => r.url === buildApiUrl('/news')).flush({
      items: [{ id: 9, title: 'EOI notice', createdAt: '2026-11-27T10:41:47.86', status: true }],
      page: 1,
      pageSize: 10,
      totalCount: 1,
      actions: { view: { method: 'GET', url: '/api/news/{id}' } }
    });
    fixture.detectChanges();

    component.openAnnouncementDetails(component.announcements()[0]);
    backend.expectOne(r => r.url === buildApiUrl('/news/9')).flush({ id: 9, title: 'EOI notice', content: 'Details' });
    expect(component.selectedAnnouncement()?.text).toBe('Details');
  });

  it('shows an announcement as listed when its actions leave out view', () => {
    backend.expectOne(r => r.url === buildApiUrl('/news')).flush({
      items: [{ id: 7, title: 'Notice 7', createdAt: '2026-12-01T00:00:00Z', status: true, actions: {} }],
      totalCount: 1,
      page: 1,
      pageSize: 10
    });
    fixture.detectChanges();

    component.openAnnouncementDetails(component.announcements()[0]);
    backend.expectNone(r => r.url === buildApiUrl('/news/7'));
    expect(component.selectedAnnouncement()?.title).toBe('Notice 7');
  });

  it('shows empty state when no announcements exist', () => {
    backend.expectOne(r => r.url === buildApiUrl('/news')).flush({ items: [], totalCount: 0, page: 1, pageSize: 10 });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No new announcements at present.');
    expect(el.querySelector('.ticker-track')).toBeNull();
  });
});
