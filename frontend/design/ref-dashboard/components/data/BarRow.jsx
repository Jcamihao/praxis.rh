import React from 'react';
import { StatusDot } from '../feedback/StatusPill.jsx';
/** Horizontal bar with text legend and value. diverging=true draws from a center line (balances). */
export function BarRow({ label, shape, value, max = 100, display, diverging, style }) {
  const pct = Math.min(100, Math.abs(value) / max * 100);
  const neg = value < 0;
  const track = diverging
    ? React.createElement('div', { style: { position: 'relative', height: 12 } },
        React.createElement('i', { style: { position: 'absolute', left: '50%', top: -7, bottom: -7, width: 1.5, background: 'var(--praxis-black)' } }),
        React.createElement('i', { style: { position: 'absolute', top: 0, bottom: 0, left: neg ? (50 - pct / 2) + '%' : '50%', width: pct / 2 + '%', background: neg ? 'var(--praxis-sky)' : 'var(--praxis-black)', borderRadius: 999 } }))
    : React.createElement('div', { style: { height: 16, borderRadius: 999, background: '#E6E6E2', overflow: 'hidden' } }, React.createElement('i', { style: { display: 'block', height: '100%', width: pct + '%', background: 'var(--praxis-black)', borderRadius: 999 } }));
  return React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(110px, 190px) minmax(0, 1fr) 48px', gap: 14, alignItems: 'center', padding: '10px 0', borderTop: '1px solid var(--border-divider)', ...style } },
    React.createElement('span', { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, shape ? React.createElement(StatusDot, { shape }) : null, label),
    track,
    React.createElement('span', { style: { textAlign: 'right', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, fontVariantNumeric: 'tabular-nums' } }, display != null ? display : value));
}
