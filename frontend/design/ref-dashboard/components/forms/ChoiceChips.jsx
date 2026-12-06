import React from 'react';
/** Single-choice pill group (44px). Selected = black fill. */
export function ChoiceChips({ options = [], value, onChange, label, tone = 'separate', style }) {
  const joined = tone === 'joined';
  return React.createElement('div', { role: 'radiogroup', 'aria-label': label, style: { display: 'flex', flexWrap: 'wrap', gap: joined ? 4 : 8, padding: joined ? 4 : 0, borderRadius: 999, background: joined ? 'var(--gray-100)' : 'transparent', alignSelf: 'flex-start', ...style } },
    options.map(o => { const v = typeof o === 'string' ? o : o.value, l = typeof o === 'string' ? o : o.label, on = v === value;
      return React.createElement('button', { key: v, type: 'button', role: 'radio', 'aria-checked': on, onClick: () => onChange && onChange(v),
        style: { height: 44, padding: '0 16px', borderRadius: 999, cursor: 'pointer', fontFamily: 'var(--font-text)', fontSize: 15, fontWeight: 700, border: on || joined ? 0 : '1px solid var(--border-control)', background: on ? 'var(--praxis-black)' : joined ? 'transparent' : 'var(--praxis-white)', color: on ? 'var(--praxis-white)' : 'var(--praxis-black)' } }, l); }));
}
