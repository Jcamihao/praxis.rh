import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AtualizarAusenciaDto,
  CalendarioDto,
  CriarAusenciaDto,
  ListarAusenciasDto,
  ListarPedidosDto,
  RecusarPedidoDto,
  SaldosAusenciasDto,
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
    // mes agora e opcional: a escolha entre mes e de/ate e feita em modoDoCalendario (regras).
    expect(await erros(CalendarioDto, {})).toBe(0);
    expect(
      await erros(CalendarioDto, { de: '2026-12-01', ate: '2026-12-31' }),
    ).toBe(0);
    expect(await erros(CalendarioDto, { de: '2026-2-3' })).toBe(1);
  });
});

describe('ListarPedidosDto e SaldosAusenciasDto', () => {
  it('situacao fora de PEDIDA, RECUSADA, TODAS: 1 erro', async () => {
    expect(await erros(ListarPedidosDto, { situacao: 'PREVISTA' })).toBe(1);
    expect(await erros(ListarPedidosDto, { situacao: 'TODAS' })).toBe(0);
  });

  it('limite entre 1 e 50, inteiro; texto: erro', async () => {
    expect(await erros(SaldosAusenciasDto, { limite: '4' })).toBe(0);
    expect(await erros(SaldosAusenciasDto, { limite: 0 })).toBe(1);
    expect(await erros(SaldosAusenciasDto, { limite: 51 })).toBe(1);
    expect(await erros(SaldosAusenciasDto, { limite: 'abc' })).toBe(1);
  });

  it('motivo da recusa: ate 200 caracteres', async () => {
    expect(await erros(RecusarPedidoDto, { motivo: 'a'.repeat(200) })).toBe(0);
    expect(await erros(RecusarPedidoDto, { motivo: 'a'.repeat(201) })).toBe(1);
  });
});

describe('abono e especie no DTO', () => {
  it('abono entre 0 e 10 passa; fora disso ou nao inteiro, erro', async () => {
    expect(await erros(CriarAusenciaDto, { ...BASE, abonoDias: 0 })).toBe(0);
    expect(await erros(CriarAusenciaDto, { ...BASE, abonoDias: 10 })).toBe(0);
    expect(
      await erros(CriarAusenciaDto, { ...BASE, abonoDias: 11 }),
    ).toBeGreaterThan(0);
    expect(
      await erros(CriarAusenciaDto, { ...BASE, abonoDias: -1 }),
    ).toBeGreaterThan(0);
    expect(
      await erros(CriarAusenciaDto, { ...BASE, abonoDias: 1.5 }),
    ).toBeGreaterThan(0);
  });

  it('especie so aceita a lista fechada; null na atualizacao limpa', async () => {
    const licenca = { ...BASE, tipo: 'LICENCA', especie: 'AUXILIO_DOENCA' };
    expect(await erros(CriarAusenciaDto, licenca)).toBe(0);
    expect(
      await erros(CriarAusenciaDto, { ...licenca, especie: 'CID-10' }),
    ).toBeGreaterThan(0);
    expect(
      await erros(AtualizarAusenciaDto, { abonoDias: null, especie: null }),
    ).toBe(0);
  });
});
