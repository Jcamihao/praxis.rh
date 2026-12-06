import React from 'react';
/** Gray placeholder block for loading states. Mirror the final layout. */
export function Skeleton({ width = '100%', height = 14, radius = 6, tone = 'light', style }) {
  const bg = { light: 'var(--gray-150)', medium: '#E6E6E2', dark: 'var(--ink-800)' }[tone];
  return React.createElement('i', { 'aria-hidden': true, style: { display: 'block', width, height, borderRadius: radius, background: bg, ...style } });
}
