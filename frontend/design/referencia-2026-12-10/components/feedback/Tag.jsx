import React from 'react';
const TONE = { blue: 'var(--pastel-blue)', yellow: 'var(--pastel-yellow)', pink: 'var(--pastel-pink)', periwinkle: 'var(--pastel-periwinkle)', gray: 'var(--gray-150)' };
/** Pastel category/state tag (radius 6, black text) or dashed chip for "missing". */
export function Tag({ children, tone = 'blue', dashed, style }) {
  return React.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', padding: '4px 8px', borderRadius: dashed ? 999 : 6, fontFamily: 'var(--font-text)', fontSize: 14, fontWeight: 500, lineHeight: 1.15, whiteSpace: 'nowrap',
    color: dashed ? 'var(--text-2)' : 'var(--praxis-black)', background: dashed ? 'transparent' : TONE[tone], border: dashed ? '1px dashed var(--gray-600)' : 0, ...style } }, children);
}
