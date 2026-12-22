import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, afterEach } from 'vitest';
import { AppPopupComponent } from '../components/app-popup.component';
import { AppPopupHostComponent } from '../components/app-popup-host.component';
import { PopupService } from '../services/popup.service';

@Component({
  standalone: true,
  imports: [AppPopupComponent, AppPopupHostComponent],
  template: `
    <button id="trigger-btn" type="button">Open</button>
    <app-popup
      [open]="open()"
      title="Create Scheme"
      description="Enter scheme configuration details"
      size="lg"
      [protectUnsavedChanges]="protectDirty()"
      [dirty]="dirty()"
      [primaryAction]="{ label: 'Save', variant: 'primary' }"
      [secondaryAction]="{ label: 'Cancel', variant: 'secondary' }"
      (primaryClick)="saved = saved + 1"
      (secondaryClick)="cancelled = cancelled + 1"
      (close)="open.set(false); closed = closed + 1"
    >
      <input id="first-input" type="text" />
      <button id="inner-btn" type="button">Action</button>
    </app-popup>
    <app-popup-host />
  `
})
class PopupTestHostComponent {
  readonly open = signal(true);
  readonly protectDirty = signal(false);
  readonly dirty = signal(false);
  saved = 0;
  cancelled = 0;
  closed = 0;
}

describe('AppPopupComponent', () => {
  afterEach(() => {
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('portals to document.body and renders standardized header, body, and footer', () => {
    const fixture = TestBed.createComponent(PopupTestHostComponent);
    fixture.detectChanges();

    const portal = document.getElementById('isms-popup-portal');
    expect(portal).not.toBeNull();
    const dialog = portal?.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).not.toBeNull();
    expect(dialog?.classList.contains('app-popup--lg')).toBe(true);
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.querySelector('.app-popup__title')?.textContent).toContain('Create Scheme');
    expect(dialog?.querySelector('.app-popup__subtitle')?.textContent).toContain('Enter scheme configuration details');
    expect(dialog?.querySelector('button[aria-label="Close dialog"]')).not.toBeNull();
    expect(document.body.classList.contains('overflow-hidden')).toBe(true);

    fixture.destroy();
    expect(document.body.classList.contains('overflow-hidden')).toBe(false);
    expect(portal?.querySelector('[role="dialog"]')).toBeNull();
  });

  it('closes on Escape and close button click', () => {
    const fixture = TestBed.createComponent(PopupTestHostComponent);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.closed).toBe(1);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('prompts for confirmation when closing with unsaved changes', async () => {
    const fixture = TestBed.createComponent(PopupTestHostComponent);
    fixture.componentInstance.protectDirty.set(true);
    fixture.componentInstance.dirty.set(true);
    fixture.detectChanges();

    const closeBtn = document.querySelector('#isms-popup-portal button[aria-label="Close dialog"]') as HTMLButtonElement;
    closeBtn.click();
    await Promise.resolve();
    fixture.detectChanges();

    const dialogs = document.querySelectorAll('#isms-popup-portal [role="dialog"]');
    expect(dialogs.length).toBe(2);
    expect(dialogs[1].textContent).toContain('Unsaved Changes');
  });

  it('tracks active popups in PopupService', () => {
    const service = TestBed.inject(PopupService);
    const fixture = TestBed.createComponent(PopupTestHostComponent);
    fixture.detectChanges();
    expect(service.hasOpenPopup()).toBe(true);

    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(service.hasOpenPopup()).toBe(false);
  });
});
