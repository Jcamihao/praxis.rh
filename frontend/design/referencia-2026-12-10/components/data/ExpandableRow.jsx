import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Editorial list row with a round "+" that rotates 45° when open. */
export function ExpandableRow({ title, subtitle, meta, open, onToggle, children, style }) {
  return React.createElement('div', { style: { borderTop: '1px solid var(--border-divider)', ...style } },
    React.createElement('div', { role: 'button', tabIndex: 0, 'aria-expanded': !!open, onClick: onToggle, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle && onToggle(); } },
      style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 24px', padding: '16px 0', cursor: 'pointer', minHeight: 44 } },
      React.createElement('div', { style: { flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 } },
        React.createElement('span', { style: { fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24, lineHeight: 1.1, letterSpacing: '-0.03em' } }, title),
        subtitle ? React.createElement('span', { style: { fontSize: 14, color: 'var(--text-2)' } }, subtitle) : null),
      meta || null,
      React.createElement('span', { 'aria-hidden': true, style: { flex: 'none', width: 32, height: 32, borderRadius: '50%', background: open ? 'var(--praxis-black)' : 'var(--gray-150)', color: open ? 'var(--praxis-white)' : 'var(--praxis-black)', display: 'grid', placeItems: 'center' } },
        React.createElement(Icon, { name: 'plus', size: 16, style: { transform: 'rotate(' + (open ? 45 : 0) + 'deg)', transition: 'transform .2s' } }))),
    open ? React.createElement('div', { style: { padding: '4px 0 20px' } }, children) : null);
}
