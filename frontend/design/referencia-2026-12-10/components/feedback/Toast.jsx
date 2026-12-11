import React from 'react';
/** Black pill confirmation with a sky dot. Parent controls visibility (≈2.4s). */
export function Toast({ children, position = 'fixed', bottom = 88, style }) {
  return React.createElement('div', { role: 'status', style: { position, left: '50%', bottom, transform: 'translateX(-50%)', zIndex: 50, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', borderRadius: 999, background: 'var(--praxis-black)', color: 'var(--praxis-white)', fontFamily: 'var(--font-text)', fontSize: 14, whiteSpace: 'nowrap', boxShadow: 'var(--shadow-toast)', ...style } },
    React.createElement('i', { style: { width: 8, height: 8, borderRadius: '50%', background: 'var(--praxis-sky)' } }), children);
}
