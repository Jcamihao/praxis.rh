import React from 'react';
/** Toggle switch: black track when on, #C9C9C5 when off. Label always states the current value. */
export function Switch({ checked, onChange, label, size = 'md', disabled, style }) {
  const w = size === 'lg' ? 56 : 46, h = size === 'lg' ? 34 : 28, k = size === 'lg' ? 24 : 20, p = (h - k) / 2;
  return React.createElement('button', { type: 'button', role: 'switch', 'aria-checked': !!checked, disabled, onClick: () => onChange && onChange(!checked),
    style: { display: 'inline-flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', padding: 0, minHeight: 44, cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-text)', fontSize: 14, fontWeight: 700, color: 'var(--praxis-black)', opacity: disabled ? 0.5 : 1, ...style } },
    React.createElement('span', { style: { position: 'relative', width: w, height: h, borderRadius: 999, flex: 'none', background: checked ? 'var(--praxis-black)' : 'var(--gray-300)', transition: 'background var(--duration-fast)' } },
      React.createElement('i', { style: { position: 'absolute', top: p, left: checked ? w - k - p : p, width: k, height: k, borderRadius: '50%', background: 'var(--praxis-white)', transition: 'left var(--duration-fast)' } })),
    label != null ? label : null);
}
