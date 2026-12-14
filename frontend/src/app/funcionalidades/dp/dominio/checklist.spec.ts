import { describe, expect, it } from 'vitest';
import {
  contarPassosAtrasados,
  progressoDoChecklist,
  rotuloDoPasso,
  statusDoPasso,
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
