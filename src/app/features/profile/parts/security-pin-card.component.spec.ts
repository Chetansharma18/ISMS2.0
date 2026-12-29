import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { AuthApiService } from '../../../core/auth/auth-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { PinStatusStore } from '../../../core/auth/pin-status.store';
import { NotificationService } from '../../../core/services/notification.service';
import { StorageService } from '../../../core/services/storage.service';
import { SecurityPinCardComponent } from './security-pin-card.component';

describe('SecurityPinCardComponent', () => {
  let fixture: ComponentFixture<SecurityPinCardComponent>;
  let component: SecurityPinCardComponent;
  let getPinStatusSpy: ReturnType<typeof vi.fn>;
  let sendPinResetOtpSpy: ReturnType<typeof vi.fn>;
  let setPinSpy: ReturnType<typeof vi.fn>;
  let pinStoreBacking: Map<string, unknown>;

  function setup(isPinSet = false) {
    getPinStatusSpy = vi.fn(() => of({ success: true, isPinSet }));
    sendPinResetOtpSpy = vi.fn(() => of({ success: true, message: 'OTP sent', tempOtp: '654321' }));
    setPinSpy = vi.fn(() => of({ success: true, message: 'OK' }));
    pinStoreBacking = new Map<string, unknown>();

    TestBed.configureTestingModule({
      imports: [SecurityPinCardComponent],
      providers: [
        {
          provide: StorageService,
          useValue: {
            getItem: (k: string) => pinStoreBacking.get(k) ?? null,
            setItem: (k: string, v: unknown) => { pinStoreBacking.set(k, v); },
            removeItem: (k: string) => { pinStoreBacking.delete(k); }
          }
        },
        {
          provide: AuthApiService,
          useValue: {
            getPinStatus: getPinStatusSpy,
            sendPinResetOtp: sendPinResetOtpSpy,
            setPin: setPinSpy
          }
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ id: 'u1', ssoId: 'COMPANY1' })
          }
        },
        {
          provide: NotificationService,
          useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() }
        },
        PinStatusStore
      ]
    });

    fixture = TestBed.createComponent(SecurityPinCardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('syncs true PIN status from backend on init', () => {
    setup(true);
    expect(getPinStatusSpy).toHaveBeenCalledTimes(1);
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Security PIN');
    expect(text).toContain('Manage your 4-digit PIN used for two-step verification.');
    expect(text).toContain('Reset security PIN');
    expect(text).not.toContain('Verify identity');
  });

  it('validates sequential, repeating and matching rules live and blocks invalid reset without calling setPin', () => {
    setup(true);
    (component as any).open();
    fixture.detectChanges();

    (component as any).onCurrentPinChange('2584');
    (component as any).proceedToNewPin();
    (component as any).onPinChange('1234');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('sequential digits');

    (component as any).onPinChange('2584');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('different from your current PIN');

    (component as any).onPinChange('4812');
    (component as any).onConfirmChange('4813');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('PINs do not match.');

    (component as any).save();
    expect(setPinSpy).not.toHaveBeenCalled();
  });

  it('submits currentPin and confirmPin when resetting an existing PIN', () => {
    setup(true);
    (component as any).open();
    (component as any).onCurrentPinChange('2584');
    (component as any).onPinChange('7391');
    (component as any).onConfirmChange('7391');
    (component as any).save();

    expect(setPinSpy).toHaveBeenCalledWith('7391', {
      confirmPin: '7391',
      currentPin: '2584',
      otpCode: undefined
    });
  });

  it('supports resetting an existing PIN via OTP verification when user forgot current PIN', () => {
    setup(true);
    (component as any).open();
    (component as any).toggleVerificationMethod();
    expect(sendPinResetOtpSpy).toHaveBeenCalledTimes(1);

    (component as any).onOtpChange('654321');
    (component as any).onPinChange('7391');
    (component as any).onConfirmChange('7391');
    (component as any).save();

    expect(setPinSpy).toHaveBeenCalledWith('7391', {
      confirmPin: '7391',
      currentPin: undefined,
      otpCode: '654321'
    });
  });
});
