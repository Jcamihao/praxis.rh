import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Pink error notice: 2px black border, alert icon, bold text. One shared error tone for every screen. */
export function ErrorNotice({ children, action, size = 'md', style }) {
  const big = size === 'lg';
  return React.createElement('div', { role: 'alert', style: { display: 'flex', flexDirection: big ? 'column' : 'row', flexWrap: 'wrap', alignItems: big ? 'flex-start' : 'center', gap: big ? 20 : '12px 16px', padding: big ? '36px 32px' : '14px 16px', borderRadius: big ? 20 : 16, background: 'var(--praxis-pink, #F7CDEA)', border: '2px solid var(--praxis-black)', color: 'var(--praxis-black)', ...style } },
    React.createElement('span', { style: { flex: '1 1 240px', display: 'flex', gap: 12, alignItems: 'flex-start', fontFamily: big ? 'var(--font-display)' : 'var(--font-text)', fontWeight: big ? 900 : 700, fontSize: big ? 'clamp(26px,3vw,40px)' : 15, lineHeight: big ? 1.05 : 1.45, letterSpacing: big ? '-0.045em' : 0 } },
      React.createElement(Icon, { name: 'circle-alert', size: big ? 30 : 20 }), children),
    action || null);
}
