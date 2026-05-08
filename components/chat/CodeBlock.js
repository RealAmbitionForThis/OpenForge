'use client';

import { useEffect, useState } from 'react';

let highlighterPromise = null;

async function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = import('shiki').then((shiki) => shiki.createHighlighter({
      themes: ['vitesse-dark'],
      langs: ['javascript', 'typescript', 'jsx', 'tsx', 'json', 'yaml', 'bash', 'shell', 'python', 'css', 'html'],
    }));
  }
  return highlighterPromise;
}

export function CodeBlock({ code, lang = 'javascript' }) {
  const [html, setHtml] = useState('');

  useEffect(() => {
    let cancelled = false;
    getHighlighter().then((hl) => {
      if (cancelled) return;
      try {
        const out = hl.codeToHtml(code, { lang, theme: 'vitesse-dark' });
        setHtml(out);
      } catch {
        setHtml(`<pre style="color:#e4e4e7;background:transparent;padding:8px;"><code>${escapeHtml(code)}</code></pre>`);
      }
    });
    return () => { cancelled = true; };
  }, [code, lang]);

  if (!html) {
    return <pre style={{ background: '#0a0a0f', color: '#e4e4e7', padding: 8, borderRadius: 4, fontSize: 12, overflow: 'auto' }}>{code}</pre>;
  }
  return <div style={{ borderRadius: 4, overflow: 'auto', fontSize: 12 }} dangerouslySetInnerHTML={{ __html: html }} />;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
