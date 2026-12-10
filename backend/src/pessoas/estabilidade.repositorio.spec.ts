import { randomUUID } from 'node:crypto';
import type { CriptografiaService } from '../criptografia/criptografia.service';
import { EstabilidadeRepositorio } from './estabilidade.repositorio';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VIN = '33333333-4444-4555-8666-777777777777';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const MOTIVO = 'motivo da justa causa em texto puro de teste';

function montar(ausencias: unknown[] = []) {
  const tx = {
    ausencia: { findMany: jest.fn(() => Promise.resolve(ausencias)) },
    desligamentoExcecao: {
      create: jest.fn(({ data }: { data: object }) =>
        Promise.resolve({ ...data }),
      ),
      findMany: jest.fn<Promise<unknown[]>, []>(() => Promise.resolve([])),
    },
  };
  const cripto = {
    cifrar: jest.fn((_e: string, texto: string, aad: string) => `CIF[${aad}]`),
    decifrar: jest.fn((_e: string, _v: string, aad: string) => `PLANO[${aad}]`),
  };
  const repo = new EstabilidadeRepositorio(
    cripto as unknown as CriptografiaService,
  );
  return { repo, tx, cripto };
}

const licenca = (inicio: string, fim: string, situacao = 'REGISTRADA') => ({
  tipo: 'LICENCA',
  especie: 'MATERNIDADE',
  situacao,
  inicio: new Date(`${inicio}T00:00:00Z`),
  fim: new Date(`${fim}T00:00:00Z`),
});

describe('EstabilidadeRepositorio.janelas', () => {
  it('le so do escritorio e do vinculo pedidos', async () => {
    const { repo, tx } = montar();
    await repo.janelas(tx as never, ESC, VIN);
    expect(tx.ausencia.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { escritorioId: ESC, vinculoId: VIN, tipo: 'LICENCA' },
      }),
    );
  });

  it('devolve a janela da licenca registrada e ignora a cancelada', async () => {
    const { repo, tx } = montar([
      licenca('2026-03-01', '2026-04-30'),
      licenca('2026-06-01', '2026-07-31', 'CANCELADA'),
    ]);
    expect(await repo.janelas(tx as never, ESC, VIN)).toEqual([
      {
        inicio: '2026-03-01',
        fim: '2026-04-30',
        estabilidadeAte: '2026-09-30',
      },
    ]);
  });
});

describe('EstabilidadeRepositorio.gravarExcecao', () => {
  it('cifra o motivo com AAD do proprio id e grava so o cifrado', async () => {
    const { repo, tx, cripto } = montar();
    const gravada = await repo.gravarExcecao(tx as never, {
      escritorioId: ESC,
      vinculoId: VIN,
      criadoPorId: USR,
      dataDesligamento: '2026-09-15',
      janelaFim: '2026-09-30',
      motivo: MOTIVO,
    });
    const { data } = tx.desligamentoExcecao.create.mock.calls[0][0] as {
      data: { id: string; motivo: string; tipo: string; janelaFim: Date };
    };
    expect(cripto.cifrar).toHaveBeenCalledWith(
      ESC,
      MOTIVO,
      `DesligamentoExcecao|motivo|${data.id}|${ESC}`,
    );
    expect(data.motivo).toBe(
      `CIF[DesligamentoExcecao|motivo|${data.id}|${ESC}]`,
    );
    expect(JSON.stringify(data)).not.toContain(MOTIVO);
    expect(data.tipo).toBe('ESTABILIDADE_MATERNIDADE');
    expect(gravada).toEqual({
      id: data.id,
      tipo: 'ESTABILIDADE_MATERNIDADE',
      janelaFim: '2026-09-30',
    });
  });

  it('o id usado no AAD e o mesmo id gravado (gerado antes de cifrar)', async () => {
    const { repo, tx } = montar();
    await repo.gravarExcecao(tx as never, {
      escritorioId: ESC,
      vinculoId: VIN,
      criadoPorId: USR,
      dataDesligamento: '2026-09-15',
      janelaFim: '2026-09-30',
      motivo: MOTIVO,
    });
    const { data } = tx.desligamentoExcecao.create.mock.calls[0][0] as {
      data: { id: string };
    };
    expect(data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(randomUUID()).not.toBe(data.id);
  });
});

describe('EstabilidadeRepositorio.listarExcecoes', () => {
  it('decifra o motivo com o AAD de cada linha', async () => {
    const { repo, tx, cripto } = montar();
    const id = '7a1b2c3d-4e5f-4061-8273-849506a7b8c9';
    tx.desligamentoExcecao.findMany.mockResolvedValueOnce([
      {
        id,
        tipo: 'ESTABILIDADE_MATERNIDADE',
        motivo: 'CIFRADO',
        dataDesligamento: new Date('2026-09-15T00:00:00Z'),
        janelaFim: new Date('2026-09-30T00:00:00Z'),
        criadoPorId: USR,
        criadoEm: new Date('2026-09-15T12:00:00Z'),
      },
    ]);
    const lista = await repo.listarExcecoes(tx as never, ESC, VIN);
    expect(cripto.decifrar).toHaveBeenCalledWith(
      ESC,
      'CIFRADO',
      `DesligamentoExcecao|motivo|${id}|${ESC}`,
    );
    expect(lista[0]).toMatchObject({
      id,
      motivo: `PLANO[DesligamentoExcecao|motivo|${id}|${ESC}]`,
      dataDesligamento: '2026-09-15',
      janelaFim: '2026-09-30',
    });
  });
});
