import { describe, it, expect } from 'vitest';
import { buildHashRoute, parseHashRoute } from '../router/hashRouter';

describe('hashRouter', () => {
  it('parses root and workspace routes', () => {
    expect(parseHashRoute('')).toEqual({ name: 'landing' });
    expect(parseHashRoute('#/')).toEqual({ name: 'landing' });
    expect(parseHashRoute('#/workspace')).toEqual({ name: 'workspace' });
  });

  it('parses deep project stage and develop section routes', () => {
    expect(parseHashRoute('#/projects/proj-the-lighthouse/board')).toEqual({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'board',
    });

    expect(parseHashRoute('#/projects/proj-the-lighthouse/develop/style-guide')).toEqual({
      name: 'project',
      projectId: 'proj-the-lighthouse',
      stage: 'develop',
      developSection: 'style-guide',
    });
  });

  it('builds consistent deep-linkable hashes', () => {
    expect(buildHashRoute({ name: 'workspace' })).toBe('#/workspace');
    expect(buildHashRoute({ name: 'demo-assets' })).toBe('#/demo-assets');
    expect(parseHashRoute('#/demo-assets')).toEqual({ name: 'demo-assets' });
    expect(
      buildHashRoute({
        name: 'project',
        projectId: 'proj-the-lighthouse',
        stage: 'develop',
        developSection: 'characters',
      })
    ).toBe('#/projects/proj-the-lighthouse/develop/characters');
  });
});
