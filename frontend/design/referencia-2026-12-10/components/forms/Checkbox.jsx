import React from 'react';
/** Native checkbox with black accent and 44px row. */
export function Checkbox({ checked, onChange, children, disabled, invalid, style }) {
  return React.createElement('label', { style: { display: 'flex', gap: 12, alignItems: 'flex-start', minHeight: 44, cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 15, lineHeight: 1.45, opacity: disabled ? 0.5 : 1, ...style } },
    React.createElement('input', { type: 'checkbox', checked, onChange, disabled, 'aria-invalid': invalid || undefined, style: { width: 22, height: 22, margin: '1px 0 0', accentColor: 'var(--praxis-black)', flex: 'none', cursor: 'inherit' } }),
    React.createElement('span', null, children));
}
