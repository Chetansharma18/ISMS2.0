import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { ActionModalComponent } from './action-modal.component';

describe('ActionModalComponent', () => {
  let fixture: ComponentFixture<ActionModalComponent>;
  let component: ActionModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActionModalComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ActionModalComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('renders standardized footer with primary and secondary action buttons', () => {
    component.isOpen = true;
    component.primaryLabel = 'Submit';
    component.secondaryLabel = 'Cancel';
    fixture.detectChanges();

    const footer = document.querySelector('#isms-popup-portal .app-popup__footer');
    expect(footer).not.toBeNull();
    expect(footer?.textContent).toContain('Submit');
    expect(footer?.textContent).toContain('Cancel');
  });

  it('renders scrollable body container', () => {
    component.isOpen = true;
    fixture.detectChanges();

    const body = document.querySelector('#isms-popup-portal .app-popup__body');
    expect(body).not.toBeNull();
  });
});
