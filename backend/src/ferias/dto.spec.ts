import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AtualizarAusenciaDto,
  CalendarioDto,
  CriarAusenciaDto,
  ListarAusenciasDto,
} from './dto';

const UUID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const BASE = {
  vinculoId: UUID,
  tipo: 'FERIAS',
  inicio: '2026-04-01',
  fim: '2026-04-14',
};

async function erros<T extends object>(
  classe: new () => T,
  corpo: Record<string, unknown>,
): Promise<number> {
  return (await validate(plainToInstance(classe, corpo))).length;
}

describe('CriarAusenciaDto', () => {
  it('corpo valido passa', async () => {
    expect(await erros(CriarAusenciaDto, BASE)).toBe(0);
  });

  it('tipo fora da lista, vinculo que nao e UUID e data fora do formato: erro', async () => {
    expect(
      await erros(CriarAusenciaDto, { ...BASE, tipo: 'CID' }),
    ).toBeGreaterThan(0);
    expect(
      await erros(CriarAusenciaDto, { ...BASE, vinculoId: 'x' }),
    ).toBeGreaterThan(0);
    expect(
      await erros(CriarAusenciaDto, { ...BASE, inicio: '01/04/2026' }),
    ).toBeGreaterThan(0);
  });

  it('observacao de ate 500 caracteres passa; 501 falha', async () => {
    expect(
      await erros(CriarAusenciaDto, { ...BASE, observacao: 'x'.repeat(500) }),
    ).toBe(0);
    expect(
      await erros(CriarAusenciaDto, { ...BASE, observacao: 'x'.repeat(501) }),
    ).toBe(1);
  });

  it('data inexistente passa no formato (o service recusa com 400)', async () => {
    expect(await erros(CriarAusenciaDto, { ...BASE, fim: '2026-02-30' })).toBe(
      0,
    );
  });
});

describe('AtualizarAusenciaDto', () => {
  it('corpo vazio passa aqui (o service recusa); observacao null limpa', async () => {
    expect(await erros(AtualizarAusenciaDto, {})).toBe(0);
    expect(await erros(AtualizarAusenciaDto, { observacao: null })).toBe(0);
  });

  it('data em formato errado falha', async () => {
    expect(await erros(AtualizarAusenciaDto, { inicio: 'ontem' })).toBe(1);
  });
});

describe('ListarAusenciasDto e CalendarioDto', () => {
  it('situacao fora da lista falha', async () => {
    expect(await erros(ListarAusenciasDto, { situacao: 'QUALQUER' })).toBe(1);
    expect(await erros(ListarAusenciasDto, { situacao: 'CANCELADA' })).toBe(0);
  });

  it('mes no formato AAAA-MM com mes de 01 a 12', async () => {
    expect(await erros(CalendarioDto, { mes: '2026-12' })).toBe(0);
    expect(await erros(CalendarioDto, { mes: '2026-13' })).toBe(1);
    expect(await erros(CalendarioDto, {})).toBe(1);
  });
});
