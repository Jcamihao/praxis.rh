import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PessoasService } from './pessoas.service';
import { SELECAO_ALTERACAO } from './vinculo-dto';
import { VinculosLeituraService } from './vinculos-leitura.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const VIN = '33333333-4444-4555-8666-777777777777';
const dia = (d: string) => new Date(`${d}T00:00:00Z`);

type Tx = Prisma.TransactionClient;

type Linha = {
  id: string;
  sequencia: bigint;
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

const linha = (extra: Partial<Linha> & Pick<Linha, 'id' | 'campo'>): Linha => ({
  sequencia: 1n,
  valorAnterior: null,
  valorNovo: null,
  vigenteDesde: dia('2026-06-10'),
  criadoEm: new Date('2026-06-10T09:00:00Z'),
  ...extra,
});

const cargoPlenoDesde10 = (): Linha =>
  linha({
    id: 'alt-1',
    campo: 'CARGO',
    valorAnterior: 'Junior',
    valorNovo: 'Pleno',
    sequencia: 1n,
  });

const ORDEM = [{ vigenteDesde: 'asc' }, { sequencia: 'asc' }];

describe('VinculosLeituraService.historicoDoVinculo', () => {
  it('vinculo de outro escritorio ou inexistente = 404', async () => {
    const { servico, tx } = montar({ vinculo: null });
    await expect(servico.historicoDoVinculo(tx, ESC, VIN)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('consulta filtra por escritorio e vinculo, ordem (vigenteDesde, sequencia) e limite de 500', async () => {
    const { servico, tx, crus } = montar({ vinculo: atual, linhas: [] });
    await servico.historicoDoVinculo(tx, ESC, VIN);
    expect(crus.vinculoAlteracao.findMany).toHaveBeenCalledWith({
      where: { escritorioId: ESC, vinculoId: VIN },
      orderBy: ORDEM,
      take: 500,
      select: SELECAO_ALTERACAO,
    });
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

  it('historico de AREA e GESTOR aparece com seus valores', async () => {
    const area = linha({
      id: 'a',
      campo: 'AREA',
      valorAnterior: 'Fiscal',
      valorNovo: 'Contabil',
      sequencia: 2n,
    });
    const gestor = linha({
      id: 'g',
      campo: 'GESTOR',
      valorAnterior: null,
      valorNovo: 'v-9',
      sequencia: 3n,
    });
    const { servico, tx } = montar({ vinculo: atual, linhas: [area, gestor] });
    const r = await servico.historicoDoVinculo(tx, ESC, VIN);
    expect(r.map((e) => [e.campo, e.valorAnterior, e.valorNovo])).toEqual([
      ['AREA', 'Fiscal', 'Contabil'],
      ['GESTOR', null, 'v-9'],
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

  it('cargo na data e sempre string', async () => {
    const { servico, tx } = montar({ vinculo: atual, linhas: [] });
    expect(
      typeof (await servico.valoresNaData(tx, ESC, VIN, '2026-07-01')).cargo,
    ).toBe('string');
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

  it('AREA: antes da alteracao vale o anterior; depois, o novo', async () => {
    const areaDesde5 = linha({
      id: 'alt-2',
      campo: 'AREA',
      valorAnterior: 'Fiscal',
      valorNovo: 'Contabil',
      vigenteDesde: dia('2026-06-05'),
      sequencia: 2n,
    });
    const { servico, tx } = montar({
      vinculo: { ...atual, area: 'Contabil' },
      linhas: [areaDesde5],
    });
    expect((await servico.valoresNaData(tx, ESC, VIN, '2026-06-04')).area).toBe(
      'Fiscal',
    );
    expect((await servico.valoresNaData(tx, ESC, VIN, '2026-06-05')).area).toBe(
      'Contabil',
    );
  });

  it('GESTOR: antes da alteracao vale o gestor anterior (null); depois, o novo', async () => {
    const gestorDesde5 = linha({
      id: 'alt-3',
      campo: 'GESTOR',
      valorAnterior: null,
      valorNovo: 'v-9',
      vigenteDesde: dia('2026-06-05'),
      sequencia: 3n,
    });
    const { servico, tx } = montar({
      vinculo: { ...atual, gestorVinculoId: 'v-9' },
      linhas: [gestorDesde5],
    });
    expect(
      (await servico.valoresNaData(tx, ESC, VIN, '2026-06-04')).gestorVinculoId,
    ).toBeNull();
    expect(
      (await servico.valoresNaData(tx, ESC, VIN, '2026-06-05')).gestorVinculoId,
    ).toBe('v-9');
  });

  it('cada campo sai do seu proprio historico', async () => {
    const areaDesde5 = linha({
      id: 'alt-2',
      campo: 'AREA',
      valorAnterior: 'Fiscal',
      valorNovo: 'Contabil',
      vigenteDesde: dia('2026-06-05'),
      sequencia: 2n,
    });
    const { servico, tx } = montar({
      vinculo: atual,
      linhas: [cargoPlenoDesde10(), areaDesde5],
    });
    expect(
      await servico.valoresNaData(tx, ESC, VIN, '2026-06-04'),
    ).toMatchObject({ cargo: 'Junior', area: 'Fiscal' });
    expect(
      await servico.valoresNaData(tx, ESC, VIN, '2026-06-06'),
    ).toMatchObject({ cargo: 'Junior', area: 'Contabil' });
  });

  it('mesma vigenteDesde e criadoEm igual: a sequencia decide o valor na data', async () => {
    const primeira = linha({
      id: 'p',
      campo: 'CARGO',
      valorAnterior: 'Junior',
      valorNovo: 'Pleno',
      sequencia: 10n,
    });
    const segunda = linha({
      id: 's',
      campo: 'CARGO',
      valorAnterior: 'Pleno',
      valorNovo: 'Senior',
      sequencia: 11n,
    });
    const { servico, tx } = montar({
      vinculo: { ...atual, cargo: 'Senior' },
      linhas: [segunda, primeira],
    });
    expect(
      (await servico.valoresNaData(tx, ESC, VIN, '2026-06-09')).cargo,
    ).toBe('Junior');
  });

  it('a consulta de alteracoes filtra por escritorio e vinculo, com a mesma ordem e sem limite', async () => {
    const { servico, tx, crus } = montar({ vinculo: atual, linhas: [] });
    await servico.valoresNaData(tx, ESC, VIN, '2026-07-01');
    expect(crus.vinculoAlteracao.findMany).toHaveBeenCalledWith({
      where: { escritorioId: ESC, vinculoId: VIN },
      orderBy: ORDEM,
      select: SELECAO_ALTERACAO,
    });
  });
});
