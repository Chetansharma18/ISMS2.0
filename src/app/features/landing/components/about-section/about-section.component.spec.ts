import { TestBed } from '@angular/core/testing';
import {
  ABOUT_STAKEHOLDERS,
  AboutSectionComponent,
  SCHEME_LIFECYCLE_STAGES
} from './about-section.component';

describe('AboutSectionComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AboutSectionComponent]
    }).compileComponents();
  });

  it('renders the official About ISMS 2.0 heading and unobstructed local photograph', () => {
    const fixture = TestBed.createComponent(AboutSectionComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const heading = el.querySelector('#about-isms-heading');
    const img = el.querySelector('img.about-isms__image') as HTMLImageElement | null;
    const video = el.querySelector('video');

    expect(heading?.textContent?.replace(/\s+/g, ' ').trim()).toBe('About ISMS 2.0');
    expect(img?.getAttribute('src')).toBe('/center-photos/computer-lab.jpg');
    expect(video).toBeNull();
    expect(el.textContent).toContain('Integrated Scheme Management System');
    expect(el.textContent).toContain('Skill development and training ecosystem');
  });

  it('renders all integrated stakeholders and the six scheme lifecycle stages in order', () => {
    const fixture = TestBed.createComponent(AboutSectionComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const stakeholderItems = Array.from(el.querySelectorAll('.about-isms__stakeholder'));
    const lifecycleItems = Array.from(el.querySelectorAll('.about-isms__process-item'));

    expect(stakeholderItems.length).toBe(ABOUT_STAKEHOLDERS.length);
    expect(stakeholderItems.map((node) => node.textContent?.trim())).toEqual(
      ABOUT_STAKEHOLDERS.map((s) => s.label)
    );

    expect(lifecycleItems.length).toBe(SCHEME_LIFECYCLE_STAGES.length);
    expect(lifecycleItems.map((node) => node.textContent?.trim())).toEqual(
      SCHEME_LIFECYCLE_STAGES.map((stage) => stage.label)
    );
  });
});
