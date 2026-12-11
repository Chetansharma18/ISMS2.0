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

  it('only matches whole path segments and never touches sign-in calls', () => {
    const tables = [table('News', '/api/bulletins'), table('Users', '/api/people')];
    expect(rebaseOnPermittedEndpoint('/newsletter', tables)).toBe('/newsletter');
    expect(rebaseOnPermittedEndpoint('/news/7', tables)).toBe('/bulletins/7');
    expect(rebaseOnPermittedEndpoint('/auth/me', tables)).toBe('/auth/me');
  });
});
