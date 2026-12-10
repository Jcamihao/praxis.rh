import { randomBytes, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { cifrarEspecie } from '../ferias/ausencia-base';
import { EstabilidadeRepositorio } from './estabilidade.repositorio';

const MASTER = randomBytes(32).toString('hex');
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VIN = '33333333-4444-4555-8666-777777777777';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const MOTIVO = 'motivo da justa causa em texto puro de teste';

function criptoReal(): CriptografiaService {
  delete process.env.PRAXIS_RH_MASTER_KEYS;
  delete process.env.PRAXIS_RH_MASTER_KEY_ATUAL;
  process.env.PRAXIS_RH_MASTER_KEY = MASTER;
  return new CriptografiaService();
}

// Linha de Ausencia como o banco devolve: especie CIFRADA com o AAD da propria linha.
function linhaLicenca(
  cripto: CriptografiaService,
  especieClara: string | null,
  situacao: string,
  inicio = '2026-03-01',
  fim = '2026-04-30',
) {
  const id = randomUUID();
  return {
    id,
    especie:
      especieClara === null
        ? null
        : cifrarEspecie(cripto, ESC, id, especieClara),
    situacao,
    inicio: new Date(`${inicio}T00:00:00Z`),
    fim: new Date(`${fim}T00:00:00Z`),
  };
}

function montar(linhas: unknown[] = []) {
  const cripto = criptoReal();
  const tx = {
    ausencia: { findMany: jest.fn(() => Promise.resolve(linhas)) },
    desligamentoExcecao: {
      create: jest.fn(({ data }: { data: object }) =>
        Promise.resolve({ ...data }),
      ),
      findMany: jest.fn<Promise<unknown[]>, []>(() => Promise.resolve([])),
    },
  };
  const repo = new EstabilidadeRepositorio(cripto);
  return { repo, tx, cripto };
}

describe('EstabilidadeRepositorio.janelas (especie cifrada)', () => {
  it('consulta filtra no banco: escritorio, vinculo, LICENCA, PREVISTA e REGISTRADA, especie preenchida', async () => {
    const { repo, tx } = montar();
    await repo.janelas(tx as never, ESC, VIN);
    expect(tx.ausencia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          escritorioId: ESC,
          vinculoId: VIN,
          tipo: 'LICENCA',
          situacao: { in: ['PREVISTA', 'REGISTRADA'] },
          especie: { not: null },
        },
      }),
    );
  });

  it('licenca MATERNIDADE PREVISTA (especie cifrada) gera janela', async () => {
    const { repo, tx, cripto } = montar();
    tx.ausencia.findMany.mockResolvedValueOnce([
      linhaLicenca(cripto, 'MATERNIDADE', 'PREVISTA'),
    ]);
    expect(await repo.janelas(tx as never, ESC, VIN)).toEqual([
      {
        inicio: '2026-03-01',
        fim: '2026-04-30',
        estabilidadeAte: '2026-09-30',
      },
    ]);
  });

  it('licenca MATERNIDADE REGISTRADA (especie cifrada) gera janela', async () => {
    const { repo, tx, cripto } = montar();
    tx.ausencia.findMany.mockResolvedValueOnce([
      linhaLicenca(cripto, 'MATERNIDADE', 'REGISTRADA'),
    ]);
    expect(await repo.janelas(tx as never, ESC, VIN)).toHaveLength(1);
  });

  it.each([['PEDIDA'], ['RECUSADA'], ['CANCELADA']])(
    'situacao %s nao gera janela',
    async (situacao) => {
      const { repo, tx, cripto } = montar();
      tx.ausencia.findMany.mockResolvedValueOnce([
        linhaLicenca(cripto, 'MATERNIDADE', situacao),
      ]);
      expect(await repo.janelas(tx as never, ESC, VIN)).toEqual([]);
    },
  );

  it('especie OUTRA cifrada nao gera janela', async () => {
    const { repo, tx, cripto } = montar();
    tx.ausencia.findMany.mockResolvedValueOnce([
      linhaLicenca(cripto, 'OUTRA', 'REGISTRADA'),
    ]);
    expect(await repo.janelas(tx as never, ESC, VIN)).toEqual([]);
  });

  it('o valor de especie que chega ao repositorio nao e texto puro', () => {
    const { cripto } = montar();
    const linha = linhaLicenca(cripto, 'MATERNIDADE', 'PREVISTA');
    expect(linha.especie).not.toContain('MATERNIDADE');
    expect(linha.especie?.startsWith('v1.')).toBe(true);
  });

  it('ciphertext corrompido = erro (fail-closed), nunca "sem janela"', async () => {
    const { repo, tx, cripto } = montar();
    const linha = linhaLicenca(cripto, 'MATERNIDADE', 'REGISTRADA');
    tx.ausencia.findMany.mockResolvedValueOnce([
      { ...linha, especie: 'v1.k1.AAAA.BBBB.CCCC' },
    ]);
    await expect(repo.janelas(tx as never, ESC, VIN)).rejects.toThrow();
  });

  it('especie cifrada de outra ausencia (AAD de outro id) = erro, nunca "sem janela"', async () => {
    const { repo, tx, cripto } = montar();
    const outra = linhaLicenca(cripto, 'MATERNIDADE', 'REGISTRADA');
    const id = randomUUID();
    tx.ausencia.findMany.mockResolvedValueOnce([
      { ...outra, id, especie: outra.especie },
    ]);
    await expect(repo.janelas(tx as never, ESC, VIN)).rejects.toThrow();
  });
});

