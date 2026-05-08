import Link from 'next/link';

export default function NotFound() {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, color: '#a1a1aa' }}>
      <h1 style={{ color: '#e4e4e7', fontSize: 24, margin: 0 }}>404</h1>
      <p style={{ fontSize: 13 }}>That route doesn&apos;t exist.</p>
      <Link href="/" style={{ color: '#6366f1' }}>Back to chat</Link>
    </div>
  );
}
