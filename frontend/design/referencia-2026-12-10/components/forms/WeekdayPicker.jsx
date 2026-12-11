import React from 'react';
const DAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
/** Seven toggle chips, Monday first. value = boolean[7]. */
export function WeekdayPicker({ value = [true, true, true, true, true, false, false], onChange, error, style }) {
  return React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 8, ...style } },
    React.createElement('div', { role: 'group', 'aria-label': 'Dias úteis', style: { display: 'flex', flexWrap: 'wrap', gap: 8 } },
      DAYS.map((d, i) => { const on = !!value[i];
        return React.createElement('button', { key: d, type: 'button', 'aria-pressed': on, onClick: () => onChange && onChange(value.map((x, j) => j === i ? !x : x)),
          style: { minWidth: 52, height: 44, padding: '0 12px', borderRadius: 999, cursor: 'pointer', fontFamily: 'var(--font-text)', fontSize: 15, fontWeight: 700, border: on ? 0 : '1px solid var(--border-control)', background: on ? 'var(--praxis-black)' : 'var(--praxis-white)', color: on ? 'var(--praxis-white)' : 'var(--praxis-black)' } }, d); })),
    error ? React.createElement('span', { role: 'alert', style: { fontSize: 14, fontWeight: 700 } }, error) : null);
}
