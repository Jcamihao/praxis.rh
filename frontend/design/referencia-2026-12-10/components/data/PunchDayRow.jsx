import React from 'react';
/** One day of the month in Ponto: day, four punches, hours, situation tag and "Ajustar" on pending days. */
export function PunchDayRow({ day, weekday, punches, hours, kind = 'ok', label, onAdjust, compact, style }) {
  const tagS = { feriado: { background: 'var(--praxis-blue-pastel, #C3D2F0)', borderRadius: 6 }, ausencia: { border: '1px dashed var(--gray-600)', borderRadius: 999 }, pendente: { background: 'var(--praxis-pink, #F7CDEA)', borderRadius: 6 }, folga: {} }[kind];
  const muted = !punches;
  const t = (punches || ['—', '—', '—', '—']);
  const tagEl = label ? React.createElement('span', { style: { padding: kind === 'folga' ? 0 : '4px 8px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', color: kind === 'folga' ? 'var(--text-2)' : 'var(--praxis-black)', ...tagS } }, label) : null;
  const btn = kind === 'pendente' ? React.createElement('button', { onClick: onAdjust, style: { height: 36, padding: '0 14px', borderRadius: 999, border: '1px solid var(--praxis-black)', background: 'var(--praxis-white)', fontSize: 14, fontWeight: 700, cursor: 'pointer', marginLeft: 'auto' } }, 'Ajustar') : null;
  const dayEl = React.createElement('span', { style: { display: 'flex', alignItems: 'baseline', gap: 6, flex: '0 0 64px' } }, React.createElement('b', { style: { fontFamily: 'var(--font-display)', fontWeight: 900, fontSize: 20, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' } }, day), React.createElement('span', { style: { fontSize: 13, color: 'var(--text-2)' } }, weekday));
  const bg = kind === 'folga' || kind === 'feriado' ? 'var(--gray-100)' : 'transparent';
  const fg = muted ? 'var(--gray-500)' : 'var(--praxis-black)';
  if (compact) return React.createElement('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', padding: '10px 8px', margin: '0 -8px', borderTop: '1px solid var(--gray-150)', background: bg, borderRadius: 10, ...style } },
    dayEl, React.createElement('span', { style: { flex: '1 1 auto', textAlign: 'right', fontSize: 14, fontVariantNumeric: 'tabular-nums', color: fg } }, punches ? punches.join('  ') : ''),
    React.createElement('span', { style: { flex: '1 1 100%', display: 'flex', alignItems: 'center', gap: 8 } }, tagEl, punches ? React.createElement('b', { style: { marginLeft: 'auto', fontSize: 14, fontVariantNumeric: 'tabular-nums' } }, hours) : null, btn));
  return React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '72px repeat(4,minmax(0,1fr)) 80px 150px', gap: 12, alignItems: 'center', padding: '10px 8px', margin: '0 -8px', borderTop: '1px solid var(--gray-150)', background: bg, borderRadius: 10, ...style } },
    dayEl, ...t.map((x, i) => React.createElement('span', { key: i, style: { fontSize: 15, fontVariantNumeric: 'tabular-nums', color: fg } }, x)),
    React.createElement('b', { style: { fontSize: 15, fontVariantNumeric: 'tabular-nums', color: fg } }, hours || '—'),
    React.createElement('span', { style: { display: 'flex', alignItems: 'center', gap: 8 } }, tagEl, btn));
}
