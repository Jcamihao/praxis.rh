import React from 'react';
import { DotTitle } from '../brand/DotTitle.jsx';
import { Icon } from '../brand/Icon.jsx';
/** Black page hero: optional back link, dot title, subtitle, actions, then stats/filters as children. */
export function Hero({ title, subtitle, back, onBack, actions, children, compact }) {
  return React.createElement('section', { style: { maxWidth: 'var(--container-max)', margin: '0 auto', padding: compact ? '22px 20px 0' : '32px 32px 0', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 22, color: 'var(--praxis-white)' } },
    back ? React.createElement('button', { onClick: onBack, style: { alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 6, border: 0, background: 'transparent', padding: 0, minHeight: 32, cursor: 'pointer', color: 'var(--ink-text-3)', fontFamily: 'var(--font-text)', fontSize: 14, fontWeight: 500 } }, React.createElement(Icon, { name: 'arrow-left', size: 16 }), back) : null,
    React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' } },
      React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
        React.createElement(DotTitle, { size: 'hero', as: 'h1' }, title),
        subtitle ? React.createElement('span', { style: { fontSize: 16, color: 'var(--ink-text-2)' } }, subtitle) : null),
      actions ? React.createElement('div', { style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' } }, actions) : null),
    children || React.createElement('div', { style: { height: compact ? 8 : 20 } }));
}
