import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NewsTickerComponent } from './news-ticker.component';
import { PublicNewsService } from '../../services/public-news.service';
import type { PublicNewsItem } from '../../services/public-news.util';

describe('NewsTickerComponent', () => {
  let fixture: ComponentFixture<NewsTickerComponent>;
  let component: NewsTickerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewsTickerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(NewsTickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('contains announcements with explicit language identification for both Hindi and English', () => {
    expect(component.announcements.length).toBeGreaterThan(0);

    const hindiItems = component.announcements.filter(item => item.lang === 'hi');
    const englishItems = component.announcements.filter(item => item.lang === 'en');

    expect(hindiItems.length).toBeGreaterThan(0);
    expect(englishItems.length).toBeGreaterThan(0);
    expect(hindiItems.every(i => i.text.length > 0 && i.date.length > 0)).toBe(true);
    expect(englishItems.every(i => i.text.length > 0 && i.date.length > 0)).toBe(true);
  });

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
    const el = fixture.nativeElement as HTMLElement;
    const links = el.querySelectorAll('.ticker-link');
    expect(links.length).toBeGreaterThan(0);

    const firstLink = links[0] as HTMLElement;
    expect(firstLink.getAttribute('lang')).toBeDefined();

    const badges = el.querySelectorAll('.ticker-track span');
    const badgeTexts = Array.from(badges).map(b => b.textContent?.trim());
    expect(badgeTexts).toContain('HI');
    expect(badgeTexts).toContain('EN');
  });
});
