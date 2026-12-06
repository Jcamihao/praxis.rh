import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Mobile bottom bar, 4 tabs. Active = black + 5px sky dot below. */
export function BottomTabs({ items = [], active, onChange, style }) {
  return React.createElement('nav', { 'aria-label': 'Principal', style: { background: 'var(--praxis-white)', borderTop: '1px solid #E2E2DE', display: 'grid', gridTemplateColumns: 'repeat(' + Math.max(items.length, 1) + ', 1fr)', padding: '6px 8px 24px', ...style } },
    items.map(it => { const on = it.key === active;
      return React.createElement('button', { key: it.key, 'aria-current': on ? 'page' : undefined, onClick: () => onChange && onChange(it.key),
        style: { border: 0, background: 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minHeight: 52, paddingTop: 4, fontFamily: 'var(--font-text)', fontSize: 11, fontWeight: 700, color: on ? 'var(--praxis-black)' : 'var(--gray-500)' } },
        React.createElement(Icon, { name: it.icon, size: 22 }), it.label,
        React.createElement('i', { style: { width: 5, height: 5, borderRadius: '50%', background: on ? 'var(--praxis-sky)' : 'transparent' } })); }));
}
