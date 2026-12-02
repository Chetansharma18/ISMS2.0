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

  it('displays continuous sliding English announcements without HI/EN badges or prev/next buttons', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ticker-track')).not.toBeNull();
    expect(el.textContent).toContain('Latest News');
    expect(el.textContent).toContain(component.announcements()[0].text);
    expect(el.textContent).not.toMatch(/\b(HI|EN)\b/);
    expect(el.querySelector('button[aria-label="Previous announcement"]')).toBeNull();
    expect(el.querySelector('button[aria-label="Next announcement"]')).toBeNull();
  });

  it('shows empty state when no announcements exist', () => {
    component.announcements.set([]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No new announcements at present.');
    expect(el.querySelector('.ticker-track')).toBeNull();
  });
});
