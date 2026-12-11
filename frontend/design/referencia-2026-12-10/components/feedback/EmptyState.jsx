import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** White card with a big Display sentence and one action. Also used for errors (tone="error"). */
export function EmptyState({ title, children, action, tone = 'empty', style }) {
  return React.createElement('section', { role: tone === 'error' ? 'alert' : undefined, style: { background: 'var(--surface-card)', borderRadius: 20, padding: '48px 40px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 18, ...style } },
    React.createElement('span', { style: { display: 'flex', alignItems: 'center', gap: 12, fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 'clamp(26px, 3vw, 40px)', lineHeight: 1.05, letterSpacing: '-0.045em', maxWidth: 640 } },
      tone === 'error' ? React.createElement(Icon, { name: 'circle-alert', size: 30 }) : null, title),
    children ? React.createElement('span', { style: { fontSize: 16, lineHeight: 1.5, color: 'var(--text-2)', maxWidth: 560 } }, children) : null,
    action || null);
}
