import React from 'react';
import { DotTitle } from '../brand/DotTitle.jsx';
/** Numbered editorial section: 220px title column on the left, content on the right, #DEDEDA divider below. */
export function EditorialSection({ num, title, subtitle, children, last, style }) {
  return React.createElement('section', { style: { display: 'flex', flexWrap: 'wrap', gap: '16px 48px', padding: '16px 0 36px', borderBottom: last ? 0 : '1px solid var(--border-divider)', ...style } },
    React.createElement('div', { style: { flex: '0 0 220px', display: 'flex', flexDirection: 'column', gap: 6 } },
      num ? React.createElement('span', { style: { fontSize: 14, fontWeight: 500, color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' } }, num) : null,
      React.createElement(DotTitle, { size: 'section' }, title),
      subtitle ? React.createElement('span', { style: { fontSize: 14, lineHeight: 1.45, color: 'var(--text-2)' } }, subtitle) : null),
    React.createElement('div', { style: { flex: '1 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column' } }, children));
}
