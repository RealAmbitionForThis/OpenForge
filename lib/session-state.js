const FILE_ENTRY_DEFAULTS = {
  exports: [],
  imports: [],
  functions: [],
  classes: [],
  constants: [],
  totalLines: null,
};

const MAX_SLICE_FILES = 20;

export function createSessionState(architectOutput) {
  const {
    language, framework, testFramework, entryPoints,
    subsystems, fileMap: rawFileMap,
  } = architectOutput || {};

  const fileMap = {};
  if (rawFileMap && typeof rawFileMap === 'object') {
    for (const [path, entry] of Object.entries(rawFileMap)) {
      fileMap[path] = normalizeEntry(entry, subsystems, path);
    }
  }

  const state = {
    language: language || null,
    framework: framework || null,
    testFramework: testFramework || null,
    entryPoints: Array.isArray(entryPoints) ? entryPoints : [],
    subsystems: Array.isArray(subsystems) ? subsystems : [],
    fileMap,
    importedBy: buildImportedBy(fileMap),
    changelog: [],
  };
  return state;
}

export function updateAfterStep(state, { stepId, filesChanged, updates }) {
  if (!state || !state.fileMap) return;

  const updateMap = {};
  if (Array.isArray(updates)) {
    for (const u of updates) {
      if (u && u.path) updateMap[u.path] = u;
    }
  }

  for (const filePath of filesChanged || []) {
    const existing = state.fileMap[filePath];
    const update = updateMap[filePath];

    if (update) {
      state.fileMap[filePath] = {
        ...FILE_ENTRY_DEFAULTS,
        ...(existing || {}),
        exports: update.exports || existing?.exports || [],
        imports: update.imports || existing?.imports || [],
        functions: update.functions || existing?.functions || [],
        classes: update.classes || existing?.classes || [],
        constants: update.constants || existing?.constants || [],
        totalLines: update.totalLines ?? existing?.totalLines ?? null,
        status: existing ? 'modified' : 'created',
      };
    } else if (existing) {
      state.fileMap[filePath] = { ...existing, status: 'modified' };
    } else {
      state.fileMap[filePath] = {
        ...FILE_ENTRY_DEFAULTS,
        status: 'created',
      };
    }

    const action = existing ? 'modified' : 'created';
    const summary = update
      ? `${action}: ${(update.exports || []).map(e => e.name).join(', ') || 'no exports'}`
      : action;
    state.changelog.push({ stepId, file: filePath, action, summary });
  }

  state.importedBy = buildImportedBy(state.fileMap);
}

export function sliceForStep(state, targetFiles) {
  if (!state?.fileMap || !Array.isArray(targetFiles) || targetFiles.length === 0) {
    return { files: {}, changelog: [] };
  }

  const included = new Set();
  for (const f of targetFiles) {
    if (state.fileMap[f]) included.add(f);
  }

  for (const f of targetFiles) {
    const entry = state.fileMap[f];
    if (!entry) continue;

    for (const imp of entry.imports || []) {
      const resolved = resolveImportPath(imp.from, f, state.fileMap);
      if (resolved && state.fileMap[resolved]) included.add(resolved);
    }

    const importers = state.importedBy[f] || [];
    for (const imp of importers) {
      if (state.fileMap[imp]) included.add(imp);
    }
  }

  const all = [...included];
  const capped = all.slice(0, MAX_SLICE_FILES);

  const files = {};
  for (const f of capped) {
    files[f] = state.fileMap[f];
  }

  const targetSet = new Set(targetFiles);
  const relevantChangelog = state.changelog.filter(
    (c) => targetSet.has(c.file) || included.has(c.file),
  );

  return { files, changelog: relevantChangelog };
}

export function sliceForAgent(state) {
  if (!state) return null;

  const modifiedFiles = Object.entries(state.fileMap || {})
    .filter(([, e]) => e.status === 'modified' || e.status === 'created')
    .map(([path]) => path);

  return {
    language: state.language,
    framework: state.framework,
    subsystems: (state.subsystems || []).map((s) => s.name),
    fileCount: Object.keys(state.fileMap || {}).length,
    modifiedFiles,
  };
}

export function serializeState(state) {
  if (!state) return null;
  const { importedBy: _, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}

export function deserializeState(json) {
  if (!json) return null;
  const state = typeof json === 'string' ? JSON.parse(json) : { ...json };
  state.importedBy = buildImportedBy(state.fileMap || {});
  if (!state.changelog) state.changelog = [];
  return state;
}

export function buildImportedBy(fileMap) {
  const result = {};
  for (const [filePath, entry] of Object.entries(fileMap || {})) {
    for (const imp of entry.imports || []) {
      const resolved = resolveImportPath(imp.from, filePath, fileMap);
      const key = resolved || imp.from;
      if (!result[key]) result[key] = [];
      if (!result[key].includes(filePath)) result[key].push(filePath);
    }
  }
  return result;
}

function normalizeEntry(entry, subsystems, filePath) {
  const normalized = { ...FILE_ENTRY_DEFAULTS, ...entry, status: 'original' };
  if (!normalized.subsystem && Array.isArray(subsystems)) {
    for (const sub of subsystems) {
      if (Array.isArray(sub.files) && sub.files.includes(filePath)) {
        normalized.subsystem = sub.name;
        break;
      }
    }
  }
  return normalized;
}

function resolveImportPath(importFrom, currentFile, fileMap) {
  if (!importFrom || !currentFile) return null;
  if (fileMap[importFrom]) return importFrom;

  if (importFrom.startsWith('.')) {
    const dir = currentFile.replace(/[/\\][^/\\]*$/, '');
    let resolved = dir + '/' + importFrom.replace(/^\.\//, '');
    resolved = resolved.replace(/\\/g, '/').replace(/\/\.\//g, '/');

    const parts = resolved.split('/');
    const out = [];
    for (const p of parts) {
      if (p === '..') out.pop();
      else if (p !== '.') out.push(p);
    }
    resolved = out.join('/');

    if (fileMap[resolved]) return resolved;
    for (const ext of ['.js', '.ts', '.jsx', '.tsx']) {
      if (fileMap[resolved + ext]) return resolved + ext;
    }
    if (fileMap[resolved + '/index.js']) return resolved + '/index.js';
    if (fileMap[resolved + '/index.ts']) return resolved + '/index.ts';
  }

  return null;
}
