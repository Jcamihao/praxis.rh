import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Round icon-only button. Optional blue notification dot. */
export function IconButton({ icon, label, tone = 'light', size = 44, badge, onClick, style }) {
  const bg = { light: 'var(--gray-100)', dark: 'var(--ink-900)', ghost: 'transparent', white: 'var(--praxis-white)' }[tone];
  const fg = tone === 'dark' ? 'var(--praxis-white)' : 'var(--praxis-black)';
  return React.createElement('button', { 'aria-label': label, onClick,
    style: { position: 'relative', width: size, height: size, borderRadius: '50%', border: 0, background: bg, color: fg, display: 'grid', placeItems: 'center', cursor: 'pointer', flex: 'none', ...style } },
    React.createElement(Icon, { name: icon, size: Math.round(size * 0.42) }),
    badge ? React.createElement('span', { 'aria-hidden': true, style: { position: 'absolute', top: size * 0.23, right: size * 0.25, width: 9, height: 9, borderRadius: '50%', background: 'var(--praxis-sky)' } }) : null);
}
