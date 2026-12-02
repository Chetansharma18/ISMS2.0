import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Component, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { ProfilePageComponent } from './profile-page.component';
import { AuthService } from '../../core/auth/auth.service';
import { PermissionService } from '../../core/permissions/permission.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { OtrRegistrationService } from '../registration/services/otr-registration.service';
import { OtrRegistrationStatusDto } from '../registration/models/otr-api.model';
import { SecurityPinCardComponent } from './parts/security-pin-card.component';

/** Stands in for the Security PIN card, which needs auth services the AuthService stub does not have. */
@Component({ selector: 'app-security-pin-card', standalone: true, template: '' })
class SecurityPinCardStubComponent {}

describe('ProfilePageComponent (reg-status only)', () => {
  let fixture: ComponentFixture<ProfilePageComponent>;
  let loadProfileSpy: ReturnType<typeof vi.fn>;
  let getRegistrationStatusSpy: ReturnType<typeof vi.fn>;
  let loadSpy: ReturnType<typeof vi.fn>;

  function create(opts: {
    role: string;
    backendRole: string;
    regStatus: OtrRegistrationStatusDto;
    canOtr?: boolean;
    me?: Record<string, unknown>;
  }) {
    loadProfileSpy = vi.fn();
    getRegistrationStatusSpy = vi.fn((): Observable<OtrRegistrationStatusDto> => of(opts.regStatus));
    loadSpy = vi.fn();

    const otr = {
      getRegistrationStatus: getRegistrationStatusSpy,
      load: loadSpy,
      documentBlob: () => of(new Blob())
    };

    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ role: opts.role, subLabel: opts.backendRole }),
            isMockAuth: () => false,
            loadProfile: loadProfileSpy,
            profile: signal({
              id: 1,
              SSOID: 'COMPANY1',
              displayName: 'Company 1',
              selectedRole: { id: 1, name: opts.backendRole },
              ...(opts.me ?? {})
            }),
            userDetails: signal(null),
            profileLoading: signal(false),
            sessionRoles: signal({ roles: [], activeRoleId: null })
          }
        },
        { provide: PermissionService, useValue: { hasRole: () => false } },
        { provide: TableAccessService, useValue: { can: () => opts.canOtr ?? true } },
        { provide: OtrRegistrationService, useValue: otr }
      ]
    });
    TestBed.overrideComponent(ProfilePageComponent, {
      remove: { imports: [SecurityPinCardComponent] },
      add: { imports: [SecurityPinCardStubComponent] }
    });
    fixture = TestBed.createComponent(ProfilePageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('calls only getRegistrationStatus (/api/otr/me/reg-status) and shows per-step completion', () => {
    const comp = create({
      role: 'existing_user',
      backendRole: 'Tp',
      regStatus: { isRegistered: false, organisation: true, authPerson: true, bank: false }
    });

    expect(getRegistrationStatusSpy).toHaveBeenCalledTimes(1);
    expect(loadSpy).not.toHaveBeenCalled();
    expect(loadProfileSpy).not.toHaveBeenCalled();
    expect(comp.mode()).toBe('otr');

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Organisation Details');
    expect(text).toContain('Authorized Person Details');
    expect(text).toContain('Bank Details');
    expect(text).toContain('Continue Registration');
  });

  it('shows submitted state when isRegistered is true', () => {
    const comp = create({
      role: 'existing_user',
      backendRole: 'Tp',
      regStatus: { isRegistered: true, organisation: true, authPerson: true, bank: true }
    });

    expect(comp.mode()).toBe('otr');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('View Registration');
    expect(text).toContain('Your registration has been submitted.');
  });

  it('offers the OTR steps to a new user (default role) who has not filled it', () => {
    const comp = create({
      role: 'new_user',
      backendRole: 'User',
      regStatus: { isRegistered: false, organisation: false, authPerson: false, bank: false }
    });
    expect(comp.mode()).toBe('otr-start');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Start Registration');
    expect(text).toContain('Bank Details');
  });

  it('shows the account details to other roles without an OTR', () => {
    const comp = create({
      role: 'dept_admin',
      backendRole: 'admin',
      regStatus: { isRegistered: false, organisation: false, authPerson: false, bank: false },
      me: { mailOfficial: 'office@example.gov.in', designation: 'Scheme OIC' }
    });
    expect(comp.mode()).toBe('account');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Account Details');
    expect(text).toContain('KYC Pending');
    expect(text).toContain('Scheme OIC');
    expect(text).not.toContain('Start Registration');
  });

  it('does not call reg-status without the OtrMeRegistrationStatus permission', () => {
    const comp = create({
      role: 'dept_admin',
      backendRole: 'admin',
      regStatus: { isRegistered: true, organisation: true, authPerson: true, bank: true },
      canOtr: false
    });
    expect(getRegistrationStatusSpy).not.toHaveBeenCalled();
    expect(comp.mode()).toBe('account');
  });
});
