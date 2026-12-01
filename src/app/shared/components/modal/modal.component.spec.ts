import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, afterEach } from 'vitest';
import { ModalComponent } from './modal.component';

@Component({
  standalone: true,
  imports: [ModalComponent],
  template: `
    <app-modal title="Approved Companies" subtitle="MMKVY" (close)="closed = closed + 1">
      <p id="body">Body</p>
      <ng-container modalFooter><span id="footer">Footer</span></ng-container>
    </app-modal>
  `
})
class HostComponent {
  closed = 0;
}

function render() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return fixture;
}

describe('ModalComponent', () => {
  afterEach(() => {
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('shows the title, subtitle, body and footer in a dialog', () => {
    render();
    const dialog = document.querySelector('#isms-popup-portal [role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Approved Companies');
    expect(dialog.textContent).toContain('MMKVY');
    expect(dialog.querySelector('#body')).not.toBeNull();
    expect(dialog.querySelector('#footer')).not.toBeNull();
  });

  it('closes on Escape and on a click outside the panel, but not inside it', () => {
    const fixture = render();
    const dialog = document.querySelector('#isms-popup-portal [role="dialog"]') as HTMLElement;
    const backdrop = document.querySelector('#isms-popup-portal .app-popup-backdrop') as HTMLElement;

    dialog.click();
    expect(fixture.componentInstance.closed).toBe(0);

    backdrop.click();
    expect(fixture.componentInstance.closed).toBe(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fixture.componentInstance.closed).toBe(2);
  });

  it('shows a top-right close button and footer Cancel button that close it', () => {
    const fixture = render();
    const dialog = document.querySelector('#isms-popup-portal [role="dialog"]') as HTMLElement;
    expect(dialog.querySelector('button[aria-label="Close dialog"]')).not.toBeNull();

    const cancel = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Cancel');
    expect(cancel).toBeDefined();
    cancel!.click();
    expect(fixture.componentInstance.closed).toBe(1);
  });
});
