import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { OtpInputComponent } from './otp-input.component';

@Component({
  standalone: true,
  imports: [OtpInputComponent],
  template: `
    <app-otp-input [length]="4" masked [autofocus]="false" label="Confirm PIN" [(value)]="pin" (completed)="onComplete($event)" />
  `
})
class HostComponent {
  pin = signal('');
  onComplete = vi.fn();
}

describe('OtpInputComponent', () => {
  function mount() {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const inputs = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('input'));
    return { fixture, host: fixture.componentInstance, inputs };
  }

  it('prevents skipping ahead to later boxes before earlier boxes are filled', () => {
    const { fixture, inputs } = mount();
    const boxes = inputs();

    expect(boxes[0].getAttribute('tabindex')).toBe('0');
    expect(boxes[1].getAttribute('tabindex')).toBe('-1');
    expect(boxes[2].getAttribute('tabindex')).toBe('-1');
    expect(boxes[3].getAttribute('tabindex')).toBe('-1');

    // Focusing box 2 while box 1 is empty redirects focus back to box 1
    boxes[1].dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(document.activeElement).toBe(boxes[0]);

    // Even if input fires on box 2 while box 1 is empty, the digit lands in box 1 and box 2 stays empty
    boxes[1].value = '5';
    boxes[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.componentInstance.pin()).toBe('5');
    expect(boxes[0].value).toBe('5');
    expect(boxes[1].value).toBe('');
    expect(boxes[1].getAttribute('tabindex')).toBe('0');
    expect(boxes[2].getAttribute('tabindex')).toBe('-1');
  });

  it('accepts only 4 numeric digits sequentially and blocks letters or symbols', () => {
    const { fixture, host, inputs } = mount();
    const boxes = inputs();

    const letterEvent = new KeyboardEvent('keydown', { key: 'a', cancelable: true });
    boxes[0].dispatchEvent(letterEvent);
    expect(letterEvent.defaultPrevented).toBe(true);

    const symbolEvent = new KeyboardEvent('keydown', { key: '-', cancelable: true });
    boxes[0].dispatchEvent(symbolEvent);
    expect(symbolEvent.defaultPrevented).toBe(true);

    const digitEvent = new KeyboardEvent('keydown', { key: '4', cancelable: true });
    boxes[0].dispatchEvent(digitEvent);
    expect(digitEvent.defaultPrevented).toBe(false);

    // Non-digit input event is ignored
    boxes[0].value = 'x';
    boxes[0].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(host.pin()).toBe('');
    expect(boxes[0].value).toBe('');

    // Sequential 4-digit entry advances and emits completed
    ['4', '8', '1', '2'].forEach((d, idx) => {
      boxes[idx].value = d;
      boxes[idx].dispatchEvent(new Event('input'));
      fixture.detectChanges();
    });

    expect(host.pin()).toBe('4812');
    expect(boxes.map(b => b.value)).toEqual(['4', '8', '1', '2']);
    expect(host.onComplete).toHaveBeenCalledWith('4812');
  });

  it('strips non-digits on paste and caps at 4 digits', () => {
    const { fixture, host, inputs } = mount();
    const otpHost = (fixture.nativeElement as HTMLElement).querySelector('app-otp-input') as HTMLElement;

    const pasteEvent = new Event('paste', { cancelable: true }) as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: { getData: () => '1a2b3c4d5e' }
    });
    otpHost.dispatchEvent(pasteEvent);
    fixture.detectChanges();

    expect(pasteEvent.defaultPrevented).toBe(true);
    expect(host.pin()).toBe('1234');
    expect(inputs().map(b => b.value)).toEqual(['1', '2', '3', '4']);
  });
});
