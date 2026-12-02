import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { AspirantsRegistrationSectionComponent } from './aspirants-registration-section.component';
import { AppPopupHostComponent } from '../../../../shared/ui/popup/components/app-popup-host.component';

@Component({
  standalone: true,
  imports: [AspirantsRegistrationSectionComponent, AppPopupHostComponent],
  template: `
    <app-aspirants-registration-section />
    <app-popup-host />
  `
})
class TestHostComponent {}

describe('AspirantsRegistrationSectionComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let component: AspirantsRegistrationSectionComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    component = fixture.debugElement.query(By.directive(AspirantsRegistrationSectionComponent)).componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('renders Aspirant Registration heading, photo, availability notice when portal URL is unconfigured, and 4 service indicators', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Aspirant Registration');
    expect(el.textContent).toContain('Skill Development & Training');
    expect(el.textContent).toContain('dedicated Aspirant Registration Portal');
    expect(el.textContent).toContain('Registration Opening Soon');
    expect(el.querySelector('img.aspirant-section__image')?.getAttribute('src')).toBe('/center-photos/practical-training.jpg');
    expect(el.querySelectorAll('.aspirant-section__service').length).toBe(4);
    expect(el.querySelector('button[disabled]')).toBeNull();
  });

  it('renders Aspirant Registration redirect button and opens centralized confirmation popup when portal URL is configured', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    component.aspirantPortal.set({
      enabled: true,
      registrationUrl: 'https://aspirant.rajasthan.gov.in/'
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('Registration Opening Soon');
    expect(el.textContent).toContain('You will be redirected to the dedicated Aspirant Registration Portal.');

    const btn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Aspirant Registration')
    );
    expect(btn).toBeDefined();
    btn!.click();
    fixture.detectChanges();

    const dialog = document.querySelector('#isms-popup-portal [role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Aspirant Registration Portal');

    const continueBtn = Array.from(dialog?.querySelectorAll('button') ?? []).find((b) =>
      b.textContent?.includes('Continue')
    );
    expect(continueBtn).toBeDefined();
    continueBtn!.click();

    expect(openSpy).toHaveBeenCalledWith(
      'https://aspirant.rajasthan.gov.in/',
      '_blank',
      'noopener,noreferrer'
    );
  });
});
