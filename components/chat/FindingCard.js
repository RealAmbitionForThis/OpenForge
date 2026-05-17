'use client';

export const SEVERITY_COLOR = {
  critical: '#ef4444',
  important: '#f97316',
  minor: '#eab308',
  nit: '#71717a',
};

export function FindingCard({ severity, title, description, fix, evidence, location, foundBy }) {
  const color = SEVERITY_COLOR[severity] || '#71717a';
  return (
    <div style={{
      background: '#141420',
      border: '1px solid rgba(255,255,255,0.08)',
      borderLeft: `3px solid ${color}`,
      borderRadius: 6,
      padding: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
        <span style={{
          background: color,
          color: '#0a0a0f',
          padding: '2px 8px',
          borderRadius: 4,
          fontSize: 10,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}>{severity || 'finding'}</span>
        {title && <span style={{ color: '#e4e4e7', fontSize: 14 }}>{title}</span>}
        {location && (
          <span style={{ marginLeft: 'auto', color: '#71717a', fontSize: 11, fontFamily: 'monospace' }}>{location}</span>
        )}
      </div>
      {description && (
        <div style={{ color: '#a1a1aa', fontSize: 13, lineHeight: 1.5 }}>{description}</div>
      )}
      {evidence && (
        <pre style={{
          marginTop: 8,
          padding: 10,
          background: 'rgba(255,255,255,0.03)',
          borderRadius: 4,
          color: '#e4e4e7',
          fontSize: 12,
          overflow: 'auto',
          whiteSpace: 'pre-wrap',
        }}>{evidence}</pre>
      )}
      {fix && (
        <div style={{ marginTop: 8, color: '#a1a1aa', fontSize: 12 }}>
          <strong style={{ color: '#22c55e' }}>fix: </strong>{fix}
        </div>
      )}
      {foundBy && (
        <div style={{ marginTop: 6, color: '#52525b', fontSize: 10, fontFamily: 'monospace' }}>
          found by {foundBy}
        </div>
      )}
    </div>
  );
}
