import { describe, expect, it } from 'vitest';
import {
  analisarFerias,
  diasDoPeriodo,
  diasEntre,
  hojeSaoPaulo,
  inicioJanela,
  maioresSaldos,
  marcasDoEixo,
  mesesDeVinculo,
  montarGantt,
  periodoValido,
  podeDesfazerDecisao,
  posicaoHoje,
  resumoDoPeriodo,
  validarPedido,
  somarDias,
  type ItemCalendario,
  type PeriodoSaldo,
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

  it('marca as quatro semanas do primeiro mês e o dia 11 do mês seguinte', () => {
    const marcas = marcasDoEixo('2026-12-01');
    expect(marcas.map(({ rotulo }) => rotulo)).toEqual([
      '1 dez',
      '7',
      '14',
      '21',
      '28',
      '1 jan',
      '11',
    ]);
    expect(marcas[5].esquerdaPct).toBeCloseTo((31 / 49) * 100);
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

describe('regras do diálogo Novo pedido', () => {
  const periodo = (fracoes: number, saldo: number): PeriodoSaldo => ({
    aquisitivoInicio: '2022-03-01',
    aquisitivoFim: '2023-02-28',
    direito: 30,
    usado: 30 - saldo,
    previsto: 0,
    saldo,
    fracoes,
  });
  const base = {
    dataAdmissao: '2022-03-10',
    hoje: '2026-12-05',
    inicio: '2027-01-05',
    nDias: 12 as number | null,
    periodos: [periodo(1, 18)],
  };

  it('conta meses inteiros de vínculo', () => {
    expect(mesesDeVinculo('2026-02-10', '2026-12-05')).toBe(9);
    expect(mesesDeVinculo('2026-02-05', '2026-12-05')).toBe(10);
  });

  it('conta dias com as duas pontas e descreve o período', () => {
    expect(diasDoPeriodo('2027-01-05', '2027-01-16')).toBe(12);
    expect(diasDoPeriodo('2027-01-16', '2027-01-05')).toBeNull();
    expect(diasDoPeriodo(null, '2027-01-05')).toBeNull();
    expect(resumoDoPeriodo('2027-01-05', '2027-01-16')).toBe(
      '12 dias corridos · ter, 05/01 a sáb, 16/01',
    );
    expect(resumoDoPeriodo('2027-01-05', '2027-01-05')).toContain(
      '1 dia corrido',
    );
  });

  it('férias dentro das regras: tudo ok, mostra o que sobra', () => {
    const analise = analisarFerias(base);
    expect(analise.regras.every((r) => r.ok)).toBe(true);
    expect(analise.erro).toBe('');
    expect(analise.saldo).toBe(18);
    expect(analise.depois).toBe('Depois deste pedido: 6 dias.');
  });

  it('antes de 12 meses, com 3 períodos, acima de 30 dias ou do saldo', () => {
    expect(
      analisarFerias({ ...base, dataAdmissao: '2026-02-10' }).erro,
    ).toContain('Férias só depois de 12 meses');
    expect(
      analisarFerias({ ...base, periodos: [periodo(3, 18)] }).erro,
    ).toContain('Os 3 períodos');
    expect(
      analisarFerias({ ...base, nDias: 31, periodos: [periodo(0, 30)] }).erro,
    ).toBe('Férias vão até 30 dias. Encurte o período.');
    expect(analisarFerias({ ...base, nDias: 20 }).erro).toBe(
      'O período passa do saldo de férias. Encurte o período.',
    );
  });

  it('sem datas ainda não acusa limite de dias', () => {
    const analise = analisarFerias({ ...base, nDias: null });
    expect(analise.erro).toBe('');
    expect(analise.regras[2].detalhe).toBe('Escolha as datas.');
  });

  it('valida os campos com os textos do design', () => {
    expect(
      validarPedido({
        vinculoId: '',
        inicioBr: '',
        fimBr: '',
        inicio: null,
        fim: null,
      }),
    ).toEqual({
      pessoa: 'Escolha a pessoa.',
      inicio: 'Informe o início.',
      fim: 'Informe o fim.',
    });
    expect(
      validarPedido({
        vinculoId: 'v',
        inicioBr: '31/02/2027',
        fimBr: '10/01/2027',
        inicio: null,
        fim: '2027-01-10',
      }).inicio,
    ).toBe('Data de início inválida. Use dd/mm/aaaa.');
    expect(
      validarPedido({
        vinculoId: 'v',
        inicioBr: '10/01/2027',
        fimBr: '05/01/2027',
        inicio: '2027-01-10',
        fim: '2027-01-05',
      }).fim,
    ).toBe('O fim precisa ser no mesmo dia ou depois do início.');
  });
});
