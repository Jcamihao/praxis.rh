import React from 'react';
import { Icon } from '../brand/Icon.jsx';
const ICON = { error: 'circle-alert', ok: 'circle-check', info: 'info', serious: 'shield-alert', warning: 'triangle-alert', lock: 'lock', time: 'clock', success: 'check' };
/** Inline banner. info = white; serious = black with sky icon (data exposure, irreversible actions). */
export function Notice({ tone = 'info', icon, title, children, action, style }) {
  const dark = tone === 'serious';
  return React.createElement('div', { role: dark || tone === 'error' ? 'alert' : tone === 'ok' ? 'status' : 'note', style: { display: 'flex', flexWrap: 'wrap', gap: '12px 20px', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px', borderRadius: 16,
    background: dark ? 'var(--praxis-black)' : tone === 'error' ? 'var(--notice-error)' : tone === 'ok' ? 'var(--notice-ok)' : 'var(--surface-card)', color: dark ? 'var(--praxis-white)' : 'var(--praxis-black)', ...style } },
    React.createElement('div', { style: { display: 'flex', gap: 12, alignItems: 'flex-start', flex: '1 1 260px' } },
      React.createElement(Icon, { name: icon || ICON[dark ? 'serious' : (ICON[tone] ? tone : 'info')], size: 20, color: dark ? 'var(--praxis-sky)' : 'currentColor', style: { marginTop: 1 } }),
      React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 15, lineHeight: 1.5 } },
        title ? React.createElement('span', { style: { fontWeight: 700, fontSize: 16 } }, title) : null,
        React.createElement('span', { style: { fontWeight: title ? 500 : 700, color: title ? (dark ? 'var(--ink-text-2)' : 'var(--text-2)') : 'inherit' } }, children))),
    action || null);
}
