import React from 'react';
/* Shape + color, never color alone. */
const SH = {
  outline:  { w: 9, h: 9, r: '50%', bg: 'transparent', bd: '1.5px solid var(--gray-600)' },
  dashed:   { w: 9, h: 9, r: '50%', bg: 'transparent', bd: '1.5px dashed var(--gray-600)' },
  accent:   { w: 9, h: 9, r: '50%', bg: 'var(--praxis-sky)', bd: '0' },
  filled:   { w: 9, h: 9, r: '50%', bg: 'var(--praxis-black)', bd: '0' },
  ring:     { w: 9, h: 9, r: '50%', bg: 'transparent', bd: '2px solid var(--praxis-black)' },
  square:   { w: 9, h: 9, r: '2px', bg: 'var(--praxis-black)', bd: '0' },
  hollowSq: { w: 9, h: 9, r: '2px', bg: 'var(--praxis-white)', bd: '2px solid var(--praxis-black)' },
  dash:     { w: 11, h: 2, r: '2px', bg: 'var(--gray-600)', bd: '0' },
  muted:    { w: 9, h: 9, r: '50%', bg: 'var(--gray-400)', bd: '0' },
};
export const STATUS_PRESETS = {
  aguardando: ['Aguardando candidato', 'outline'], conferencia: ['Em conferência', 'accent'], completa: ['Completa', 'filled'], exportada: ['Exportada', 'square'], cancelada: ['Cancelada', 'dash'],
  falta: ['Falta', 'dashed'], conferir: ['Para conferir', 'accent'], aprovado: ['Aprovado', 'filled'], ilegivel: ['Ilegível', 'hollowSq'], enviado: ['Enviado', 'filled'],
  presente: ['Presente', 'filled'], atrasado: ['Atrasado', 'accent'], ausente: ['Ausente', 'outline'], ferias: ['Em férias', 'muted'],
  lembreteEnviado: ['Enviado', 'ring'], entregue: ['Entregue', 'filled'], falhou: ['Falhou', 'hollowSq'], naoEnviado: ['Não enviado', 'dash'],
};
export function StatusDot({ shape = 'filled', style }) {
  const s = SH[shape] || SH.filled;
  return React.createElement('i', { 'aria-hidden': true, style: { display: 'inline-block', flex: 'none', width: s.w, height: s.h, borderRadius: s.r, boxSizing: 'border-box', background: s.bg, border: s.bd, ...style } });
}
/** Status label with dot. variant "pill" = rounded chip; "plain" = dot + text inline (tables). */
export function StatusPill({ status, label, shape, variant = 'pill', surface = 'card', size = 'md', style }) {
  const p = STATUS_PRESETS[status] || [];
  const txt = label || p[0] || status;
  const sh = shape || p[1] || 'filled';
  const pill = variant === 'pill';
  return React.createElement('span', { style: { display: 'inline-flex', alignItems: 'center', gap: pill ? 7 : 8, whiteSpace: 'nowrap', fontFamily: 'var(--font-text)', fontSize: size === 'sm' ? 13 : 14, fontWeight: pill ? 700 : 500, color: 'var(--praxis-black)',
    padding: pill ? (size === 'sm' ? '5px 11px' : '6px 14px') : 0, borderRadius: 999, background: pill ? (surface === 'page' ? 'var(--surface-card)' : 'var(--gray-100)') : 'transparent', ...style } },
    React.createElement(StatusDot, { shape: sh }), txt);
}
