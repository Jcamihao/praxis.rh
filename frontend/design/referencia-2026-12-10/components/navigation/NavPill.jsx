import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Pill navigation on black: #1A1A1C track, active item white with black text. */
export function NavPill({ items = [], active, onChange, size = 'md', style }) {
  return React.createElement('nav', { 'aria-label': 'Principal', style: { display: 'inline-flex', gap: 4, padding: 4, borderRadius: 999, background: 'var(--ink-900)', ...style } },
    items.map(it => { const on = it.key === active;
      return React.createElement('button', { key: it.key, 'aria-current': on ? 'page' : undefined, onClick: () => onChange && onChange(it.key),
        style: { display: 'flex', alignItems: 'center', gap: 8, border: 0, cursor: 'pointer', padding: size === 'sm' ? '8px 13px' : '10px 18px', borderRadius: 999, fontFamily: 'var(--font-text)', fontSize: size === 'sm' ? 13 : 14, fontWeight: 500, whiteSpace: 'nowrap',
          background: on ? 'var(--praxis-white)' : 'transparent', color: on ? 'var(--praxis-black)' : 'var(--ink-text-3)' } },
        it.icon ? React.createElement(Icon, { name: it.icon, size: size === 'sm' ? 14 : 16 }) : null, it.label); }));
}
