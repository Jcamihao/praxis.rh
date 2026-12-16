import type { LinhaCalculada } from './motor';
import type { SnapshotConsolidado } from './entrada';
import {
  aplicarAusenciaHipotetica,
  diferencaDeLinhas,
  mesesDoIntervalo,
} from './estimativa-reflexo';

const linha = (
  verbas: { codigo: string; evento: 'PROVENTO' | 'DEDUCAO'; valor: number }[],
): LinhaCalculada => ({
  verbas,
  baseInss: 0,
  baseIrrf: 0,
  baseFgts: 0,
  proventos: 0,
  deducoes: 0,
  liquido: 0,
  avisos: [],
});

const snapshotBase = (): SnapshotConsolidado => ({
  vinculoId: 'v1',
  horasTrabalhadasMinutos: 0,
  minutosHe50: 0,
  minutosHe100: 0,
  minutosNoturnos: 0,
  faltasInjustificadas: 0,
  faltasComAtestado: 0,
  faltasDescartadas: 0,
  atrasosMinutos: 0,
  bancoHorasMinutos: 0,
  diasRepousoMes: 4,
  diasUteisMes: 22,
  diasUteisTrabalhados: 22,
  ferias: null,
  afastamentos: [],
});

describe('diferencaDeLinhas', () => {
  it('falta a mais: VT e INSS caem e DSR liquido cai (valores em centavos)', () => {
    const sem = linha([
      { codigo: 'DSR_HE', evento: 'PROVENTO', valor: 0 },
      { codigo: 'VT', evento: 'DEDUCAO', valor: 18000 },
      { codigo: 'INSS', evento: 'DEDUCAO', valor: 30000 },
    ]);
    const com = linha([
      { codigo: 'DSR_FALTA', evento: 'DEDUCAO', valor: 27273 },
      { codigo: 'VT', evento: 'DEDUCAO', valor: 16500 },
      { codigo: 'INSS', evento: 'DEDUCAO', valor: 27500 },
    ]);
    expect(diferencaDeLinhas(com, sem)).toEqual({
      deltaDsrCentavos: -27273,
      deltaVtCentavos: -1500,
      deltaInssCentavos: -2500,
    });
  });

  it('DSR de HE entra no delta do DSR (sem HE o delta seria zero)', () => {
    const sem = linha([{ codigo: 'DSR_HE', evento: 'PROVENTO', valor: 5000 }]);
    const com = linha([{ codigo: 'DSR_HE', evento: 'PROVENTO', valor: 6000 }]);
    expect(diferencaDeLinhas(com, sem).deltaDsrCentavos).toBe(1000);
  });

  it('linhas iguais dao deltas zero', () => {
    const verbas = [
      { codigo: 'VT', evento: 'DEDUCAO' as const, valor: 18000 },
      { codigo: 'DSR_HE', evento: 'PROVENTO' as const, valor: 5000 },
    ];
    expect(diferencaDeLinhas(linha(verbas), linha(verbas))).toEqual({
      deltaDsrCentavos: 0,
      deltaVtCentavos: 0,
      deltaInssCentavos: 0,
    });
  });
});

describe('aplicarAusenciaHipotetica', () => {
  it('falta conta so os dias uteis do pedido', () => {
    const out = aplicarAusenciaHipotetica(
      snapshotBase(),
      { tipo: 'FALTA', dias: ['2026-03-07', '2026-03-08', '2026-03-09'] },
      ['2026-03-07', '2026-03-09'],
    );
    expect(out.faltasInjustificadas).toBe(2);
  });

  it('ferias sem snapshot de ferias cria o bloco com abono zero', () => {
    const out = aplicarAusenciaHipotetica(
      snapshotBase(),
      { tipo: 'FERIAS', periodo: { inicio: '2026-03-02', fim: '2026-03-06' } },
      [],
    );
    expect(out.ferias).toEqual({
      abonoDias: 0,
      ausenciasPeriodoAquisitivo: 0,
      periodos: [{ inicio: '2026-03-02', fim: '2026-03-06' }],
    });
  });
});

describe('mesesDoIntervalo', () => {
  it('pedido que cruza dois meses vira duas competencias com seus trechos', () => {
    expect(mesesDoIntervalo('2026-01-30', '2026-02-02')).toEqual([
      { ano: 2026, mes: 1, de: '2026-01-30', ate: '2026-01-31' },
      { ano: 2026, mes: 2, de: '2026-02-01', ate: '2026-02-02' },
    ]);
  });

  it('pedido dentro de um mes devolve uma competencia', () => {
    expect(mesesDoIntervalo('2026-02-10', '2026-02-12')).toEqual([
      { ano: 2026, mes: 2, de: '2026-02-10', ate: '2026-02-12' },
    ]);
  });
});
