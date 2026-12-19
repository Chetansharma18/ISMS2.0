import { describe, expect, it } from 'vitest';
import {
  blocksOf,
  detailToRow,
  districtsOf,
  emptyOicForm,
  locationText,
  oicFormErrors,
  oicFormFrom,
  toDepartmentUserDetail,
  toDepartmentUserRow,
  toOicFormOptions,
  toOicRequest,
  lookupAction,
  ssoView,
  toCreateRequest,
  toUserLookup,
  upsertOic
} from './department-user.util';

describe('department user: Rajasthan SSO details of a new user', () => {
  it('shows the SSO details (view only) and allows the add', () => {
    const u = toUserLookup({
      exists: false, ssoid: 'NEW.ONE', ssoStatus: 'Found', ssoMessage: 'Details fetched from Rajasthan SSO.', canAdd: true,
      ssoProfile: { ssoid: 'NEW.ONE', name: 'Officer 1', designation: 'Scheme OIC', officialEmail: 'o1@example.org', city: 'Jaipur' }
    });
    expect(ssoView(u)).toBe('details');
    expect(u.ssoProfile?.name).toBe('Officer 1');
    expect(lookupAction(u)).toBe('add-pending');
  });

  it('still allows the add when SSO has no such SSO ID', () => {
    const u = toUserLookup({ exists: false, ssoid: 'TYPO.ONE', ssoStatus: 'NotFound', ssoMessage: 'No account.', canAdd: true });
    expect(ssoView(u)).toBe('not-found');
    expect(lookupAction(u)).toBe('add-pending');
  });

  it('warns but still allows the add when SSO could not be asked', () => {
    for (const ssoStatus of ['SessionExpired', 'NoSession', 'Unavailable', 'NotConfigured']) {
      const u = toUserLookup({ exists: false, ssoid: 'NEW.ONE', ssoStatus, ssoMessage: 'x', canAdd: true });
      expect(ssoView(u)).toBe('warning');
      expect(lookupAction(u)).toBe('add-pending');
    }
  });

  it('does not show an SSO block for a person already in ISMS', () => {
    expect(ssoView(toUserLookup({ exists: true, userId: 5, ssoid: 'A.B' }))).toBeNull();
  });
});

describe('department user: add by SSO ID', () => {
  const roles = [{ id: 1001, name: 'admin' }];

  it('reads a person who has not signed in yet and needs a role to be added', () => {
    const u = toUserLookup({ exists: false, userId: null, ssoid: 'NEW.ONE', roles: [], departmentUserId: null, assignableRoles: roles });
    expect(u.exists).toBe(false);
    expect(lookupAction(u)).toBe('add-pending');
    expect(u.assignableRoles).toEqual(roles);
    expect(toCreateRequest(u, '')).toEqual({ error: expect.any(String) });
    expect(toCreateRequest(u, '1001')).toEqual({ ssoId: 'NEW.ONE', roleId: 1001, isActive: true });
  });

  it('adds a person already in ISMS with or without a role', () => {
    const u = toUserLookup({ exists: true, userId: 1005, ssoid: 'OFFICER.ONE', name: 'Officer 1', roles: ['User'], departmentUserId: null });
    expect(lookupAction(u)).toBe('add-existing');
    expect(toCreateRequest(u, '')).toEqual({ ssoId: 'OFFICER.ONE', roleId: null, isActive: true });
  });

  it('opens an already added person, also a pending one', () => {
    const u = toUserLookup({
      exists: false, ssoid: 'NEW.ONE', departmentUserId: 4, departmentUserActive: false, departmentUserStatus: 'Pending',
      departmentUserRole: { id: 1001, name: 'admin' }
    });
    expect(lookupAction(u)).toBe('open');
    expect(u.departmentUserStatus).toBe('Pending');
    expect(u.departmentUserRole).toEqual({ id: 1001, name: 'admin' });
  });

  it('marks a record without a portal user as pending', () => {
    expect(toDepartmentUserRow({ id: 2, userId: null, ssoid: 'NEW.ONE', isActive: false, role: { id: 1001, name: 'admin' } }, 0).status).toBe('Pending');
    expect(toDepartmentUserDetail({ id: 2, userId: 1005, isActive: false }).status).toBe('Inactive');
    expect(toDepartmentUserDetail({ id: 2, userId: 1005, status: 'Active' }).status).toBe('Active');
  });
});

const OIC = {
  id: 7, departmentUserId: 3, designation: { id: 1, name: 'Scheme OIC' }, oicName: 'Officer 1', officeMobile: '9876543210',
  officeEmail: 'o1@example.org', office: 'Office 1', scheme: { id: 2, name: 'Scheme 1' }, state: { id: 1, name: 'Rajasthan' },
  district: { id: 5, name: 'Jaipur' }, block: { id: 9, name: 'Sanganer' }, isActive: true, createdAt: '2026-12-01T10:00:00',
  updatedAt: null, createdBy: { id: 1000, name: 'Admin' }, lastModifiedBy: null
};

