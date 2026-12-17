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
import { buildFormDef } from '../registration/otr-form.util';
import { OtrFormDef, OtrFullFormResponse, OtrRecords, OtrRegistrationStatusDto } from '../registration/models/otr-api.model';
import { SecurityPinCardComponent } from './parts/security-pin-card.component';

/** Stands in for the Security PIN card, which needs auth services the AuthService stub does not have. */
@Component({ selector: 'app-security-pin-card', standalone: true, template: '' })
class SecurityPinCardStubComponent {}

const FORM_RESPONSE: OtrFullFormResponse = {
  version: 1,
  title: 'Organization Registration',
  description: 'Provide the details.',
  steps: [
    {
      stepKey: 'organisation',
      stepTitle: 'Organisation Details',
      stepSubtitle: 'Step 1',
      dynamicFormId: null,
      dynamicFormVersion: null,
      hasDynamicForm: false,
      dynamicSchema: null,
      fixedFields: [{ fieldKey: 'organisationName', label: 'Organisation Name', fieldType: 'text', isRequired: true, sectionName: 'Basic' }]
    },
    {
      stepKey: 'authorized-person',
      stepTitle: 'Authorized Person Details',
      stepSubtitle: 'Step 2',
      dynamicFormId: null,
      dynamicFormVersion: null,
      hasDynamicForm: false,
      dynamicSchema: null,
      fixedFields: [{ fieldKey: 'firstName', label: 'First Name', fieldType: 'text', isRequired: true, sectionName: 'Person' }]
    },
    {
      stepKey: 'bank-details',
      stepTitle: 'Bank Details',
      stepSubtitle: 'Step 3',
      dynamicFormId: null,
      dynamicFormVersion: null,
      hasDynamicForm: false,
      dynamicSchema: null,
      fixedFields: [{ fieldKey: 'bankName', label: 'Bank Name', fieldType: 'text', isRequired: true, sectionName: 'Bank' }]
    }
  ]
};
const FORM = buildFormDef(FORM_RESPONSE, { sectors: [], districts: [] });

