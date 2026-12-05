import React from 'react';
/** Text filters on black with a 3px sky bar on top of the active item. */
export function FilterTabs({ items = [], active, onChange, label = 'Filtrar', style }) {
  return React.createElement('div', { role: 'tablist', 'aria-label': label, style: { display: 'flex', gap: 28, overflowX: 'auto', scrollbarWidth: 'none', borderTop: '1px solid var(--border-inverse)', ...style } },
    items.map(it => { const on = it.key === active;
      return React.createElement('button', { key: it.key, role: 'tab', 'aria-selected': on, onClick: () => onChange && onChange(it.key),
        style: { flex: 'none', cursor: 'pointer', border: 0, background: 'transparent', padding: '16px 0 18px', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 19, letterSpacing: '-0.02em', whiteSpace: 'nowrap',
          color: on ? 'var(--praxis-white)' : 'var(--gray-500)', boxShadow: 'inset 0 3px 0 ' + (on ? 'var(--praxis-sky)' : 'transparent'), display: 'flex', gap: 6, alignItems: 'baseline' } },
        it.label, it.count != null ? React.createElement('span', { style: { fontFamily: 'var(--font-text)', fontSize: 13, fontWeight: 500 } }, it.count) : null); }));
}
