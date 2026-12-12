import React from 'react';
import { DotTitle } from '../brand/DotTitle.jsx';
import { IconButton } from '../actions/IconButton.jsx';
/** Centered modal (desktop) or bottom sheet (sheet=true). Scrim rgba(11,11,12,.5), radius 24. */
export function Dialog({ open = true, title, children, actions, onClose, sheet, position = 'fixed', width = 600 }) {
  if (!open) return null;
  return React.createElement(React.Fragment, null,
    React.createElement('div', { onClick: onClose, style: { position, inset: 0, background: 'var(--scrim)', zIndex: 40 } }),
    React.createElement('div', { role: 'dialog', 'aria-modal': true, style: { position, left: '50%', top: sheet ? 'auto' : '50%', bottom: sheet ? 0 : 'auto', transform: sheet ? 'translateX(-50%)' : 'translate(-50%, -50%)', zIndex: 41,
      width: sheet ? '100%' : 'min(' + width + 'px, calc(100% - 32px))', maxHeight: sheet ? '88%' : 'calc(100vh - 48px)', overflowY: 'auto', background: 'var(--surface-card)', borderRadius: sheet ? '24px 24px 0 0' : 24, padding: 28, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 20, fontFamily: 'var(--font-text)', color: 'var(--praxis-black)' } },
      React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 } },
        React.createElement(DotTitle, { size: 'md', style: { fontSize: 34 } }, title),
        onClose ? React.createElement(IconButton, { icon: 'x', label: 'Fechar', onClick: onClose }) : null),
      children,
      actions ? React.createElement('div', { style: { display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' } }, actions) : null));
}
