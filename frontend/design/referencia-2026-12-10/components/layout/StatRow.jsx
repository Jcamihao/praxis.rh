import React from 'react';
/** Row of big numbers on black, separated from the title by a #2A2A2D rule. */
export function StatRow({ items = [], style }) {
  return React.createElement('div', { style: { display: 'flex', gap: '16px 40px', flexWrap: 'wrap', borderTop: '1px solid var(--border-inverse)', padding: '18px 0 24px', ...style } },
    items.map((it, i) => React.createElement(it.onClick ? 'button' : 'div', { key: i, onClick: it.onClick, style: { display: 'flex', alignItems: 'baseline', gap: 10, border: 0, background: 'transparent', padding: 0, cursor: it.onClick ? 'pointer' : undefined, color: 'inherit', fontFamily: 'var(--font-text)' } },
      React.createElement('span', { style: { fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 40, lineHeight: 1, letterSpacing: '-0.045em', fontVariantNumeric: 'tabular-nums', color: it.accent ? 'var(--praxis-sky)' : 'var(--praxis-white)' } }, it.value),
      React.createElement('span', { style: { fontSize: 15, fontWeight: 500, color: 'var(--ink-text-2)' } }, it.label))));
}
