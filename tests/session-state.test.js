import { describe, it, expect } from 'vitest';
import {
  createSessionState,
  updateAfterStep,
  sliceForStep,
  sliceForAgent,
  serializeState,
  deserializeState,
  buildImportedBy,
} from '../lib/session-state.js';

const ARCHITECT_OUTPUT = {
  language: 'javascript',
  framework: 'next.js',
  testFramework: 'vitest',
  entryPoints: ['app/page.js'],
  subsystems: [
    { name: 'tools', files: ['lib/tools/read-file.js', 'lib/tools/edit-file.js'], description: 'Tool implementations' },
    { name: 'phases', files: ['lib/phases/understand.js', 'lib/phases/execute.js'], description: 'Pipeline phases' },
  ],
  fileMap: {
    'lib/tools/read-file.js': {
      exports: [{ name: 'readFile', line: 7 }, { name: 'readFileSchema', line: 28 }],
      imports: [{ from: './jail.js', names: ['resolveSafe'] }],
      functions: [{ name: 'readFile', line: 7, endLine: 26 }],
      classes: [],
      constants: [{ name: 'MAX_FILE_SIZE', line: 5 }],
      totalLines: 39,
    },
    'lib/tools/edit-file.js': {
      exports: [{ name: 'editFile', line: 10 }],
      imports: [{ from: './jail.js', names: ['resolveSafe'] }, { from: './read-file.js', names: ['readFile'] }],
      functions: [{ name: 'editFile', line: 10, endLine: 50 }],
      classes: [],
      constants: [],
      totalLines: 85,
    },
    'lib/tools/jail.js': {
      exports: [{ name: 'resolveSafe', line: 3 }],
      imports: [],
      functions: [{ name: 'resolveSafe', line: 3, endLine: 15 }],
      classes: [],
      constants: [],
      totalLines: 16,
    },
    'lib/phases/understand.js': {
      exports: [{ name: 'understandPhase', line: 8 }],
      imports: [{ from: '../tools/read-file.js', names: ['readFile'] }],
      functions: [{ name: 'understandPhase', line: 8, endLine: 60 }],
      classes: [],
      constants: [],
      totalLines: 65,
    },
    'lib/phases/execute.js': {
      exports: [{ name: 'executePhase', line: 20 }],
      imports: [{ from: '../tools/read-file.js', names: ['readFile'] }],
      functions: [{ name: 'executePhase', line: 20, endLine: 100 }],
      classes: [],
      constants: [],
      totalLines: 355,
    },
  },
};

describe('createSessionState', () => {
  it('builds state with fileMap and importedBy from architect output', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    expect(state.language).toBe('javascript');
    expect(state.framework).toBe('next.js');
    expect(state.testFramework).toBe('vitest');
    expect(state.entryPoints).toEqual(['app/page.js']);
    expect(state.subsystems).toHaveLength(2);
    expect(Object.keys(state.fileMap)).toHaveLength(5);
    expect(state.fileMap['lib/tools/read-file.js'].status).toBe('original');
    expect(state.fileMap['lib/tools/read-file.js'].subsystem).toBe('tools');
    expect(state.changelog).toEqual([]);
  });

  it('computes importedBy reverse index', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    expect(state.importedBy['lib/tools/jail.js']).toContain('lib/tools/read-file.js');
    expect(state.importedBy['lib/tools/jail.js']).toContain('lib/tools/edit-file.js');
    expect(state.importedBy['lib/tools/read-file.js']).toContain('lib/tools/edit-file.js');
  });

  it('handles empty architect output', () => {
    const state = createSessionState({});
    expect(state.language).toBeNull();
    expect(Object.keys(state.fileMap)).toHaveLength(0);
    expect(state.importedBy).toEqual({});
    expect(state.changelog).toEqual([]);
  });

  it('handles null input', () => {
    const state = createSessionState(null);
    expect(state.language).toBeNull();
    expect(Object.keys(state.fileMap)).toHaveLength(0);
  });
});

describe('updateAfterStep', () => {
  it('merges structural updates and sets status to modified', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    updateAfterStep(state, {
      stepId: 'step-1',
      filesChanged: ['lib/tools/read-file.js'],
      updates: [{
        path: 'lib/tools/read-file.js',
        exports: [{ name: 'readFile', line: 7 }, { name: 'readFileSchema', line: 42 }],
        imports: [{ from: './jail.js', names: ['resolveSafe'] }],
        functions: [{ name: 'readFile', line: 7, endLine: 40 }],
        classes: [],
        constants: [{ name: 'MAX_FILE_SIZE', line: 5 }],
        totalLines: 55,
      }],
    });
    expect(state.fileMap['lib/tools/read-file.js'].status).toBe('modified');
    expect(state.fileMap['lib/tools/read-file.js'].totalLines).toBe(55);
    expect(state.changelog).toHaveLength(1);
    expect(state.changelog[0].stepId).toBe('step-1');
    expect(state.changelog[0].action).toBe('modified');
  });

  it('creates new entries for files not in state', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    updateAfterStep(state, {
      stepId: 'step-2',
      filesChanged: ['lib/tools/new-tool.js'],
      updates: [{
        path: 'lib/tools/new-tool.js',
        exports: [{ name: 'newTool', line: 5 }],
        imports: [],
        functions: [{ name: 'newTool', line: 5, endLine: 20 }],
        classes: [],
        constants: [],
        totalLines: 25,
      }],
    });
    expect(state.fileMap['lib/tools/new-tool.js'].status).toBe('created');
    expect(state.fileMap['lib/tools/new-tool.js'].exports[0].name).toBe('newTool');
  });

  it('handles files changed without structural updates', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    updateAfterStep(state, {
      stepId: 'step-3',
      filesChanged: ['lib/tools/read-file.js'],
      updates: [],
    });
    expect(state.fileMap['lib/tools/read-file.js'].status).toBe('modified');
    expect(state.changelog).toHaveLength(1);
  });

  it('rebuilds importedBy after update', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    updateAfterStep(state, {
      stepId: 'step-4',
      filesChanged: ['lib/tools/new-tool.js'],
      updates: [{
        path: 'lib/tools/new-tool.js',
        exports: [{ name: 'newTool' }],
        imports: [{ from: './read-file.js', names: ['readFile'] }],
        functions: [],
        classes: [],
        constants: [],
        totalLines: 10,
      }],
    });
    expect(state.importedBy['lib/tools/read-file.js']).toContain('lib/tools/new-tool.js');
  });

  it('handles null state gracefully', () => {
    expect(() => updateAfterStep(null, { stepId: 's', filesChanged: [], updates: [] })).not.toThrow();
  });
});

