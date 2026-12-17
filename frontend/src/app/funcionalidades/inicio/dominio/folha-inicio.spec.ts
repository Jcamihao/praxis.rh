import { describe, expect, it } from 'vitest';
import {
  formatarBps,
  formatarCentavos,
  formatarCompetencia,
  mapearEstadoFolha,
  montarLinhasFolha,
  montarVisaoCusto,
  prazoCurto,
  semCompetencia,
} from './folha-inicio';

describe('formatarCompetencia', () => {
  it('escreve o mês por extenso em pt-BR com o ano', () => {
    expect(formatarCompetencia(2026, 11)).toBe('Novembro/2026');
    expect(formatarCompetencia(2027, 1)).toBe('Janeiro/2027');
    expect(formatarCompetencia(2026, 12)).toBe('Dezembro/2026');
  });

  it('mês fora de 1 a 12 vira texto vazio', () => {
    expect(formatarCompetencia(2026, 0)).toBe('');
    expect(formatarCompetencia(2026, 13)).toBe('');
  });
});

describe('formatarBps', () => {
  it('converte pontos-base em porcentagem com vírgula e 2 casas', () => {
    expect(formatarBps(235)).toBe('2,35%');
    expect(formatarBps(1333)).toBe('13,33%');
    expect(formatarBps(0)).toBe('0,00%');
    expect(formatarBps(1)).toBe('0,01%');
    expect(formatarBps(10000)).toBe('100,00%');
  });

  it('null vira travessão', () => {
    expect(formatarBps(null)).toBe('—');
  });
});

describe('formatarCentavos', () => {
  it('converte centavos em reais no padrão pt-BR, com espaço comum depois de R$', () => {
    expect(formatarCentavos(481237)).toBe('R$ 4.812,37');
    expect(formatarCentavos(150)).toBe('R$ 1,50');
    expect(formatarCentavos(0)).toBe('R$ 0,00');
  });

  it('null vira travessão', () => {
    expect(formatarCentavos(null)).toBe('—');
  });
});

describe('mapearEstadoFolha', () => {
  it('cada estado tem rótulo, tom e forma das Folha states', () => {
    expect(mapearEstadoFolha('ABERTA')).toEqual({
      rotulo: 'Aberta',
      tom: 'amarelo',
      forma: 'cheio',
    });
    expect(mapearEstadoFolha('CONSOLIDADA')).toEqual({
      rotulo: 'Consolidada',
      tom: 'azul',
      forma: 'cheio',
    });
    expect(mapearEstadoFolha('CALCULADA')).toEqual({
      rotulo: 'Calculada',
      tom: 'oliva',
      forma: 'cheio',
    });
    expect(mapearEstadoFolha('FECHADA')).toEqual({
      rotulo: 'Fechada',
      tom: 'periwinkle',
      forma: 'quadrado',
    });
  });

  it('estado desconhecido não ganha pílula', () => {
    expect(mapearEstadoFolha('SITUACAO_NOVA')).toBeNull();
    expect(mapearEstadoFolha('')).toBeNull();
  });

  it('sem competência não tem pílula de estado (quem mostra é a pílula de prazo)', () => {
    expect(mapearEstadoFolha('SEM_COMPETENCIA')).toBeNull();
  });
});

describe('semCompetencia', () => {
  it('é verdadeiro só para SEM_COMPETENCIA', () => {
    expect(semCompetencia('SEM_COMPETENCIA')).toBe(true);
    expect(semCompetencia('ABERTA')).toBe(false);
    expect(semCompetencia('ESTADO_DESCONHECIDO')).toBe(false);
  });
});

