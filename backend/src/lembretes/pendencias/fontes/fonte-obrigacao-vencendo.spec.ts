import type { Obrigacao } from '../../../folha/regras/obrigacoes';
import {
  candidatosDeObrigacoes,
  FonteObrigacaoVencendo,
  type EntradaObrigacoes,
} from './fonte-obrigacao-vencendo';

const FGTS: Obrigacao = {
  codigo: 'FGTS',
  rotulo: 'Recolhimento do FGTS',
  regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 20 },
};
const DCTFWEB: Obrigacao = {
  codigo: 'DCTFWEB',
  rotulo: 'Entrega da DCTFWeb',
  regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 15 },
};
const AVISO: Obrigacao = {
  codigo: 'AVISO_FERIAS',
  rotulo: 'Aviso de ferias ao empregado',
  regra: { tipo: 'DIAS_ANTES_DO_GOZO', dias: 30 },
};

// Hoje = quarta 16/12/2026. FGTS de novembro vence sexta 18/12 (dentro da janela).
function entrada(extra: Partial<EntradaObrigacoes> = {}): EntradaObrigacoes {
  return {
    hoje: '2026-12-16',
    obrigacoes: [FGTS, AVISO],
    diasNaoUteis: [],
    empresaIds: ['emp1'],
    competenciasFechadas: [],
    gozos: [],
    ...extra,
  };
}

const FECHADA_NOV = [{ empresaClienteId: 'emp1', ano: 2026, mes: 11 }];

describe('candidatosDeObrigacoes', () => {
  it('gera uma pendencia por empresa para obrigacao mensal dentro da janela', () => {
    expect(
      candidatosDeObrigacoes(entrada({ empresaIds: ['emp1', 'emp2'] })),
    ).toEqual([
      {
        chave: 'OBRIG:emp1:FGTS:2026-11',
        empresaClienteId: 'emp1',
        titulo: 'Recolhimento do FGTS vence em 18/12/2026',
        venceEm: '2026-12-18',
      },
      {
        chave: 'OBRIG:emp2:FGTS:2026-11',
        empresaClienteId: 'emp2',
        titulo: 'Recolhimento do FGTS vence em 18/12/2026',
        venceEm: '2026-12-18',
      },
    ]);
  });

  it('competencia FECHADA bloqueia o FGTS do mes de referencia', () => {
    expect(
      candidatosDeObrigacoes(entrada({ competenciasFechadas: FECHADA_NOV })),
    ).toEqual([]);
  });

  it('competencia FECHADA NAO bloqueia a DCTFWeb do mesmo mes', () => {
    const candidatos = candidatosDeObrigacoes(
      entrada({
        hoje: '2026-12-13',
        obrigacoes: [FGTS, DCTFWEB],
        competenciasFechadas: FECHADA_NOV,
      }),
    );
    expect(candidatos.map((c) => c.chave)).toEqual([
      'OBRIG:emp1:DCTFWEB:2026-11',
    ]);
    expect(candidatos[0].venceEm).toBe('2026-12-15');
  });

  it('sem FECHADA, FGTS e DCTFWeb geram as duas pendencias', () => {
    const candidatos = candidatosDeObrigacoes(
      entrada({ hoje: '2026-12-13', obrigacoes: [FGTS, DCTFWEB] }),
    );
    expect(candidatos.map((c) => c.chave).sort()).toEqual([
      'OBRIG:emp1:DCTFWEB:2026-11',
      'OBRIG:emp1:FGTS:2026-11',
    ]);
  });

  it('competencia fechada de outra empresa nao bloqueia esta', () => {
    const candidatos = candidatosDeObrigacoes(
      entrada({
        competenciasFechadas: [
          { empresaClienteId: 'outra', ano: 2026, mes: 11 },
        ],
      }),
    );
    expect(candidatos).toHaveLength(1);
  });

  it('vencimento fora da janela de 7 dias nao entra', () => {
    expect(candidatosDeObrigacoes(entrada({ hoje: '2026-12-10' }))).toEqual([]);
  });

  it('vencido nao entra', () => {
    expect(candidatosDeObrigacoes(entrada({ hoje: '2026-12-19' }))).toEqual([]);
  });

  it('gozo previsto gera uma pendencia por ferias, com chave da ausencia', () => {
    const candidatos = candidatosDeObrigacoes(
      entrada({
        obrigacoes: [AVISO],
        gozos: [
          {
            ausenciaId: 'aus1',
            vinculoId: 'v1',
            empresaClienteId: 'emp1',
            inicio: '2027-01-16',
          },
          {
            ausenciaId: 'aus2',
            vinculoId: 'v2',
            empresaClienteId: 'emp1',
            inicio: '2027-01-25',
          },
        ],
      }),
    );
    expect(candidatos).toEqual([
      {
        chave: 'OBRIG:emp1:AVISO_FERIAS:aus1',
        empresaClienteId: 'emp1',
        vinculoId: 'v1',
        titulo: 'Aviso de ferias ao empregado vence em 17/12/2026',
        venceEm: '2026-12-17',
      },
    ]);
  });

  it('sem obrigacoes nao ha pendencia', () => {
    expect(candidatosDeObrigacoes(entrada({ obrigacoes: [] }))).toEqual([]);
  });
});

describe('FonteObrigacaoVencendo', () => {
  const relogio = () => new Date('2026-12-16T12:00:00Z');

  it('sem FOLHA ligada nao toca o banco e nao coleta nada', async () => {
    const tenant = {
      run: (_id: string, fn: (tx: unknown) => unknown) =>
        Promise.resolve(fn({})),
    };
    const modulos = { estaAtivo: () => Promise.resolve(false) };
    const fonte = new FonteObrigacaoVencendo(
      tenant as never,
      modulos as never,
      relogio,
    );
    expect(await fonte.coletar('esc1')).toEqual({
      candidatos: [],
      completa: true,
    });
  });

  it('so consulta empresa com vinculo ativo (sem dataDesligamento)', async () => {
    const consultas: { empresaWhere?: unknown } = {};
    const tx = {
      tabelaLegal: {
        findMany: () =>
          Promise.resolve([{ parametros: { obrigacoes: [FGTS] } }]),
      },
      diaNaoUtil: { findMany: () => Promise.resolve([]) },
      empresaCliente: {
        findMany: (args: { where: unknown }) => {
          consultas.empresaWhere = args.where;
          return Promise.resolve([]);
        },
      },
      competenciaFolha: { findMany: () => Promise.resolve([]) },
      ausencia: { findMany: () => Promise.resolve([]) },
    };
    const tenant = {
      run: (_id: string, fn: (t: unknown) => unknown) =>
        Promise.resolve(fn(tx)),
    };
    const modulos = { estaAtivo: () => Promise.resolve(true) };
    const fonte = new FonteObrigacaoVencendo(
      tenant as never,
      modulos as never,
      relogio,
    );
    expect(await fonte.coletar('esc1')).toEqual({
      candidatos: [],
      completa: true,
    });
    expect(consultas.empresaWhere).toEqual({
      escritorioId: 'esc1',
      vinculos: { some: { dataDesligamento: null } },
    });
  });
});
