import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PopupService } from '../services/popup.service';

describe('PopupService', () => {
  it('opens and closes programmatic popups with result', async () => {
    const service = TestBed.inject(PopupService);
    const ref = service.open< { id: number }, string >({
      title: 'Test Popup',
      mode: 'info',
      size: 'sm',
      data: { id: 42 }
    });

    expect(service.hasOpenPopup()).toBe(true);
    expect(service.programmaticPopups().length).toBe(1);

    const closedPromise = ref.afterClosed();
    ref.close({ action: 'primary', data: 'done' });
    const result = await closedPromise;

    expect(result).toEqual({ action: 'primary', data: 'done' });
    expect(service.programmaticPopups().length).toBe(0);
  });

  it('manages nested popup stack order and topmost check', () => {
    const service = TestBed.inject(PopupService);
    const first = service.registerOpen('first');
    const second = service.registerOpen('second');

    expect(service.isTopmost(first)).toBe(false);
    expect(service.isTopmost(second)).toBe(true);

    service.registerClose(second);
    expect(service.isTopmost(first)).toBe(true);

    service.registerClose(first);
    expect(service.hasOpenPopup()).toBe(false);
  });
});

