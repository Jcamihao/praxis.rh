import { NotFoundException } from '@nestjs/common';
import { PainelPessoasService } from './painel-pessoas.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const EMP = '22222222-3333-4444-8555-666666666666';
// 01:00Z de 2/jun ainda e 22:00 de 1/jun em Sao Paulo.
const AGORA = new Date('2026-06-02T01:00:00Z');

const ativo = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  pessoaId: 'p-' + id,
  empresaClienteId: EMP,
  cargo: 'Analista',
  dataAdmissao: '2025-01-02',
  area: null,
  gestorVinculoId: null,
  ...over,
});

function montar(opcoes: {
  ponto?: boolean;
  ferias?: boolean;
  ativos?: unknown[];
  empresa?: unknown;
  dia?: unknown[];
}) {
  const ponto = opcoes.ponto ?? true;
  const ferias = opcoes.ferias ?? true;
  const tx = {
    empresaCliente: {
      findFirst: jest.fn(() =>
        Promise.resolve('empresa' in opcoes ? opcoes.empresa : { id: EMP }),
      ),
    },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const modulos = {
    estaAtivo: jest.fn((_tx: unknown, _e: string, m: string) =>
      Promise.resolve(m === 'PONTO' ? ponto : ferias),
    ),
  };
  const ativos = opcoes.ativos ?? [ativo('v1'), ativo('v2'), ativo('v3')];
  const leitura = {
    ativos: jest.fn(() => Promise.resolve(ativos)),
    nomesDeVinculos: jest.fn(() =>
      Promise.resolve(
        new Map(
          (ativos as { id: string }[]).map((a) => [
            a.id,
            { pessoaId: 'p-' + a.id, nome: 'Nome ' + a.id },
          ]),
        ),
      ),
    ),
  };
  const painelHoje = {
    hoje: jest.fn(() =>
      Promise.resolve({
        itens: opcoes.dia ?? [
          {
            vinculoId: 'v1',
            situacao: 'PRESENTE',
            entrada: '08:00',
            atrasoMin: 0,
          },
          {
            vinculoId: 'v2',
            situacao: 'ATRASADO',
            entrada: '09:30',
            atrasoMin: 90,
          },
          { vinculoId: 'v3', situacao: 'AUSENTE', entrada: null, atrasoMin: 0 },
        ],
      }),
    ),
  };
  const bancoHoras = {
    equipe: jest.fn(() =>
      Promise.resolve({ itens: [{ vinculoId: 'v1', saldoMin: 45 }] }),
    ),
  };
  const saldoFerias = {
    saldosEmLote: jest.fn(() => Promise.resolve(new Map([['v1', 12]]))),
  };
  const servico = new PainelPessoasService(
    tenant as never,
    modulos as never,
    leitura as never,
    painelHoje as never,
    bancoHoras as never,
    saldoFerias as never,
    () => AGORA,
  );
  return { servico, tx, leitura, painelHoje, bancoHoras, saldoFerias };
}

describe('PainelPessoasService', () => {
  it('usa o dia de Sao Paulo, nao o de UTC', async () => {
    const { servico, leitura, saldoFerias } = montar({});
    const r = await servico.painel(ESC, {});
    expect(r.data).toBe('2026-06-01');
    expect((leitura.ativos.mock.calls[0] as unknown[])[3]).toBeUndefined();
    expect((leitura.ativos.mock.calls[0] as unknown[])[2]).toBe('2026-06-01');
    expect((saldoFerias.saldosEmLote.mock.calls[0] as unknown[])[3]).toBe(
      '2026-06-01',
    );
  });

  it('empresaClienteId: confere no escritorio antes de tudo; de outro escritorio = 404 e nada mais e lido', async () => {
    const { servico, tx, leitura, painelHoje } = montar({ empresa: null });
    await expect(
      servico.painel(ESC, { empresaClienteId: EMP }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.empresaCliente.findFirst.mock.calls[0]).toMatchObject([
      { where: { id: EMP, escritorioId: ESC } },
    ]);
    expect(leitura.ativos).not.toHaveBeenCalled();
    expect(painelHoje.hoje).not.toHaveBeenCalled();
    const erro = await servico
      .painel(ESC, { empresaClienteId: EMP })
      .catch((e: Error) => e);
    expect((erro as Error).message).toBe('nao encontrado');
    expect((erro as Error).message).not.toContain(EMP);
  });

  it('empresaClienteId valida repassa o filtro ao Ponto e aos vinculos', async () => {
    const { servico, leitura, painelHoje, bancoHoras } = montar({});
    await servico.painel(ESC, { empresaClienteId: EMP });
    expect((leitura.ativos.mock.calls[0] as unknown[])[3]).toBe(EMP);
    expect(painelHoje.hoje).toHaveBeenCalledWith(ESC, EMP);
    expect(bancoHoras.equipe).toHaveBeenCalledWith(ESC, EMP);
  });

  it('contadores contam todos os ativos; o filtro de situacao so encolhe a lista', async () => {
    const { servico } = montar({});
    const r = await servico.painel(ESC, { situacao: 'ATRASADO' });
    expect(r.contadores).toEqual({
      todos: 3,
      naEmpresa: 2,
      atrasados: 1,
      ausentes: 1,
      emFerias: 0,
    });
    expect(r.areas.flatMap((a) => a.itens.map((i) => i.vinculoId))).toEqual([
      'v2',
    ]);
  });

  it('busca tambem nao mexe nos contadores', async () => {
    const { servico } = montar({});
    const r = await servico.painel(ESC, { busca: 'zzz' });
    expect(r.contadores.todos).toBe(3);
    expect(r.areas).toEqual([]);
  });

  it('item: so os campos do contrato, sem CPF, RG, telefone ou endereco', async () => {
    const { servico } = montar({
      ativos: [ativo('v1', { gestorVinculoId: 'v2' }), ativo('v2')],
      dia: [],
    });
    const r = await servico.painel(ESC, {});
    const item = r.areas[0].itens[0];
    expect(Object.keys(item).sort()).toEqual(
      [
        'area',
        'atrasoMin',
        'bancoHorasMin',
        'cargo',
        'dataAdmissao',
        'entrada',
        'gestor',
        'nome',
        'pessoaId',
        'saldoFeriasDias',
        'situacaoDia',
        'vinculoId',
      ].sort(),
    );
    expect(item.gestor).toEqual({ vinculoId: 'v2', nome: 'Nome v2' });
  });

  it('nomes (incluindo os dos gestores) em uma leitura so', async () => {
    const { servico, leitura } = montar({
      ativos: [ativo('v1', { gestorVinculoId: 'v2' }), ativo('v2')],
      dia: [],
    });
    await servico.painel(ESC, {});
    expect(leitura.nomesDeVinculos).toHaveBeenCalledTimes(1);
    expect((leitura.nomesDeVinculos.mock.calls[0] as unknown[])[2]).toEqual([
      'v1',
      'v2',
      'v2',
    ]);
  });

  it('PONTO desligado: nao chama o Ponto, campos e contadores do ponto nulos', async () => {
    const { servico, painelHoje, bancoHoras } = montar({ ponto: false });
    const r = await servico.painel(ESC, {});
    expect(painelHoje.hoje).not.toHaveBeenCalled();
    expect(bancoHoras.equipe).not.toHaveBeenCalled();
    expect(r.contadores).toMatchObject({
      todos: 3,
      naEmpresa: null,
      atrasados: null,
      ausentes: null,
    });
    const i = r.areas[0].itens[0];
    expect(i).toMatchObject({
      situacaoDia: null,
      entrada: null,
      atrasoMin: null,
      bancoHorasMin: null,
    });
  });

  it('FERIAS desligado: nao le saldo, saldo e emFerias nulos', async () => {
    const { servico, saldoFerias } = montar({ ferias: false });
    const r = await servico.painel(ESC, {});
    expect(saldoFerias.saldosEmLote).not.toHaveBeenCalled();
    expect(r.contadores.emFerias).toBeNull();
    expect(r.areas[0].itens[0].saldoFeriasDias).toBeNull();
  });

  it('dia nao util (NAO_UTIL) nao conta como ausente', async () => {
    const { servico } = montar({
      dia: [
        { vinculoId: 'v1', situacao: 'NAO_UTIL', entrada: null, atrasoMin: 0 },
        { vinculoId: 'v2', situacao: 'NAO_UTIL', entrada: null, atrasoMin: 0 },
        { vinculoId: 'v3', situacao: 'NAO_UTIL', entrada: null, atrasoMin: 0 },
      ],
    });
    const r = await servico.painel(ESC, {});
    expect(r.contadores.ausentes).toBe(0);
    expect(r.areas[0].itens[0].situacaoDia).toBeNull();
  });
});
