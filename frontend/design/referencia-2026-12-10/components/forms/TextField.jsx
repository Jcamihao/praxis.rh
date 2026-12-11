import React from 'react';
import { Icon } from '../brand/Icon.jsx';
function ErrorLine({ children }) {
  return React.createElement('span', { role: 'alert', style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: 'var(--praxis-black)' } },
    React.createElement(Icon, { name: 'circle-alert', size: 16 }), children);
}
/** Labeled text input. Errors thicken the border to 2px black and show a bold line with icon. */
export function TextField({ label, value, onChange, placeholder, error, hint, readOnly, disabled, maxLength, multiline, rows = 4, type = 'text', inputMode, id, size = 'md', style }) {
  const autoId = React.useId ? React.useId() : undefined;
  const fid = id || autoId;
  const h = size === 'lg' ? 54 : 52;
  const base = { width: '100%', boxSizing: 'border-box', borderRadius: 12, fontFamily: 'var(--font-text)', fontSize: size === 'lg' ? 17 : 16, color: 'var(--praxis-black)', fontVariantNumeric: 'tabular-nums',
    border: readOnly ? '0' : error ? '2px solid var(--praxis-black)' : '1.5px solid var(--border-input)', background: readOnly || disabled ? 'var(--surface-sunken)' : 'var(--surface-card)' };
  const field = multiline
    ? React.createElement('textarea', { id: fid, rows, value, onChange, placeholder, readOnly, disabled, maxLength, 'aria-invalid': !!error, style: { ...base, padding: 16, lineHeight: 1.5, resize: 'vertical' } })
    : React.createElement('input', { id: fid, type, inputMode, value, onChange, placeholder, readOnly, disabled, maxLength, 'aria-invalid': !!error, style: { ...base, height: h, padding: '0 16px' } });
  return React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, ...style } },
    label ? React.createElement('label', { htmlFor: fid, style: { display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 } }, label,
      maxLength && !readOnly ? React.createElement('span', { style: { fontWeight: 500, color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' } }, (value || '').length + '/' + maxLength) : null) : null,
    field,
    error ? React.createElement(ErrorLine, null, error) : hint ? React.createElement('span', { style: { fontSize: 13, color: 'var(--text-2)' } }, hint) : null);
}