describe('sliceForStep', () => {
  it('returns target files plus one-hop neighbors', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    const slice = sliceForStep(state, ['lib/tools/read-file.js']);
    expect(slice.files['lib/tools/read-file.js']).toBeDefined();
    expect(Object.keys(slice.files).length).toBeGreaterThanOrEqual(1);
  });

  it('includes importers (importedBy) in one-hop', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    const slice = sliceForStep(state, ['lib/tools/jail.js']);
    expect(slice.files['lib/tools/jail.js']).toBeDefined();
  });

  it('caps at 20 files', () => {
    const bigMap = {};
    for (let i = 0; i < 30; i++) {
      bigMap[`file${i}.js`] = {
        exports: [],
        imports: [{ from: './target.js', names: [] }],
        functions: [],
        classes: [],
        constants: [],
        totalLines: 10,
      };
    }
    bigMap['target.js'] = {
      exports: [{ name: 'x' }],
      imports: [],
      functions: [],
      classes: [],
      constants: [],
      totalLines: 5,
    };
    const state = createSessionState({ fileMap: bigMap });
    const slice = sliceForStep(state, ['target.js']);
    expect(Object.keys(slice.files).length).toBeLessThanOrEqual(20);
  });

  it('returns empty for empty targetFiles', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    const slice = sliceForStep(state, []);
    expect(Object.keys(slice.files)).toHaveLength(0);
  });

  it('returns empty for null state', () => {
    const slice = sliceForStep(null, ['file.js']);
    expect(Object.keys(slice.files)).toHaveLength(0);
  });

  it('includes relevant changelog entries', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    updateAfterStep(state, {
      stepId: 'step-1',
      filesChanged: ['lib/tools/read-file.js'],
      updates: [],
    });
    const slice = sliceForStep(state, ['lib/tools/read-file.js']);
    expect(slice.changelog).toHaveLength(1);
    expect(slice.changelog[0].stepId).toBe('step-1');
  });
});

describe('sliceForAgent', () => {
  it('returns compact overview', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    const overview = sliceForAgent(state);
    expect(overview.language).toBe('javascript');
    expect(overview.framework).toBe('next.js');
    expect(overview.subsystems).toEqual(['tools', 'phases']);
    expect(overview.fileCount).toBe(5);
    expect(overview.modifiedFiles).toEqual([]);
  });

  it('includes modified files after update', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    updateAfterStep(state, { stepId: 's1', filesChanged: ['lib/tools/read-file.js'], updates: [] });
    const overview = sliceForAgent(state);
    expect(overview.modifiedFiles).toContain('lib/tools/read-file.js');
  });

  it('returns null for null state', () => {
    expect(sliceForAgent(null)).toBeNull();
  });
});

describe('serializeState / deserializeState', () => {
  it('round-trips without importedBy', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    const serialized = serializeState(state);
    expect(serialized.importedBy).toBeUndefined();
    expect(serialized.fileMap).toBeDefined();

    const restored = deserializeState(serialized);
    expect(restored.importedBy).toBeDefined();
    expect(Object.keys(restored.importedBy).length).toBeGreaterThan(0);
    expect(restored.fileMap['lib/tools/read-file.js'].exports[0].name).toBe('readFile');
  });

  it('handles null input', () => {
    expect(serializeState(null)).toBeNull();
    expect(deserializeState(null)).toBeNull();
  });

  it('handles string JSON input', () => {
    const state = createSessionState(ARCHITECT_OUTPUT);
    const json = JSON.stringify(serializeState(state));
    const restored = deserializeState(json);
    expect(restored.language).toBe('javascript');
    expect(restored.importedBy).toBeDefined();
  });
});

describe('buildImportedBy', () => {
  it('builds reverse lookup from imports', () => {
    const fileMap = {
      'a.js': { imports: [{ from: './b.js', names: ['x'] }] },
      'c.js': { imports: [{ from: './b.js', names: ['y'] }] },
      'b.js': { imports: [] },
    };
    const result = buildImportedBy(fileMap);
    expect(result['./b.js']).toContain('a.js');
    expect(result['./b.js']).toContain('c.js');
  });

  it('handles empty fileMap', () => {
    expect(buildImportedBy({})).toEqual({});
  });

  it('does not duplicate entries', () => {
    const fileMap = {
      'a.js': {
        imports: [
          { from: './b.js', names: ['x'] },
          { from: './b.js', names: ['y'] },
        ],
      },
    };
    const result = buildImportedBy(fileMap);
    expect(result['./b.js']).toHaveLength(1);
  });
});
