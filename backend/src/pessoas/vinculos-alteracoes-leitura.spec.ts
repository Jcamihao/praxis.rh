import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PessoasService } from './pessoas.service';
import { VinculosLeituraService } from './vinculos-leitura.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VIN = '33333333-4444-4555-8666-777777777777';
const dia = (d: string) => new Date(`${d}T00:00:00Z`);

type Tx = Prisma.TransactionClient;

type Linha = {
  id: string;
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
  vigenteDesde: Date;
  criadoEm: Date;
};

const atual = {
  cargo: 'Pleno',
  area: 'Contabil',
  gestorVinculoId: null,
  dataAdmissao: dia('2026-06-01'),
};

function montar(opcoes: { vinculo: object | null; linhas?: Linha[] }) {
  const tx = {
    vinculo: { findFirst: jest.fn(() => opcoes.vinculo) },
    vinculoAlteracao: { findMany: jest.fn(() => opcoes.linhas ?? []) },
  };
  const servico = new VinculosLeituraService({} as PessoasService);
  return { servico, tx: tx as unknown as Tx, crus: tx };
}

const cargoPlenoDesde10 = (): Linha => ({
  id: 'alt-1',
  campo: 'CARGO',
  valorAnterior: 'Junior',
  valorNovo: 'Pleno',
  vigenteDesde: dia('2026-06-10'),
  criadoEm: new Date('2026-06-10T09:00:00Z'),
});

describe('VinculosLeituraService.historicoDoVinculo', () => {
  it('vinculo de outro escritorio ou inexistente = 404', async () => {
    const { servico, tx } = montar({ vinculo: null });
    await expect(servico.historicoDoVinculo(tx, ESC, VIN)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('consulta filtra por escritorio e vinculo, com ordem de vigencia, criacao e id', async () => {
    const { servico, tx, crus } = montar({ vinculo: atual, linhas: [] });
    await servico.historicoDoVinculo(tx, ESC, VIN);
    expect(crus.vinculoAlteracao.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { escritorioId: ESC, vinculoId: VIN },
        orderBy: [{ vigenteDesde: 'asc' }, { criadoEm: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  it('devolve os eventos com data de dia civil e criadoEm em ISO', async () => {
    const { servico, tx } = montar({
      vinculo: atual,
      linhas: [cargoPlenoDesde10()],
    });
    expect(await servico.historicoDoVinculo(tx, ESC, VIN)).toEqual([
      {
        id: 'alt-1',
        campo: 'CARGO',
        valorAnterior: 'Junior',
        valorNovo: 'Pleno',
        vigenteDesde: '2026-06-10',
        criadoEm: '2026-06-10T09:00:00.000Z',
      },
    ]);
  });
});

describe('VinculosLeituraService.valoresNaData', () => {
  it('vinculo de outro escritorio ou inexistente = 404', async () => {
    const { servico, tx } = montar({ vinculo: null });
    await expect(
      servico.valoresNaData(tx, ESC, VIN, '2026-07-01'),
    ).rejects.toThrow(NotFoundException);
  });

  it('data anterior a admissao = 400', async () => {
    const { servico, tx } = montar({ vinculo: atual });
    await expect(
      servico.valoresNaData(tx, ESC, VIN, '2026-05-31'),
    ).rejects.toThrow(BadRequestException);
  });

  it('data igual a admissao passa', async () => {
    const { servico, tx } = montar({ vinculo: atual });
    await expect(
      servico.valoresNaData(tx, ESC, VIN, '2026-06-01'),
    ).resolves.toMatchObject({ data: '2026-06-01' });
  });

  it('sem alteracao, vale o valor atual em qualquer data', async () => {
    const { servico, tx } = montar({ vinculo: atual, linhas: [] });
    expect(await servico.valoresNaData(tx, ESC, VIN, '2026-07-01')).toEqual({
      data: '2026-07-01',
      cargo: 'Pleno',
      area: 'Contabil',
      gestorVinculoId: null,
    });
  });

  it('antes da alteracao vale o anterior; no dia dela, vale o novo', async () => {
    const { servico, tx } = montar({
      vinculo: atual,
      linhas: [cargoPlenoDesde10()],
    });
    expect(
      (await servico.valoresNaData(tx, ESC, VIN, '2026-06-09')).cargo,
    ).toBe('Junior');
    expect(
      (await servico.valoresNaData(tx, ESC, VIN, '2026-06-10')).cargo,
    ).toBe('Pleno');
  });

  it('cada campo sai do seu proprio historico', async () => {
    const areaDesde5: Linha = {
      id: 'alt-2',
      campo: 'AREA',
      valorAnterior: 'Fiscal',
      valorNovo: 'Contabil',
      vigenteDesde: dia('2026-06-05'),
      criadoEm: new Date('2026-06-05T09:00:00Z'),
    };
    const { servico, tx } = montar({
      vinculo: atual,
      linhas: [cargoPlenoDesde10(), areaDesde5],
    });
    expect(
      await servico.valoresNaData(tx, ESC, VIN, '2026-06-04'),
    ).toMatchObject({
      cargo: 'Junior',
      area: 'Fiscal',
    });
    expect(
      await servico.valoresNaData(tx, ESC, VIN, '2026-06-06'),
    ).toMatchObject({
      cargo: 'Junior',
      area: 'Contabil',
    });
  });

  it('a consulta de alteracoes filtra por escritorio e vinculo', async () => {
    const { servico, tx, crus } = montar({ vinculo: atual, linhas: [] });
    await servico.valoresNaData(tx, ESC, VIN, '2026-07-01');
    expect(crus.vinculoAlteracao.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { escritorioId: ESC, vinculoId: VIN } }),
    );
  });
});
