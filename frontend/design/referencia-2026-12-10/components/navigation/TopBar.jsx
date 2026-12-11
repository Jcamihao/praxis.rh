import React from 'react';
import { Logo } from '../brand/Logo.jsx';
import { NavPill } from './NavPill.jsx';
import { IconButton } from '../actions/IconButton.jsx';
import { Icon } from '../brand/Icon.jsx';
/** Full-width black header: product lockup, NavPill, bell, avatar + name/role. compact = mobile. */
export function TopBar({ suffix = 'rh', items = [], active, onNavigate, user, notifications, onBell, onUser, onLogo, compact, children }) {
  return React.createElement('div', { style: { background: 'var(--praxis-black)', color: 'var(--praxis-white)' } },
    React.createElement('header', { style: { maxWidth: 'var(--container-max)', margin: '0 auto', padding: compact ? '10px 20px' : '18px 32px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 20, justifyContent: 'space-between', flexWrap: 'wrap' } },
      React.createElement(Logo, { suffix, tone: 'light', size: compact ? 26 : 34, onClick: onLogo }),
      !compact && items.length ? React.createElement(NavPill, { items, active, onChange: onNavigate }) : null,
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 14 } },
        !compact ? React.createElement(IconButton, { icon: 'bell', label: 'Notificações', tone: 'dark', size: 48, badge: notifications, onClick: onBell }) : null,
        user ? React.createElement('button', { onClick: onUser, 'aria-haspopup': 'menu', style: { display: 'flex', alignItems: 'center', gap: 10, border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0, minHeight: 44, textAlign: 'left', fontFamily: 'var(--font-text)' } },
          React.createElement('span', { style: { width: compact ? 40 : 48, height: compact ? 40 : 48, borderRadius: '50%', background: 'var(--praxis-white)', color: 'var(--praxis-black)', display: 'grid', placeItems: 'center', fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: compact ? 15 : 18 } }, user.initials),
          !compact ? React.createElement('span', { style: { display: 'flex', flexDirection: 'column', lineHeight: 1.25 } },
            React.createElement('span', { style: { fontSize: 16, fontWeight: 700 } }, user.name),
            React.createElement('span', { style: { fontSize: 14, color: 'var(--ink-text-3)' } }, user.role)) : null,
          !compact ? React.createElement(Icon, { name: 'chevron-down', size: 16, color: 'var(--ink-text-3)' }) : null) : null)),
    children || null);
}