describe('EstabilidadeRepositorio.gravarExcecao', () => {
  it('motivo gravado cifrado com AAD do proprio id e decifra de volta', async () => {
    const { repo, tx, cripto } = montar();
    await repo.gravarExcecao(tx as never, {
      escritorioId: ESC,
      vinculoId: VIN,
      criadoPorId: USR,
      dataDesligamento: '2026-09-15',
      janelaFim: '2026-09-30',
      motivo: MOTIVO,
    });
    const { data } = tx.desligamentoExcecao.create.mock.calls[0][0] as {
      data: { id: string; motivo: string };
    };
    expect(data.motivo).not.toContain(MOTIVO);
    expect(
      cripto.decifrar(
        ESC,
        data.motivo,
        `DesligamentoExcecao|motivo|${data.id}|${ESC}`,
      ),
    ).toBe(MOTIVO);
  });
});

describe('EstabilidadeRepositorio.listarExcecoes', () => {
  it('decifra o motivo de cada linha', async () => {
    const { repo, tx, cripto } = montar();
    const id = randomUUID();
    const motivo = cripto.cifrar(
      ESC,
      MOTIVO,
      `DesligamentoExcecao|motivo|${id}|${ESC}`,
    );
    tx.desligamentoExcecao.findMany.mockResolvedValueOnce([
      linhaExcecao(id, motivo),
    ]);
    const lista = await repo.listarExcecoes(tx as never, ESC, VIN);
    expect(lista[0]).toMatchObject({ id, motivo: MOTIVO, ilegivel: false });
  });

  it('motivo ilegivel: devolve motivo null e ilegivel true, o resto segue e o log nao traz dado pessoal', async () => {
    const { repo, tx, cripto } = montar();
    const boa = randomUUID();
    const ruim = randomUUID();
    tx.desligamentoExcecao.findMany.mockResolvedValueOnce([
      linhaExcecao(ruim, 'v1.k1.AAAA.BBBB.CCCC'),
      linhaExcecao(
        boa,
        cripto.cifrar(ESC, MOTIVO, `DesligamentoExcecao|motivo|${boa}|${ESC}`),
      ),
    ]);
    const aviso = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const lista = await repo.listarExcecoes(tx as never, ESC, VIN);
    expect(lista.map((l) => [l.id, l.motivo, l.ilegivel])).toEqual([
      [ruim, null, true],
      [boa, MOTIVO, false],
    ]);
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(aviso.mock.calls)).not.toContain(MOTIVO);
    expect(JSON.stringify(aviso.mock.calls)).not.toContain('CCCC');
    aviso.mockRestore();
  });
});

function linhaExcecao(id: string, motivo: string) {
  return {
    id,
    tipo: 'ESTABILIDADE_MATERNIDADE',
    motivo,
    dataDesligamento: new Date('2026-09-15T00:00:00Z'),
    janelaFim: new Date('2026-09-30T00:00:00Z'),
    criadoPorId: USR,
    criadoEm: new Date('2026-09-15T12:00:00Z'),
  };
}
