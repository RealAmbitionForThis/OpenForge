'use client';

export function RoundDivider({ round }) {
  return (
    <div style={{
      textAlign: 'center',
      color: '#71717a',
      fontSize: 12,
      padding: '4px 0',
      margin: '4px 0',
      fontFamily: 'monospace',
      maxWidth: 720,
      alignSelf: 'flex-start',
      width: '100%',
    }}>
      — Round {round} —
    </div>
  );
}
