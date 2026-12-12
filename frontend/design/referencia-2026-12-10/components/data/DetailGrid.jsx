import React from 'react';
/** Label/value grid. Empty values show "Ainda não preenchido" in gray. */
export function DetailGrid({ items = [], min = 160, empty = 'Ainda não preenchido', style }) {
  return React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(' + min + 'px, 1fr))', gap: '18px 24px', ...style } },
    items.map((it, i) => React.createElement('div', { key: i, style: { display: 'flex', flexDirection: 'column', gap: 4, gridColumn: it.full ? '1 / -1' : 'auto' } },
      React.createElement('span', { style: { fontSize: 12, color: 'var(--text-2)' } }, it.label),
      React.createElement('span', { style: { fontSize: 15, fontWeight: it.value ? 500 : 400, color: it.value ? 'var(--praxis-black)' : 'var(--gray-500)', fontVariantNumeric: 'tabular-nums' } }, it.value || empty))));
}