const OPTIONS = toOicFormOptions({
  designations: [{ id: 1, name: 'Scheme OIC' }],
  schemes: [{ id: 2, name: 'Scheme 1' }],
  states: [{ id: 1, name: 'Rajasthan' }, { id: 2, name: 'Gujarat' }],
  districts: [{ id: 5, name: 'Jaipur', stateId: 1 }, { id: 6, name: 'Surat', stateId: 2 }],
  blocks: [{ id: 9, name: 'Sanganer', districtId: 5 }]
});

describe('department user util', () => {
  it('reads the SSO lookup (backend camelCase "ssoid")', () => {
    const u = toUserLookup({ userId: 1001, ssoid: 'OFFICER.ONE', name: 'Officer One', email: null, roles: ['User'], departmentUserId: null });
    expect(u).toMatchObject({ userId: 1001, ssoId: 'OFFICER.ONE', email: '', roles: ['User'], departmentUserId: null });
  });

  it('reads a list row with its schemes and districts as { id, name }', () => {
    const row = toDepartmentUserRow({ id: 3, userId: 1001, ssoid: 'OFFICER.ONE', schemes: [{ id: 2, name: 'Scheme 1' }], districts: [], oicCount: 2, activeOicCount: 1, isActive: true }, 4);
    expect(row).toMatchObject({ sNo: 5, id: 3, ssoId: 'OFFICER.ONE', oicCount: 2, activeOicCount: 1, schemes: [{ id: 2, name: 'Scheme 1' }] });
  });

  it('reads a detail and turns it into the list row', () => {
    const d = toDepartmentUserDetail({ id: 3, userId: 1001, ssoid: 'OFFICER.ONE', name: 'Officer One', isActive: true, oicDetails: [OIC, { ...OIC, id: 8, isActive: false, district: { id: 6, name: 'Surat' } }] });
    expect(d.oicDetails).toHaveLength(2);
    expect(d.oicDetails[0].lastModifiedBy).toEqual({ id: 1000, name: 'Admin' });
    expect(detailToRow(d, 1)).toMatchObject({ oicCount: 2, activeOicCount: 1, districts: [{ id: 5, name: 'Jaipur' }] });
  });

  it('filters districts by state and blocks by district', () => {
    expect(districtsOf(OPTIONS, '2').map(d => d.name)).toEqual(['Surat']);
    expect(districtsOf(OPTIONS, '').length).toBe(2);
    expect(blocksOf(OPTIONS, '5').map(b => b.name)).toEqual(['Sanganer']);
    expect(blocksOf(OPTIONS, '')).toEqual([]);
  });

  it('only asks what the officer is in charge of', () => {
    expect(Object.keys(oicFormErrors(emptyOicForm()))).toEqual(['schemeId']);
    expect(oicFormErrors({ ...emptyOicForm(), districtId: '5' })).toEqual({});
    expect(oicFormErrors({ ...emptyOicForm(), schemeId: '2' })).toEqual({});
  });
  it('round-trips a mapping through the form into the request', () => {
    const o = toDepartmentUserDetail({ oicDetails: [OIC] }).oicDetails[0];
    const values = oicFormFrom(o);
    expect(values).toEqual({ schemeId: '2', stateId: '1', districtId: '5', blockId: '9', isActive: true });
    // The officer's own details are not sent: the backend keeps what is saved.
    expect(toOicRequest(values)).toEqual({ schemeId: 2, stateId: 1, districtId: 5, blockId: 9, isActive: true });
    expect(locationText(o)).toBe('Jaipur / Sanganer');
    expect(locationText({ ...o, block: null, district: null })).toBe('Rajasthan');
  });

  it('replaces a saved mapping or adds a new one first', () => {
    const list = toDepartmentUserDetail({ oicDetails: [OIC] }).oicDetails;
    expect(upsertOic(list, { ...list[0], oicName: 'Renamed' })[0].oicName).toBe('Renamed');
    expect(upsertOic(list, { ...list[0], id: 99 }).map(o => o.id)).toEqual([99, 7]);
  });
});

describe('department user row: audit actors', () => {
  it('keeps the Created By / Updated By SSO IDs the backend sends to Audit Log readers', () => {
    const row = toDepartmentUserRow({ id: 5, ssoid: 'X', createdBySsoId: 'ADMIN', lastModifiedBySsoId: 'PRIYA.MATHUR' }, 0);
    expect(row.createdBySsoId).toBe('ADMIN');
    expect(row.lastModifiedBySsoId).toBe('PRIYA.MATHUR');
    const plain = toDepartmentUserRow({ id: 6, ssoid: 'Y' }, 0);
    expect('createdBySsoId' in plain).toBe(false);
  });
});
