import React from 'react';
import { ChoiceChips } from './ChoiceChips.jsx';
import { Icon } from '../brand/Icon.jsx';
/** Signed duration: Creditar/Compensar + hours + minutes. value in minutes (−720..720). */
export function DurationField({ sign = '+', hours = '', minutes = '', onChange, error, style }) {
  const set = p => onChange && onChange({ sign, hours, minutes, ...p });
  const box = (aria, v, k, unit) => React.createElement('span', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
    React.createElement('input', { 'aria-label': aria, inputMode: 'numeric', value: v, placeholder: '0', onChange: e => set({ [k]: e.target.value.replace(/\D/g, '').slice(0, 2) }),
      style: { width: 72, height: 52, padding: '0 14px', borderRadius: 12, border: error ? '2px solid var(--praxis-black)' : '1.5px solid var(--border-input)', background: 'var(--surface-card)', fontSize: 16, textAlign: 'right', boxSizing: 'border-box', fontVariantNumeric: 'tabular-nums' } }),
    React.createElement('span', { style: { fontSize: 15, fontWeight: 500 } }, unit));
  return React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 10, ...style } },
    React.createElement(ChoiceChips, { tone: 'joined', label: 'Tipo de ajuste', value: sign, onChange: v => set({ sign: v }), options: [{ value: '+', label: 'Creditar' }, { value: '-', label: 'Compensar' }] }),
    React.createElement('div', { style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' } }, box('Horas', hours, 'hours', 'h'), box('Minutos', minutes, 'minutes', 'min')),
    error ? React.createElement('span', { role: 'alert', style: { display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 14, fontWeight: 700, lineHeight: 1.4 } }, React.createElement(Icon, { name: 'circle-alert', size: 16 }), error) : null);
}
