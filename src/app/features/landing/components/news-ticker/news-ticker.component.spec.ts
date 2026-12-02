import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { NewsTickerComponent } from './news-ticker.component';

describe('NewsTickerComponent', () => {
  let fixture: ComponentFixture<NewsTickerComponent>;
  let component: NewsTickerComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewsTickerComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(NewsTickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('displays static English announcements without marquee or HI/EN badges', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ticker-track')).toBeNull();
    expect(el.textContent).toContain('Latest News');
    expect(el.textContent).toContain(component.announcements()[0].text);
    expect(el.textContent).not.toMatch(/\b(HI|EN)\b/);
  });

  it('supports manual Previous and Next navigation', () => {
    const initial = component.activeAnnouncement()?.id;
    component.next();
    fixture.detectChanges();
    expect(component.activeAnnouncement()?.id).not.toBe(initial);

    component.prev();
    fixture.detectChanges();
    expect(component.activeAnnouncement()?.id).toBe(initial);
  });

  it('shows empty state when no announcements exist', () => {
    component.announcements.set([]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No new announcements at present.');
    expect(el.querySelector('button[aria-label="Next announcement"]')).toBeNull();
  });
});
