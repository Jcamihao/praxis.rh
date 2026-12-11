import React from 'react';
/** Initials avatar (no photos yet). */
const PASTEL = ['var(--avatar-1)', 'var(--avatar-2)', 'var(--avatar-3)', 'var(--avatar-4)', 'var(--avatar-5)'];
function pastelFor(name) { let s = 0; for (const ch of name) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return PASTEL[s % PASTEL.length]; }
export function Avatar({ name = '', initials, size = 40, tone = 'pastel', style }) {
  const ini = initials || name.trim().split(/\s+/).filter((w, i, a) => i === 0 || i === a.length - 1).map(w => w[0]).join('').toUpperCase();
  const c = { light: ['var(--gray-150)', 'var(--praxis-black)'], dark: ['var(--praxis-black)', 'var(--praxis-white)'], white: ['var(--praxis-white)', 'var(--praxis-black)'], ink: ['var(--ink-800)', 'var(--praxis-white)'], accent: ['var(--praxis-sky)', 'var(--praxis-black)'], pastel: [pastelFor(name || initials || ''), 'var(--praxis-black)'] }[tone];
  return React.createElement('span', { 'aria-hidden': true, style: { width: size, height: size, flex: 'none', borderRadius: '50%', background: c[0], color: c[1], display: 'grid', placeItems: 'center', fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: Math.round(size * 0.36), letterSpacing: '-0.03em', ...style } }, ini);
}
