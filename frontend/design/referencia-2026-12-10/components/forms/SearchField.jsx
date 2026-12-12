import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Pill search input. tone="dark" for black heroes. */
export function SearchField({ value, onChange, placeholder = 'Buscar', label, tone = 'light', disabled, style }) {
  const dark = tone === 'dark';
  return React.createElement('label', { style: { display: 'flex', alignItems: 'center', gap: 8, height: 46, padding: '0 16px', borderRadius: 999, background: dark ? 'var(--ink-900)' : 'var(--surface-card)', color: dark ? 'var(--ink-text-3)' : 'var(--text-2)', opacity: disabled ? 0.5 : 1, minWidth: 240, boxSizing: 'border-box', ...style } },
    React.createElement(Icon, { name: 'search', size: 16 }),
    React.createElement('input', { 'aria-label': label || placeholder, value, onChange, placeholder, disabled,
      style: { border: 0, background: 'transparent', outlineOffset: 6, fontFamily: 'var(--font-text)', fontSize: 15, flex: 1, minWidth: 0, color: dark ? 'var(--praxis-white)' : 'var(--praxis-black)' } }));
}
