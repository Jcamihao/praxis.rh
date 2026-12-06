import React from 'react';
/** praxis wordmark. Institutional = "praxis." ; product lockup = "praxis.rh" (dot becomes separator, no trailing dot). */
export function Logo({ suffix, size = 34, tone = 'dark', as = 'span', onClick, style }) {
  const fg = tone === 'light' ? 'var(--praxis-white)' : 'var(--praxis-black)';
  const dot = React.createElement('span', { 'aria-hidden': true, style: { display: 'inline-block', width: '0.22em', height: '0.22em', borderRadius: '50%', background: 'var(--praxis-sky)', margin: '0 0.05em' } });
  return React.createElement(onClick ? 'button' : as, {
    onClick, 'aria-label': 'praxis' + (suffix ? '.' + suffix : '.'),
    style: { display: 'inline-flex', alignItems: 'baseline', fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: size, letterSpacing: '-0.045em', lineHeight: 1, color: fg, border: 0, background: 'transparent', padding: 0, cursor: onClick ? 'pointer' : undefined, ...style },
  }, 'praxis', dot, suffix || null);
}