describe('montarLinhasFolha', () => {
  const base = {
    empresaClienteId: 'e1',
    nome: 'Padaria Trigo Bom Ltda.',
    ano: 2026,
    mes: 11,
    prazo: '2026-12-07',
  };

  it('empresa com competência atrasada: mês por extenso, pílula de estado e prazo', () => {
    const [linha] = montarLinhasFolha([
      { ...base, estado: 'CONSOLIDADA', atrasada: true },
    ]);
    expect(linha).toEqual({
      chave: 'e1',
      nome: 'Padaria Trigo Bom Ltda.',
      competencia: 'Novembro/2026',
      semCompetencia: false,
      marca: { rotulo: 'Consolidada', tom: 'azul', forma: 'cheio' },
      atrasada: 'Atrasada · prazo era 07/12',
    });
  });

  it('empresa no prazo: sem pílula de atraso', () => {
    const [linha] = montarLinhasFolha([
      { ...base, estado: 'FECHADA', atrasada: false },
    ]);
    expect(linha.atrasada).toBeNull();
    expect(linha.marca?.forma).toBe('quadrado');
  });

  it('sem competência: texto próprio, sem pílula de estado nem de atraso', () => {
    const [linha] = montarLinhasFolha([
      { ...base, estado: 'SEM_COMPETENCIA', atrasada: true },
    ]);
    expect(linha.competencia).toBe('Nenhuma competência criada');
    expect(linha.semCompetencia).toBe(true);
    expect(linha.marca).toBeNull();
    expect(linha.atrasada).toBeNull();
  });

  it('estado desconhecido: sem pílula de estado, mas mantém o atraso', () => {
    const [linha] = montarLinhasFolha([
      { ...base, estado: 'ESTADO_NOVO' as never, atrasada: true },
    ]);
    expect(linha.marca).toBeNull();
    expect(linha.atrasada).toBe('Atrasada · prazo era 07/12');
  });

  it('lista vazia vira lista vazia', () => {
    expect(montarLinhasFolha([])).toEqual([]);
  });
});

describe('montarVisaoCusto', () => {
  const custo = {
    competencia: { ano: 2026, mes: 11 },
    empresasNaCompetencia: 5,
    empresasComFolha: 3,
    heCentavos: 481237,
    absenteismoBps: 235,
    rotatividade12mBps: null,
  };

  it('estado parcial: N de M, valor em reais, indicadores e faixa com o texto do design', () => {
    const visao = montarVisaoCusto(custo);
    expect(visao.competencia).toBe('Novembro/2026');
    expect(visao.empresasComFolha).toBe(3);
    expect(visao.empresasNaCompetencia).toBe(5);
    expect(visao.valor).toBe('R$ 4.812,37');
    expect(visao.indicadores).toEqual([
      { rotulo: 'Absenteísmo', valor: '2,35%' },
      { rotulo: 'Rotatividade em 12 meses', valor: '—' },
    ]);
    expect(visao.parcial).toBe(true);
    expect(visao.avisoParcial).toBe(
      'Parcial: só 3 de 5 empresas fecharam este mês.',
    );
    expect(visao.notaSemDados).toBe('');
  });

  it('todas as empresas fecharam: sem faixa parcial', () => {
    const visao = montarVisaoCusto({ ...custo, empresasComFolha: 5 });
    expect(visao.parcial).toBe(false);
    expect(visao.avisoParcial).toBe('');
  });

  it('sem nenhum dado em porcentagem: nota de sem dados', () => {
    const visao = montarVisaoCusto({
      ...custo,
      absenteismoBps: null,
      rotatividade12mBps: null,
    });
    expect(visao.notaSemDados).toBe('Sem dados para calcular.');
    expect(visao.indicadores.map((i) => i.valor)).toEqual(['—', '—']);
  });

  it('arredonda bps no formato do design', () => {
    const visao = montarVisaoCusto({ ...custo, absenteismoBps: 1333 });
    expect(visao.indicadores[0].valor).toBe('13,33%');
  });
});

describe('prazoCurto', () => {
  it('mostra dia e mês de um prazo ISO, sem depender do fuso', () => {
    expect(prazoCurto('2026-12-07')).toBe('07/12');
    expect(prazoCurto('2027-01-05')).toBe('05/01');
  });
});