describe('ProfilePageComponent (OTR completion + inline full details + permissions)', () => {
  let fixture: ComponentFixture<ProfilePageComponent>;
  let loadProfileSpy: ReturnType<typeof vi.fn>;
  let getRegistrationStatusSpy: ReturnType<typeof vi.fn>;
  let loadForProfileSpy: ReturnType<typeof vi.fn>;
  let loadSpy: ReturnType<typeof vi.fn>;
  let navigateSpy: ReturnType<typeof vi.fn>;

  function create(opts: {
    role: string;
    backendRole: string;
    regStatus: OtrRegistrationStatusDto;
    records?: OtrRecords;
    canOtr?: boolean;
    canFn?: (table: string, method?: string) => boolean;
    me?: Record<string, unknown>;
  }) {
    loadProfileSpy = vi.fn();
    getRegistrationStatusSpy = vi.fn((): Observable<OtrRegistrationStatusDto> => of(opts.regStatus));
    loadForProfileSpy = vi.fn(
      (_keys: readonly string[]): Observable<{ form: OtrFormDef; records: OtrRecords }> =>
        of({ form: FORM, records: opts.records ?? {} })
    );
    loadSpy = vi.fn();
    navigateSpy = vi.fn(() => Promise.resolve(true));

    const otr = {
      getRegistrationStatus: getRegistrationStatusSpy,
      loadForProfile: loadForProfileSpy,
      load: loadSpy,
      documentBlob: () => of(new Blob()),
      openDocumentInNewTab: () => of(void 0)
    };

    TestBed.configureTestingModule({
      imports: [ProfilePageComponent],
      providers: [
        { provide: Router, useValue: { navigate: navigateSpy } },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ role: opts.role, subLabel: opts.backendRole }),
<<<<<<< HEAD
            loadProfile: loadProfileSpy,
            profile: signal({
              id: 1,
              SSOID: 'COMPANY1',
              displayName: 'Company 1',
              selectedRole: { id: 1, name: opts.backendRole },
              ...(opts.me ?? {})
            }),
            userDetails: signal(null),
=======
                  loadProfile: () => undefined,
            profile: signal({ id: 1, SSOID: 'COMPANY1', displayName: 'Company 1', selectedRole: { id: 1, name: opts.backendRole }, ...(opts.me ?? {}) }),
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            profileLoading: signal(false),
            sessionRoles: signal({ roles: [], activeRoleId: null })
          }
        },
        {
          provide: PermissionService,
          useValue: {
            hasRole: (r: string | string[]) => (Array.isArray(r) ? r.includes(opts.role) : r === opts.role)
          }
        },
        { provide: TableAccessService, useValue: { can: opts.canFn ?? (() => opts.canOtr ?? true) } },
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

  it('shows OTR Profile Completion card in draft without loading full details until View Details is clicked', () => {
    const comp = create({
      role: 'existing_user',
      backendRole: 'Tp',
      regStatus: {
        isRegistered: false,
        organisation: true,
        authPerson: false,
        bank: true,
        status: 'Draft',
        isDraft: true,
        isSubmissionDue: false,
        completionPercentage: 50
      },
      records: {
        organisation: { id: 1, status: 'Draft', organisationName: 'Skill Org Pvt Ltd' },
        'bank-details': { id: 2, status: 'Draft', bankName: 'SBI' }
      },
      canFn: (table, method = 'GET') => {
        if (table === 'OtrMeRegistrationStatus') return true;
        if (table === 'OtrMeOrganisation') return method === 'GET' || method === 'PUT';
        if (table === 'OtrMeAuthorizedPerson') return false;
        if (table === 'OtrMeBankDetails') return method === 'GET';
        return false;
      },
      me: { mailOfficial: 'tp@example.gov.in' }
    });

    expect(getRegistrationStatusSpy).toHaveBeenCalledTimes(1);
    expect(loadProfileSpy).toHaveBeenCalledTimes(1);
    expect(loadForProfileSpy).not.toHaveBeenCalled();
    expect(loadSpy).not.toHaveBeenCalled();
    expect(comp.mode()).toBe('otr');

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Organization Registration Form');
    expect(el.textContent).toContain('In Draft');
    expect(el.textContent).toContain('50%');
    expect(el.textContent).toContain('Account Details');
    expect(el.textContent).not.toContain('Skill Org Pvt Ltd');

    // Click View Details -> loads ONLY permitted sections inline on /profile
    const viewBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('View Details'));
    expect(viewBtn).toBeTruthy();
    viewBtn!.click();
    fixture.detectChanges();

    expect(loadForProfileSpy).toHaveBeenCalledWith(['organisation', 'bank-details']);
    expect(el.textContent).toContain('Organization Registration Form Full Details');
    expect(el.textContent).toContain('Skill Org Pvt Ltd');
    expect(el.textContent).toContain('SBI');
    // Only Organisation has edit permission; Authorized Person and Bank do not
    expect(el.textContent).toContain('Update Organisation');
    expect(el.textContent).not.toContain('Update Authorized Person');
    expect(el.textContent).not.toContain('Update Bank Details');
  });

  it('shows Submission Due and Submit Registration button when all 3 steps are done but not submitted', () => {
    create({
      role: 'existing_user',
      backendRole: 'Tp',
      regStatus: {
        isRegistered: false,
        organisation: true,
        authPerson: true,
        bank: true,
        status: 'Draft',
        isDraft: true,
        isSubmissionDue: true,
        completionPercentage: 75
      }
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Submission Due');
    expect(el.textContent).toContain('75%');
    const submitBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Submit Registration'));
    expect(submitBtn).toBeTruthy();
    submitBtn!.click();
    expect(navigateSpy).toHaveBeenCalledWith(['/registration'], { queryParams: { step: 4 } });
  });

  it('shows Edit buttons on Submitted OTR only when PUT (Edit) permission is granted and opens /registration in edit mode', () => {
    const comp = create({
      role: 'existing_user',
      backendRole: 'Tp',
      canFn: (table, method) => table === 'OtrMeRegistrationStatus' || table === 'OtrMeOrganisation' || (table === 'OtrMeAuthorizedPerson' && method === 'GET'),
      regStatus: {
        isRegistered: true,
        organisation: true,
        authPerson: true,
        bank: true,
        status: 'Submitted',
        isDraft: false,
        isSubmissionDue: false,
        completionPercentage: 100,
        referenceNo: 'OTR/20261202/00001'
      },
      records: {
        organisation: { id: 1, status: 'Submitted', organisationName: 'Submitted Org', referenceNo: 'OTR/20261202/00001' },
        'authorized-person': { id: 2, status: 'Submitted', firstName: 'Ravi' }
      }
    });

    expect(comp.mode()).toBe('otr');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Submitted');
    expect(el.textContent).toContain('100%');
    expect(el.textContent).toContain('OTR/20261202/00001');

    const editOtrBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Edit Organization Registration Form'));
    expect(editOtrBtn).toBeTruthy();

    const viewBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('View Details'));
    viewBtn!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Submitted Org');
    expect(el.textContent).toContain('Update Organisation');
    expect(el.textContent).not.toContain('Update Authorized Person');
    expect(el.textContent).not.toContain('Update Bank Details');

    const updateOrgBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Update Organisation'));
    updateOrgBtn!.click();
    expect(navigateSpy).toHaveBeenCalledWith(['/registration'], { queryParams: { step: 1, edit: 'true' } });
  });

  it('hides all Edit/Update buttons when Edit (PUT) permission is off even if View (GET) and Add (POST) are on', () => {
    create({
      role: 'existing_user',
      backendRole: 'Tp',
      canFn: (_table, method) => method === 'GET' || method === 'POST',
      regStatus: {
        isRegistered: true,
        organisation: true,
        authPerson: true,
        bank: true,
        status: 'Submitted',
        isDraft: false,
        isSubmissionDue: false,
        completionPercentage: 100,
        referenceNo: 'OTR/20261202/00001'
      },
      records: {
        organisation: { id: 1, status: 'Submitted', organisationName: 'Submitted Org', referenceNo: 'OTR/20261202/00001' }
      }
    });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('Edit Organization Registration Form');

    const viewBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('View Details'));
    viewBtn!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Submitted Org');
    expect(el.textContent).not.toContain('Update Organisation');
    expect(el.textContent).not.toContain('Update Authorized Person');
    expect(el.textContent).not.toContain('Update Bank Details');
  });

  it('offers Start Registration to a new user (default role) who has not started', () => {
    const comp = create({
      role: 'new_user',
      backendRole: 'User',
      regStatus: { isRegistered: false, organisation: false, authPerson: false, bank: false, status: 'NotStarted', completionPercentage: 0 }
    });
    expect(comp.mode()).toBe('otr-start');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Not Started');
    expect(text).toContain('Start Registration');
  });

  it('calls loadProfile (/api/auth/me) for admins and does not call reg-status', () => {
    const comp = create({
      role: 'super_admin',
      backendRole: 'superAdmin',
      regStatus: { isRegistered: false, organisation: false, authPerson: false, bank: false },
      canOtr: true,
      me: { mailOfficial: 'superadmin@example.gov.in', department: 'RSLDC' }
    });
    expect(loadProfileSpy).toHaveBeenCalledTimes(1);
    expect(getRegistrationStatusSpy).not.toHaveBeenCalled();
    expect(comp.mode()).toBe('account');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Account Details');
    expect(text).toContain('superadmin@example.gov.in');
    expect(text).not.toContain('Organization Registration Form');
  });

  it('calls loadProfile (/api/auth/me) for dept_admin without OTR', () => {
    const comp = create({
      role: 'dept_admin',
      backendRole: 'admin',
      regStatus: { isRegistered: false, organisation: false, authPerson: false, bank: false },
      me: { mailOfficial: 'office@example.gov.in', postalAddress: 'Jaipur HQ', designation: 'Scheme OIC', employeeNumber: 'EMP1000' }
    });
    expect(loadProfileSpy).toHaveBeenCalledTimes(1);
    expect(getRegistrationStatusSpy).not.toHaveBeenCalled();
    expect(comp.mode()).toBe('account');
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Account Details');
    expect(text).toContain('KYC Pending');
    expect(text).toContain('office@example.gov.in');
    expect(text).not.toContain('Jaipur HQ');
    expect(text).not.toContain('Scheme OIC');
    expect(text).not.toContain('EMP1000');
  });

  it('calls loadProfile (/api/auth/me) and not reg-status without OtrMeRegistrationStatus permission', () => {
    const comp = create({
      role: 'existing_user',
      backendRole: 'Reviewer',
      regStatus: { isRegistered: true, organisation: true, authPerson: true, bank: true },
      canOtr: false
    });
    expect(loadProfileSpy).toHaveBeenCalledTimes(1);
    expect(getRegistrationStatusSpy).not.toHaveBeenCalled();
    expect(comp.mode()).toBe('account');
  });
});
