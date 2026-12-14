import { describe, expect, it } from 'vitest';
import {
  checklistDaAdmissao,
  contarPassosAtrasados,
  motivoDoPasso,
  percentualConcluido,
  podeMarcarPasso,
  progressoDoChecklist,
  rotuloDoPasso,
  statusDoPasso,
  substituirPasso,
  type ChecklistDto,
  type PassoChecklistDto,
} from './checklist';

const HOJE = '2026-12-14';

describe('statusDoPasso', () => {
  it('feito quando tem data de conclusão, mesmo com alvo passado', () => {
    expect(
      statusDoPasso({ alvoEm: '2026-12-01', feitoEm: '2026-12-02' }, HOJE),
    ).toBe('feito');
  });

  it('atrasado quando o alvo passou sem conclusão', () => {
    expect(statusDoPasso({ alvoEm: '2026-12-13', feitoEm: null }, HOJE)).toBe(
      'atrasado',
    );
  });

  it('pendente quando o alvo é hoje ou depois', () => {
    expect(statusDoPasso({ alvoEm: HOJE, feitoEm: null }, HOJE)).toBe(
      'pendente',
    );
    expect(statusDoPasso({ alvoEm: '2026-12-20', feitoEm: null }, HOJE)).toBe(
      'pendente',
    );
  });
});

describe('progressoDoChecklist', () => {
  it('conta passos feitos sobre o total', () => {
    const passos = [
      { feitoEm: '2026-12-01' },
      { feitoEm: null },
      { feitoEm: null },
    ];
    expect(progressoDoChecklist(passos)).toBe('1 de 3 passos');
  });

  it('zero feito', () => {
    expect(progressoDoChecklist([{ feitoEm: null }])).toBe('0 de 1 passos');
  });
});

describe('contarPassosAtrasados', () => {
  it('conta só os atrasados', () => {
    const passos = [
      { alvoEm: '2026-12-01', feitoEm: null },
      { alvoEm: '2026-12-01', feitoEm: '2026-12-01' },
      { alvoEm: '2026-12-20', feitoEm: null },
    ];
    expect(contarPassosAtrasados(passos, HOJE)).toBe(1);
  });
});

describe('rotuloDoPasso', () => {
  it('usa o nome do design pelo código do template', () => {
    expect(rotuloDoPasso({ codigo: 'BENEFICIOS', titulo: 'Beneficios' })).toBe(
      'Benefícios',
    );
  });

  it('código desconhecido segue o título do servidor', () => {
    expect(rotuloDoPasso({ codigo: 'NOVO', titulo: 'Passo novo' })).toBe(
      'Passo novo',
    );
  });
});

const passo = (
  codigo: string,
  extra: Partial<PassoChecklistDto> = {},
): PassoChecklistDto => ({
  codigo,
  titulo: codigo,
  alvoEm: '2026-12-20',
  papel: 'ANALISTA',
  feitoEm: null,
  feitoPorId: null,
  vencido: false,
  ...extra,
});

const checklist = (id: string, eventoId: string): ChecklistDto => ({
  id,
  evento: 'ADMISSAO',
  eventoId,
  empresaClienteId: 'e1',
  passos: [passo('A'), passo('B')],
});

describe('podeMarcarPasso', () => {
  it('passo de administrador só o administrador marca', () => {
    expect(podeMarcarPasso('ADMIN', false)).toBe(false);
    expect(podeMarcarPasso('ADMIN', true)).toBe(true);
  });

  it('passo de analista os dois marcam', () => {
    expect(podeMarcarPasso('ANALISTA', false)).toBe(true);
    expect(podeMarcarPasso('ANALISTA', true)).toBe(true);
  });
});

describe('motivoDoPasso', () => {
  it('diz o motivo só quando o analista tenta passo de administrador', () => {
    expect(motivoDoPasso('ADMIN', false)).toBe(
      'Só administradores marcam este passo.',
    );
    expect(motivoDoPasso('ADMIN', true)).toBeNull();
    expect(motivoDoPasso('ANALISTA', false)).toBeNull();
  });
});

describe('substituirPasso', () => {
  it('troca só o passo do recibo, no checklist certo', () => {
    const lista = [checklist('c1', 'a1'), checklist('c2', 'a2')];
    const recibo = passo('B', { feitoEm: '2026-12-14T10:00:00.000Z' });
    const nova = substituirPasso(lista, 'c2', recibo);
    expect(nova[1]?.passos[1]).toBe(recibo);
    expect(nova[1]?.passos[0]).toBe(lista[1]?.passos[0]);
    expect(nova[0]).toBe(lista[0]);
  });
});

describe('checklistDaAdmissao', () => {
  it('acha pelo id da admissão', () => {
    const lista = [checklist('c1', 'a1'), checklist('c2', 'a2')];
    expect(checklistDaAdmissao(lista, 'a2')?.id).toBe('c2');
    expect(checklistDaAdmissao(lista, 'a9')).toBeUndefined();
  });
});

describe('percentualConcluido', () => {
  it('arredonda feitos sobre o total e zera sem passos', () => {
    expect(
      percentualConcluido([
        { feitoEm: 'x' },
        { feitoEm: null },
        { feitoEm: null },
      ]),
    ).toBe(33);
    expect(percentualConcluido([])).toBe(0);
  });
});
