import React from 'react';
const SIZES = { hero: ['var(--type-hero-size)', 0.92, '-0.05em'], display: ['96px', 0.9, '-0.05em'], title: ['56px', 1, '-0.045em'], section: ['36px', 1, '-0.045em'], md: ['30px', 1, '-0.045em'] };
/** Short title closed by the blue dot ("Pessoas."). */
export function DotTitle({ children, size = 'section', as = 'h2', color, style }) {
  const [fs, lh, ls] = SIZES[size] || SIZES.section;
  return React.createElement(as, { style: { margin: 0, fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: fs, lineHeight: lh, letterSpacing: ls, color: color || 'inherit', textWrap: 'pretty', ...style } },
    children, React.createElement('span', { style: { color: 'var(--praxis-sky)' } }, '.'));
}
