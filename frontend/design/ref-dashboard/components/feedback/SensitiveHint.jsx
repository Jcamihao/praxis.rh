import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Discreet lock line under a field that may hold health data. */
export function SensitiveHint({ children = 'Campo sensível: pode ter dado de saúde. Escreva só o necessário.', style }) {
  return React.createElement('span', { style: { display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 13, lineHeight: 1.45, color: 'var(--text-2)', ...style } }, React.createElement(Icon, { name: 'lock', size: 14, style: { marginTop: 2 } }), children);
}
