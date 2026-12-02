import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Component, signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { DocumentSheetModalComponent } from './document-sheet-modal.component';

@Component({
  standalone: true,
  imports: [DocumentSheetModalComponent],
  template: `
    <app-document-sheet-modal
      [isOpen]="open()"
      [title]="'Sheet Title'"
      subtitle="Sheet Subtitle"
      [printLabel]="printLabel()"
      (print)="printCount = printCount + 1"
      (close)="closeCount = closeCount + 1"
    >
      <p class="sheet-body">Body text</p>
    </app-document-sheet-modal>
  `
})
class HostComponent {
  open = signal(false);
  printLabel = signal('Print Sheet');
  printCount = 0;
  closeCount = 0;
}

describe('DocumentSheetModalComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  const portal = () => document.getElementById('isms-popup-portal') ?? document.body;
  const open = () => {
    host.open.set(true);
    fixture.detectChanges();
  };
  const buttons = () => Array.from(portal().querySelectorAll('button')) as HTMLButtonElement[];
  const pressEscape = () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
  };

  it('renders nothing when closed', () => {
    expect(portal().querySelector('[role="dialog"]')).toBeNull();
    expect(portal().textContent).not.toContain('Sheet Title');
    expect(portal().querySelector('.sheet-body')).toBeNull();
  });

  it('renders title, subtitle and projected content when open', () => {
    open();
    const dialog = portal().querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dialog.getAttribute('aria-labelledby') as string;
    expect(portal().querySelector('#' + labelledBy)?.textContent).toContain('Sheet Title');
    expect(portal().textContent).toContain('Sheet Subtitle');
    expect(portal().querySelector('.sheet-body')?.textContent).toContain('Body text');
  });

  it('emits close when the close button is clicked', () => {
    open();
    const closeBtn = portal().querySelector('button[aria-label="Close dialog"]') as HTMLButtonElement;
    closeBtn.click();
    expect(host.closeCount).toBe(1);
  });

  it('emits close on Escape while open', () => {
    open();
    pressEscape();
    expect(host.closeCount).toBe(1);
  });

  it('emits print when the print button is clicked and hides it when printLabel is empty', () => {
    open();
    const printBtn = buttons().find(b => b.textContent?.includes('Print Sheet'));
    expect(printBtn).toBeDefined();
    printBtn!.click();
    expect(host.printCount).toBe(1);

    host.printLabel.set('');
    fixture.detectChanges();
    expect(buttons().find(b => b.textContent?.includes('Print Sheet'))).toBeUndefined();
  });
});
