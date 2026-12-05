import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Dropdown menu (white, radius 16, menu shadow). First block can show the user. */
export function Menu({ header, items = [], style }) {
  return React.createElement('div', { role: 'menu', style: { background: 'var(--surface-card)', color: 'var(--praxis-black)', borderRadius: 16, boxShadow: 'var(--shadow-menu)', padding: 8, minWidth: 270, display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-text)', ...style } },
    header ? React.createElement('div', { style: { padding: '10px 12px 12px', marginBottom: 4, borderBottom: '1px solid var(--border-row)', display: 'flex', flexDirection: 'column', gap: 2 } },
      React.createElement('span', { style: { fontSize: 14, fontWeight: 700 } }, header.title),
      header.subtitle ? React.createElement('span', { style: { fontSize: 13, color: 'var(--text-2)' } }, header.subtitle) : null) : null,
    items.map((it, i) => React.createElement('button', { key: i, role: 'menuitem', onClick: it.onClick,
      style: { display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '0 12px', border: 0, borderTop: it.separator ? '1px solid var(--border-row)' : 0, borderRadius: 10, background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 500, color: 'inherit', textAlign: 'left' } },
      it.icon ? React.createElement(Icon, { name: it.icon, size: 18 }) : null, it.label)));
}
