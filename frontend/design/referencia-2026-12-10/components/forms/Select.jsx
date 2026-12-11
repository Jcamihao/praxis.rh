import React from 'react';
import { Icon } from '../brand/Icon.jsx';
function ErrorLine({ children }) {
  return React.createElement('span', { role: 'alert', style: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700, color: 'var(--praxis-black)' } },
    React.createElement(Icon, { name: 'circle-alert', size: 16 }), children);
}
/** Native select styled like TextField. */
export function Select({ label, value, onChange, options = [], placeholder, error, disabled, id, style }) {
  const fid = id || (React.useId ? React.useId() : undefined);
  return React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, ...style } },
    label ? React.createElement('label', { htmlFor: fid, style: { fontSize: 14, fontWeight: 700 } }, label) : null,
    React.createElement('select', { id: fid, value, onChange, disabled, 'aria-invalid': !!error,
      style: { height: 52, padding: '0 14px', borderRadius: 12, border: error ? '2px solid var(--praxis-black)' : '1.5px solid var(--border-input)', background: 'var(--surface-card)', fontFamily: 'var(--font-text)', fontSize: 16, color: 'var(--praxis-black)', width: '100%', cursor: 'pointer' } },
      placeholder ? React.createElement('option', { value: '' }, placeholder) : null,
      options.map(o => React.createElement('option', { key: o.value, value: o.value }, o.label))),
    error ? React.createElement(ErrorLine, null, error) : null);
}
