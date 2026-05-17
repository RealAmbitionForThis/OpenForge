'use client';

import { useMemo, useState } from 'react';
import { Markdown } from './Markdown.js';
import { CodeBlock } from './CodeBlock.js';
import { FindingCard } from './FindingCard.js';

// Schemas that we know produce JSON output (from agent template `schema:`).
const JSON_SCHEMAS = new Set(['findings', 'system-map', 'plan', 'any']);

export function isJsonSchema(schema) {
  return typeof schema === 'string' && JSON_SCHEMAS.has(schema);
}

export function looksLikeJson(text) {
  if (!text) return false;
  return /^\s*[\{\[]/.test(text);
}

// Walk a string starting at the first { or [ and return the balanced JSON
// substring plus any prose before/after. Respects string literals and \" escapes.
// Returns { pre, json, post } where json may be null if no balanced block found.
export function extractJsonBlock(text) {
  if (!text) return { pre: '', json: null, post: '' };
  const startMatch = text.match(/[\{\[]/);
  if (!startMatch) return { pre: text, json: null, post: '' };
  const start = startMatch.index;
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') { inString = true; continue; }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) {
        return {
          pre: text.slice(0, start),
          json: text.slice(start, i + 1),
          post: text.slice(i + 1),
        };
      }
    }
  }
  return { pre: text.slice(0, start), json: null, post: text.slice(start) };
}

export function StreamedJsonView({ content, schema, status }) {
  const isStreaming = status === 'streaming';
  const parsed = useMemo(() => {
    if (isStreaming) return null;
    if (!content) return { kind: 'empty' };
    const { pre, json, post } = extractJsonBlock(content);
    if (!json) return { kind: 'raw', text: content };
    try {
      const value = JSON.parse(json);
      return { kind: 'parsed', value, pre, post };
    } catch {
      return { kind: 'raw', text: content };
    }
  }, [content, isStreaming]);

  if (isStreaming) {
    return <JsonStreamingPlaceholder content={content} />;
  }

  if (!parsed || parsed.kind === 'empty') return null;
  if (parsed.kind === 'raw') {
    return <Markdown>{parsed.text}</Markdown>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {parsed.pre && parsed.pre.trim() && (
        <Markdown>{parsed.pre}</Markdown>
      )}
      <ParsedJsonRender value={parsed.value} schema={schema} />
      {parsed.post && parsed.post.trim() && (
        <Markdown>{parsed.post}</Markdown>
      )}
    </div>
  );
}

function ParsedJsonRender({ value, schema }) {
  const findings = pickFindings(value, schema);
  if (findings) return <FindingsList findings={findings} />;
  const steps = pickSteps(value, schema);
  if (steps) return <PlanStepsList steps={steps} />;
  return <GenericJsonView value={value} />;
}

function pickFindings(value, schema) {
  if (schema === 'findings') {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.findings)) return value.findings;
  }
  if (Array.isArray(value?.findings) && value.findings.length > 0 && hasFindingShape(value.findings[0])) {
    return value.findings;
  }
  if (Array.isArray(value) && value.length > 0 && hasFindingShape(value[0])) return value;
  return null;
}

function hasFindingShape(item) {
  return item && typeof item === 'object' && ('severity' in item || ('title' in item && 'description' in item));
}

function pickSteps(value, schema) {
  if (schema === 'plan') {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.steps)) return value.steps;
  }
  if (Array.isArray(value?.steps) && value.steps.length > 0 && hasStepShape(value.steps[0])) {
    return value.steps;
  }
  return null;
}

function hasStepShape(item) {
  return item && typeof item === 'object' && ('description' in item || 'files' in item);
}

function FindingsList({ findings }) {
  if (!findings.length) {
    return <div style={{ color: '#71717a', fontSize: 12 }}>No findings.</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {findings.map((f, i) => (
        <FindingCard
          key={f.id || `${f.severity || 'finding'}-${i}`}
          severity={f.severity}
          title={f.title}
          description={f.description}
          fix={f.fix}
          evidence={f.evidence}
          location={f.location}
          foundBy={f.foundBy}
        />
      ))}
    </div>
  );
}

function PlanStepsList({ steps }) {
  if (!steps.length) {
    return <div style={{ color: '#71717a', fontSize: 12 }}>No steps.</div>;
  }
  return (
    <ol style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 22, margin: 0 }}>
      {steps.map((s, i) => (
        <li key={s.id || i} style={{ color: '#e4e4e7', fontSize: 13, lineHeight: 1.5 }}>
          <div>{s.description || s.title || `Step ${i + 1}`}</div>
          {Array.isArray(s.files) && s.files.length > 0 && (
            <div style={{ marginTop: 4, color: '#71717a', fontSize: 11, fontFamily: 'monospace' }}>
              {s.files.join(', ')}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

function GenericJsonView({ value }) {
  const [open, setOpen] = useState(false);
  const pretty = useMemo(() => JSON.stringify(value, null, 2), [value]);
  const summary = Array.isArray(value)
    ? `Array · ${value.length} item${value.length === 1 ? '' : 's'}`
    : `Object · ${Object.keys(value || {}).length} key${Object.keys(value || {}).length === 1 ? '' : 's'}`;
  return (
    <div style={{ background: '#0a0a0f', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 6 }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          background: 'transparent',
          border: 'none',
          color: '#a1a1aa',
          fontSize: 12,
          padding: '6px 10px',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          width: '100%',
          textAlign: 'left',
          fontFamily: 'monospace',
        }}
      >
        <span>{open ? '▼' : '▶'}</span>
        <span>{summary}</span>
      </button>
      {open && (
        <div style={{ padding: 8, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <CodeBlock code={pretty} lang="json" />
        </div>
      )}
    </div>
  );
}

function JsonStreamingPlaceholder({ content }) {
  const tail = (content || '').slice(-100);
  const len = (content || '').length;
  return (
    <div style={{
      background: 'rgba(99,102,241,0.06)',
      border: '1px dashed rgba(99,102,241,0.3)',
      borderRadius: 6,
      padding: '10px 12px',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: '#a5b4fc',
          animation: 'forge-blink 1.2s ease-in-out infinite',
        }} />
        <span style={{ color: '#a5b4fc', fontSize: 12, fontWeight: 600, letterSpacing: '0.02em' }}>
          Building response…
        </span>
        <span style={{ marginLeft: 'auto', color: '#71717a', fontSize: 11, fontFamily: 'monospace' }}>
          {len} char{len === 1 ? '' : 's'}
        </span>
      </div>
      {tail && (
        <pre style={{
          margin: 0,
          padding: '6px 8px',
          background: 'rgba(0,0,0,0.25)',
          borderRadius: 4,
          color: '#71717a',
          fontSize: 11,
          fontFamily: 'monospace',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          overflow: 'hidden',
          maxHeight: 60,
        }}>{tail}</pre>
      )}
    </div>
  );
}
