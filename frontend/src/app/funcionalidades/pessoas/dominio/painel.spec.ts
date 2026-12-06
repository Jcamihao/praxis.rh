import { describe, expect, it } from 'vitest';
import {
  filtrarAreas,
  formatarMinutos,
  situacaoValida,
  tomSituacao,
  type AreaPainel,
} from './painel';

describe('situacaoValida', () => {
  it('aceita só valores da lista e cai em TODOS no resto', () => {
    expect(situacaoValida('ATRASADO')).toBe('ATRASADO');
    expect(situacaoValida('ATRASADO; DROP')).toBe('TODOS');
    expect(situacaoValida(null)).toBe('TODOS');
  });
});

describe('tomSituacao', () => {
  it('dá uma classe por situação e uma neutra para dia sem situação', () => {
    expect(tomSituacao('PRESENTE')).toBe('presente');
    expect(tomSituacao('ATRASADO')).toBe('atrasado');
    expect(tomSituacao('EM_FERIAS')).toBe('ferias');
    expect(tomSituacao('AUSENTE')).toBe('ausente');
    expect(tomSituacao(null)).toBe('sem');
  });
});

describe('formatarMinutos', () => {
  it('mostra sinal, horas e minutos', () => {
    expect(formatarMinutos(150)).toBe('+2h 30min');
    expect(formatarMinutos(-45)).toBe('-45min');
    expect(formatarMinutos(3120)).toBe('+52h');
    expect(formatarMinutos(0)).toBe('0h');
  });

  it('usa traço quando o módulo está desligado', () => {
    expect(formatarMinutos(null)).toBe('—');
  });

  it('filtra por nome ou cargo sem acento e sem caixa', () => {
    const areas: AreaPainel[] = [
      {
        area: 'Comercial',
        total: 2,
        naEmpresa: 1,
        itens: [
          pessoa('Ângela Lima', 'Vendedora'),
          pessoa('Bruno Reis', 'Gerente'),
        ],
      },
    ];
    expect(filtrarAreas(areas, 'angela')[0].itens.map((p) => p.nome)).toEqual([
      'Ângela Lima',
    ]);
    expect(filtrarAreas(areas, 'GERENTE')[0].itens.map((p) => p.nome)).toEqual([
      'Bruno Reis',
    ]);
    expect(filtrarAreas(areas, '')).toBe(areas);
    expect(filtrarAreas(areas, 'zzz')).toEqual([]);
  });
});

function pessoa(nome: string, cargo: string) {
  return {
    pessoaId: nome,
    vinculoId: nome,
    nome,
    cargo,
    situacaoDia: 'PRESENTE' as const,
    entrada: '08:00',
    atrasoMin: 0,
    dataAdmissao: '2026-01-05',
    gestor: null,
    saldoFeriasDias: null,
    bancoHorasMin: null,
  };
}
