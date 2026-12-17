import { describe, expect, it } from 'vitest';
import {
  blocosVisiveis,
  desdeDosAbertos,
  formatarSaldoBanco,
  montarCartoes,
  type PanoramaVinculo,
} from './panorama';

const vinculoBase: PanoramaVinculo = {
  vinculoId: 'v1',
  empresaClienteId: 'e1',
  ponto: { saldoBancoMin: 360, qtdPendencias: 1 },
  ferias: { saldoDias: 30, emFerias: false, pedidosPendentes: 0 },
  afastamentos: { abertos: [], ilegiveis: 0 },
};

describe('formatarSaldoBanco', () => {
  it('sinal, horas e minutos com dois dígitos', () => {
    expect(formatarSaldoBanco(360)).toBe('+6:00');
    expect(formatarSaldoBanco(0)).toBe('0:00');
    expect(formatarSaldoBanco(-90)).toBe('-1:30');
    expect(formatarSaldoBanco(65)).toBe('+1:05');
  });
});

describe('blocosVisiveis', () => {
  it('bloco de módulo não contratado (null) não aparece', () => {
    expect(blocosVisiveis(vinculoBase)).toEqual([
      'ponto',
      'ferias',
      'afastamentos',
    ]);
    expect(
      blocosVisiveis({ ...vinculoBase, ferias: null, afastamentos: null }),
    ).toEqual(['ponto']);
  });
});

describe('desdeDosAbertos', () => {
  it('usa o início mais antigo; sem afastamento aberto não há data', () => {
    expect(
      desdeDosAbertos([
        {
          id: 'a',
          especie: 'DOENCA',
          inicio: '2026-12-01',
          fim: null,
          alertaCat: false,
        },
        {
          id: 'b',
          especie: 'DOENCA',
          inicio: '2026-11-20',
          fim: null,
          alertaCat: false,
        },
      ]),
    ).toBe('20/11/2026');
    expect(desdeDosAbertos([])).toBeNull();
  });
});

describe('montarCartoes', () => {
  it('um cartão por vínculo, com textos prontos', () => {
    const cartoes = montarCartoes(
      {
        vinculos: [
          {
            id: 'v1',
            pessoaId: 'p1',
            empresaClienteId: 'e1',
            cargo: 'Dev back-end',
            dataAdmissao: '2024-01-10',
            dataDesligamento: null,
            situacao: 'ATIVO',
            admissaoId: null,
            area: null,
            gestorVinculoId: null,
          },
        ],
        panorama: {
          data: '2026-12-11',
          porVinculo: [
            {
              vinculoId: 'v1',
              empresaClienteId: 'e1',
              ponto: { saldoBancoMin: 360, qtdPendencias: 1 },
              ferias: { saldoDias: 30, emFerias: false, pedidosPendentes: 0 },
              afastamentos: {
                abertos: [
                  {
                    id: 'x',
                    especie: 'ACIDENTE',
                    inicio: '2026-12-01',
                    fim: null,
                    alertaCat: true,
                  },
                ],
                ilegiveis: 0,
              },
            },
          ],
        },
      },
      () => 'Acme Pessoas Ltda',
    );
    expect(cartoes).toEqual([
      {
        vinculoId: 'v1',
        empresa: 'Acme Pessoas Ltda',
        funcao: 'Dev back-end · desde 10/01/2024',
        ponto: { saldo: '+6:00', pendencias: 1 },
        ferias: { emFerias: 'Não', saldo: '30 dias', pedidos: 0 },
        afastamentos: { abertos: 1, desde: '01/12/2026' },
      },
    ]);
  });

  it('módulo desligado (null) deixa o bloco de fora do cartão', () => {
    const cartoes = montarCartoes(
      {
        vinculos: [
          {
            id: 'v2',
            pessoaId: 'p1',
            empresaClienteId: 'e2',
            cargo: 'Garçom',
            dataAdmissao: '2026-05-05',
            dataDesligamento: null,
            situacao: 'ATIVO',
            admissaoId: null,
            area: null,
            gestorVinculoId: null,
          },
        ],
        panorama: {
          data: '2026-12-11',
          porVinculo: [
            {
              vinculoId: 'v2',
              empresaClienteId: 'e2',
              ponto: null,
              ferias: { saldoDias: 15, emFerias: false, pedidosPendentes: 1 },
              afastamentos: null,
            },
          ],
        },
      },
      () => 'Bistrô',
    );
    expect(cartoes[0].ponto).toBeNull();
    expect(cartoes[0].afastamentos).toBeNull();
    expect(
      blocosVisiveis({ ...vinculoBase, ponto: null, afastamentos: null }),
    ).toEqual(['ferias']);
  });
});
