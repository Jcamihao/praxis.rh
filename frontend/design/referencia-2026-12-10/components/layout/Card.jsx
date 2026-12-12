import React from 'react';
/** White card, radius 20, no shadow. interactive adds the 1.5px black inset outline on hover. */
export function Card({ children, padding = 20, interactive, selected, onClick, tone = 'white', style }) {
  const [h, setH] = React.useState(false);
  const bg = tone === 'black' ? 'var(--praxis-black)' : 'var(--surface-card)';
  return React.createElement(onClick ? 'button' : 'div', { onClick, onMouseEnter: () => setH(true), onMouseLeave: () => setH(false),
    style: { textAlign: 'left', border: 0, background: bg, color: tone === 'black' ? 'var(--praxis-white)' : 'var(--praxis-black)', borderRadius: 20, padding, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: 'var(--font-text)', cursor: onClick ? 'pointer' : undefined,
      boxShadow: selected ? 'var(--shadow-selected-outline)' : interactive && h ? 'var(--shadow-hover-outline)' : 'none', ...style } }, children);
}
