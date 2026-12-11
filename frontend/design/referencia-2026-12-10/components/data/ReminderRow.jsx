import React from 'react';
import { Icon } from '../brand/Icon.jsx';
/** Reminder line: 44px complete checkbox, title, date tag, optional admission link, edit and delete. */
export function ReminderRow({ title, dateLabel, tone = 'next', admission, createdBy, done, onToggle, onEdit, onDelete, onOpenAdmission, first, style }) {
  const tagBg = tone === 'late' ? 'var(--praxis-yellow, #F4D56A)' : tone === 'today' ? 'var(--praxis-blue-pastel, #C3D2F0)' : 'transparent';
  const ib = (label, icon, fn) => React.createElement('button', { 'aria-label': label, onClick: fn, style: { width: 44, height: 44, borderRadius: '50%', border: 0, background: 'transparent', display: 'grid', placeItems: 'center', cursor: 'pointer' } }, React.createElement(Icon, { name: icon, size: 18 }));
  return React.createElement('div', { style: { display: 'flex', alignItems: 'flex-start', gap: 8, padding: '12px 0', borderTop: first ? 0 : '1px solid var(--border-divider)', ...style } },
    React.createElement('button', { role: 'checkbox', 'aria-checked': !!done, 'aria-label': 'Marcar como concluído', onClick: onToggle, style: { flex: 'none', width: 44, height: 44, marginLeft: -11, border: 0, background: 'transparent', display: 'grid', placeItems: 'center', cursor: 'pointer', padding: 0 } },
      React.createElement('span', { style: { width: 22, height: 22, borderRadius: 6, boxSizing: 'border-box', border: done ? 0 : '1.5px solid var(--gray-600)', background: done ? 'var(--praxis-black)' : 'var(--praxis-white)', color: 'var(--praxis-white)', display: 'grid', placeItems: 'center' } }, done ? React.createElement(Icon, { name: 'check', size: 14 }) : null)),
    React.createElement('div', { style: { flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 20px', paddingTop: 9 } },
      React.createElement('div', { style: { flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 } },
        React.createElement('span', { style: { fontSize: 17, fontWeight: 500, lineHeight: 1.4, textDecoration: done ? 'line-through' : 'none', color: done ? 'var(--text-2)' : 'var(--praxis-black)' } }, title),
        React.createElement('span', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 13, color: 'var(--text-2)' } },
          admission ? React.createElement('button', { onClick: onOpenAdmission, style: { display: 'inline-flex', alignItems: 'center', gap: 5, border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--praxis-black)', textDecoration: 'underline', textUnderlineOffset: 3 } }, React.createElement(Icon, { name: 'user-plus', size: 14 }), 'Admissão de ' + admission) : null,
          createdBy ? React.createElement('span', null, 'Criado por ' + createdBy) : null)),
      React.createElement('span', { style: { padding: tagBg === 'transparent' ? 0 : '4px 8px', borderRadius: 6, background: tagBg, fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } }, dateLabel),
      React.createElement('div', { style: { display: 'flex', gap: 2, marginLeft: 'auto' } }, !done && onEdit ? ib('Editar lembrete', 'pencil', onEdit) : null, onDelete ? ib('Apagar lembrete', 'trash-2', onDelete) : null)));
}
