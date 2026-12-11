import { describe, expect, it } from 'vitest';
import type { PermittedTable } from './permitted-tables.model';
import { rebaseOnPermittedEndpoint } from './table-endpoint.util';

const table = (tableName: string, apiEndpoint?: string): PermittedTable =>
  ({ tableName, methods: ['GET'], apiEndpoint } as unknown as PermittedTable);

describe('rebaseOnPermittedEndpoint', () => {
  it('replaces the configured base with the table endpoint from the permissions response', () => {
    const tables = [table('MasterSectors', '/api/v2/sectors')];
    expect(rebaseOnPermittedEndpoint('/master/sectors', tables)).toBe('/v2/sectors');
    expect(rebaseOnPermittedEndpoint('/master/sectors/5', tables)).toBe('/v2/sectors/5');
    expect(rebaseOnPermittedEndpoint('/master/sectors/5/status', tables)).toBe('/v2/sectors/5/status');
  });

  it('uses the longest matching base', () => {
    const tables = [table('EoiResponses', '/api/eoi/responses'), table('EoiResultsPublish', '/api/eoi/results/publish')];
    expect(rebaseOnPermittedEndpoint('/eoi/responses/notices/publish/3', tables)).toBe('/eoi/results/publish/3');
    expect(rebaseOnPermittedEndpoint('/eoi/responses/notices/3', tables)).toBe('/eoi/responses/notices/3');
  });

  it('keeps the configured path when the table or its endpoint is missing or invalid', () => {
    expect(rebaseOnPermittedEndpoint('/master/sectors', [])).toBe('/master/sectors');
    expect(rebaseOnPermittedEndpoint('/master/sectors', [table('MasterSectors')])).toBe('/master/sectors');
    expect(rebaseOnPermittedEndpoint('/master/sectors', [table('MasterSectors', 'https://evil.test/api/x')])).toBe('/master/sectors');
  });

  it('sends RolePermissions calls to its own endpoint, not the Roles one', () => {
    const tables = [table('Roles', '/api/v2/roles'), table('RolePermissions', '/api/access/role-grants')];
    expect(rebaseOnPermittedEndpoint('/roles/permissions?roleId=5', tables)).toBe('/access/role-grants?roleId=5');
    expect(rebaseOnPermittedEndpoint('/roles/permissions/9/status', tables)).toBe('/access/role-grants/9/status');
    // The role itself still follows the Roles table.
    expect(rebaseOnPermittedEndpoint('/roles/5', tables)).toBe('/v2/roles/5');
  });

  it('builds a role\'s users on the UserRoles endpoint (/roles/{id}/users)', () => {
    const tables = [table('Roles', '/api/roles'), table('UserRoles', '/api/access/members')];
    expect(rebaseOnPermittedEndpoint('/roles/5/users', tables)).toBe('/access/5/members');
    expect(rebaseOnPermittedEndpoint('/roles/5/users/a%40b.in', tables)).toBe('/access/5/members/a%40b.in');
    expect(rebaseOnPermittedEndpoint('/roles/5/users', [table('UserRoles', '/api/roles/users')])).toBe('/roles/5/users');
  });

  it('only matches whole path segments and never touches sign-in calls', () => {
    const tables = [table('News', '/api/bulletins'), table('Users', '/api/people')];
    expect(rebaseOnPermittedEndpoint('/newsletter', tables)).toBe('/newsletter');
    expect(rebaseOnPermittedEndpoint('/news/7', tables)).toBe('/bulletins/7');
    expect(rebaseOnPermittedEndpoint('/auth/me', tables)).toBe('/auth/me');
  });
});
