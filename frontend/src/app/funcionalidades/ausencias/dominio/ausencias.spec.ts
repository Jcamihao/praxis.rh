import { describe, expect, it } from 'vitest';
import {
  diasEntre,
  hojeSaoPaulo,
  inicioJanela,
  maioresSaldos,
  montarGantt,
  periodoValido,
  podeDesfazerDecisao,
  posicaoHoje,
  somarDias,
  type ItemCalendario,
} from './ausencias';

describe('datas de Ausências', () => {
  it('hoje é o dia civil de São Paulo, mesmo com o relógio já em outro dia no fuso de quem roda', () => {
    // 01/12 02:00 UTC = 30/11 23:00 em São Paulo, mas 01/12 11:00 em Tóquio.
    const instante = new Date('2026-12-01T02:00:00Z');
    expect(hojeSaoPaulo(instante)).toBe('2026-11-30');
  });

  it('soma dias corridos sem depender do fuso e cruza o ano', () => {
    expect(somarDias('2026-12-25', 10)).toBe('2027-01-04');
    expect(somarDias('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('conta dias corridos entre duas datas', () => {
    expect(diasEntre('2026-12-01', '2026-12-01')).toBe(0);
    expect(diasEntre('2026-12-01', '2027-01-18')).toBe(48);
  });

  it('janela começa no dia 1 do mês de hoje', () => {
    expect(inicioJanela('2026-12-05')).toBe('2026-12-01');
  });

  it('valida período: formato e fim não antes do início', () => {
    expect(periodoValido('2026-12-05', '2026-12-05')).toBe(true);
    expect(periodoValido('2026-12-10', '2026-12-05')).toBe(false);
    expect(periodoValido('05/12/2026', '2026-12-10')).toBe(false);
  });
});

describe('gantt de ausências', () => {
  const de = '2026-12-01';
  const nome = (id: string) => (id === 'v1' ? 'Ana' : 'Bruno');

  it('recorta o período pela janela e marca aprovada e pedida', () => {
    const itens: ItemCalendario[] = [
      {
        id: 'a',
        vinculoId: 'v1',
        tipo: 'FERIAS',
        inicio: '2026-11-25',
        fim: '2026-12-10',
        situacao: 'PREVISTA',
      },
      {
        id: 'b',
        vinculoId: 'v2',
        tipo: 'FERIAS',
        inicio: '2026-12-20',
        fim: '2026-12-26',
        situacao: 'PEDIDA',
      },
    ];
    const linhas = montarGantt(itens, de, nome);
    expect(linhas.map((l) => l.nome)).toEqual(['Ana', 'Bruno']);
    const [ana] = linhas;
    expect(ana.barras[0].esquerdaPct).toBe(0);
    expect(ana.barras[0].larguraPct).toBeCloseTo((10 / 49) * 100);
    expect(ana.barras[0].situacao).toBe('APROVADA');
    expect(linhas[1].barras[0].situacao).toBe('PEDIDA');
    expect(linhas[1].barras[0].rotuloDentro).toBe(true);
  });

  it('some com recusada e cancelada e deixa o rótulo de fora nas barras curtas', () => {
    const itens: ItemCalendario[] = [
      {
        id: 'r',
        vinculoId: 'v1',
        tipo: 'FERIAS',
        inicio: '2026-12-02',
        fim: '2026-12-09',
        situacao: 'RECUSADA',
      },
      {
        id: 'c',
        vinculoId: 'v1',
        tipo: 'FERIAS',
        inicio: '2026-12-02',
        fim: '2026-12-09',
        situacao: 'CANCELADA',
      },
      {
        id: 'k',
        vinculoId: 'v2',
        tipo: 'ATESTADO',
        inicio: '2026-12-03',
        fim: '2026-12-04',
        situacao: 'REGISTRADA',
      },
    ];
    const linhas = montarGantt(itens, de, nome);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].barras[0].rotuloDentro).toBe(false);
  });

  it('ignora período fora da janela e corta quem começa antes dela', () => {
    const itens: ItemCalendario[] = [
      {
        id: 'antes',
        vinculoId: 'v1',
        tipo: 'FERIAS',
        inicio: '2026-10-01',
        fim: '2026-10-10',
        situacao: 'PREVISTA',
      },
      {
        id: 'corta',
        vinculoId: 'v2',
        tipo: 'FERIAS',
        inicio: '2026-11-20',
        fim: '2026-12-03',
        situacao: 'PREVISTA',
      },
    ];
    const linhas = montarGantt(itens, de, nome);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].barras[0].esquerdaPct).toBe(0);
    expect(linhas[0].barras[0].larguraPct).toBeCloseTo((3 / 49) * 100);
  });

  it('linha hoje só aparece dentro da janela', () => {
    expect(posicaoHoje(de, '2026-12-05')).toBeCloseTo((4.5 / 49) * 100);
    expect(posicaoHoje(de, '2027-02-01')).toBeNull();
  });
});

describe('saldos', () => {
  it('mostra os quatro maiores em ordem decrescente', () => {
    const saldos = [
      { vinculoId: 'a', saldoDias: 5 },
      { vinculoId: 'b', saldoDias: 30 },
      { vinculoId: 'c', saldoDias: 12 },
      { vinculoId: 'd', saldoDias: 20 },
      { vinculoId: 'e', saldoDias: 1 },
    ];
    expect(maioresSaldos(saldos).map((s) => s.vinculoId)).toEqual([
      'b',
      'd',
      'c',
      'a',
    ]);
  });
});

describe('desfazer decisão', () => {
  it('só antes do início do período, no dia civil de São Paulo', () => {
    expect(podeDesfazerDecisao('2026-12-06', '2026-12-05')).toBe(true);
    expect(podeDesfazerDecisao('2026-12-05', '2026-12-05')).toBe(false);
    expect(podeDesfazerDecisao('2026-12-01', '2026-12-05')).toBe(false);
  });

  it('com trilho estreito (celular) leva o rótulo para fora quando a barra não cabe', () => {
    const de = '2026-12-01';
    const item = (id: string, inicio: string, fim: string): ItemCalendario => ({
      id,
      vinculoId: 'v1',
      tipo: 'FERIAS',
      inicio,
      fim,
      situacao: 'PEDIDA',
    });
    const itens = [
      item('sete', '2026-12-01', '2026-12-07'),
      item('treze', '2026-12-01', '2026-12-13'),
      item('quinze', '2026-12-01', '2026-12-15'),
    ];
    // 330 px de trilho (celular 390 px): 7 dias = 47 px, 13 = 87 px, 15 = 101 px.
    const linhas = montarGantt(itens, de, () => 'Ana', 330);
    const barras = Object.fromEntries(
      linhas[0].barras.map((b) => [b.id, b.rotuloDentro]),
    );
    expect(barras).toEqual({ sete: false, treze: false, quinze: true });
  });

  it('sem largura medida, o rótulo cabe a partir de 7 dias (regra do design)', () => {
    const de = '2026-12-01';
    const linhas = montarGantt(
      [
        {
          id: 'sete',
          vinculoId: 'v1',
          tipo: 'FERIAS',
          inicio: '2026-12-01',
          fim: '2026-12-07',
          situacao: 'REGISTRADA',
        },
      ],
      de,
      () => 'Ana',
    );
    expect(linhas[0].barras[0].rotuloDentro).toBe(true);
  });
});
