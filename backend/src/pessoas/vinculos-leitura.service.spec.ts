import { UnprocessableEntityException } from '@nestjs/common';
import { LIMITE_VINCULOS } from '../ponto/ponto-leitura';
import { VinculosLeituraService } from './vinculos-leitura.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const EMP = '22222222-3333-4444-8555-666666666666';

function montar() {
  const pessoas = { lerNomes: jest.fn(() => Promise.resolve(new Map())) };
  const tx = {
    vinculo: {
      findMany: jest.fn((): Promise<unknown[]> => Promise.resolve([])),
    },
  };
  const servico = new VinculosLeituraService(pessoas as never);
  return { servico, tx, pessoas };
}

describe('VinculosLeituraService.ativos', () => {
  it('filtra pelo escritorio e pela empresa, pega no maximo teto + 1 e le so colunas nao sensiveis', async () => {
    const { servico, tx } = montar();
    await servico.ativos(tx as never, ESC, '2026-06-01', EMP);
    const arg = tx.vinculo.findMany.mock.calls[0] as unknown as [
      { where: Record<string, unknown>; take: number; select: object },
    ];
    expect(arg[0].where).toMatchObject({
      escritorioId: ESC,
      empresaClienteId: EMP,
    });
    expect(arg[0].take).toBe(LIMITE_VINCULOS + 1);
    expect(Object.keys(arg[0].select).sort()).toEqual(
      [
        'area',
        'cargo',
        'dataAdmissao',
        'empresaClienteId',
        'gestorVinculoId',
        'id',
        'pessoaId',
      ].sort(),
    );
  });

  it('um acima do teto = 422, sem decifrar nome; no teto passam', async () => {
    const { servico, tx, pessoas } = montar();
    const linha = (i: number) => ({
      id: String(i),
      pessoaId: String(i),
      empresaClienteId: EMP,
      cargo: 'x',
      dataAdmissao: new Date('2026-01-01T00:00:00Z'),
      area: null,
      gestorVinculoId: null,
    });
    tx.vinculo.findMany.mockResolvedValueOnce(
      Array.from({ length: LIMITE_VINCULOS + 1 }, (_, i) => linha(i)),
    );
    await expect(
      servico.ativos(tx as never, ESC, '2026-06-01'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(pessoas.lerNomes).not.toHaveBeenCalled();
    tx.vinculo.findMany.mockResolvedValueOnce(
      Array.from({ length: LIMITE_VINCULOS }, (_, i) => linha(i)),
    );
    const ok = await servico.ativos(tx as never, ESC, '2026-06-01');
    expect(ok).toHaveLength(LIMITE_VINCULOS);
    expect(ok[0].dataAdmissao).toBe('2026-01-01');
  });
});

describe('VinculosLeituraService.nomesDeVinculos', () => {
  it('em lote: 1 consulta de vinculos (com escritorio) e 1 de nomes, ids repetidos uma vez so', async () => {
    const { servico, tx, pessoas } = montar();
    tx.vinculo.findMany.mockResolvedValueOnce([
      { id: 'v1', pessoaId: 'p1' },
      { id: 'v2', pessoaId: 'p1' },
    ]);
    pessoas.lerNomes.mockResolvedValueOnce(new Map([['p1', 'Ana']]));
    const mapa = await servico.nomesDeVinculos(tx as never, ESC, [
      'v1',
      'v2',
      'v1',
    ]);
    expect(tx.vinculo.findMany).toHaveBeenCalledTimes(1);
    expect(tx.vinculo.findMany.mock.calls[0]).toMatchObject([
      { where: { escritorioId: ESC, id: { in: ['v1', 'v2'] } } },
    ]);
    expect(pessoas.lerNomes).toHaveBeenCalledTimes(1);
    expect(pessoas.lerNomes).toHaveBeenCalledWith(tx, ESC, ['p1']);
    expect(mapa.get('v2')).toEqual({ pessoaId: 'p1', nome: 'Ana' });
  });

  it('nome decifrado nunca vai para console', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const { servico, tx, pessoas } = montar();
      tx.vinculo.findMany.mockResolvedValueOnce([{ id: 'v1', pessoaId: 'p1' }]);
      pessoas.lerNomes.mockResolvedValueOnce(new Map([['p1', 'Ana Segredo']]));
      await servico.nomesDeVinculos(tx as never, ESC, ['v1']);
      for (const e of espioes) expect(e).not.toHaveBeenCalled();
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });

  it('sem ids: nenhuma consulta', async () => {
    const { servico, tx, pessoas } = montar();
    expect((await servico.nomesDeVinculos(tx as never, ESC, [])).size).toBe(0);
    expect(tx.vinculo.findMany).not.toHaveBeenCalled();
    expect(pessoas.lerNomes).not.toHaveBeenCalled();
  });
});
