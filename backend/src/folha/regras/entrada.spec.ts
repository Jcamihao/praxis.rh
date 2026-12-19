import {
  aplicarCorrecao,
  snapshotValido,
  snapshotZerado,
  type PeriodoCompetencia,
} from './entrada';

const ABRIL: PeriodoCompetencia = { de: '2026-04-01', ate: '2026-04-30' };
const ANO: PeriodoCompetencia = { de: '2026-01-01', ate: '2026-12-31' };
const VINCULO = 'v1';
const base = () => ({
  ...snapshotZerado(VINCULO),
  ferias: null,
  afastamentos: [],
  pendencias: [],
});
const dias = (...lista: string[]) => ({ ...base(), diasComHe: lista });

describe('snapshotValido com diasComHe', () => {
  it('snapshot antigo sem o campo continua valido', () => {
    const antigo: Record<string, unknown> = { ...base() };
    delete antigo.diasComHe;
    expect(snapshotValido(antigo, VINCULO, ABRIL)).toBe(true);
  });

  it('aceita dias em ordem crescente dentro do periodo', () => {
    expect(
      snapshotValido(dias('2026-04-01', '2026-04-30'), VINCULO, ABRIL),
    ).toBe(true);
  });

  it('recusa mais de 31 dias', () => {
    const lista = Array.from({ length: 32 }, (_, i) => {
      const data = new Date(Date.UTC(2026, 0, 1 + i));
      return data.toISOString().slice(0, 10);
    });
    expect(snapshotValido(dias(...lista), VINCULO, ANO)).toBe(false);
  });

  it('recusa dia fora do periodo', () => {
    expect(snapshotValido(dias('2026-05-01'), VINCULO, ABRIL)).toBe(false);
  });

  it('recusa dia fora de ordem ou repetido', () => {
    expect(
      snapshotValido(dias('2026-04-02', '2026-04-01'), VINCULO, ABRIL),
    ).toBe(false);
    expect(
      snapshotValido(dias('2026-04-01', '2026-04-01'), VINCULO, ABRIL),
    ).toBe(false);
  });

  it('recusa data inexistente', () => {
    expect(snapshotValido(dias('2026-02-30'), VINCULO, ABRIL)).toBe(false);
  });

  it('correcao manual nao edita diasComHe', () => {
    expect(
      aplicarCorrecao(dias(), { diasComHe: ['2026-04-01'] }, ABRIL),
    ).toBeNull();
  });
});

describe('snapshot e ajustes tardios', () => {
  const periodo = { de: '2026-11-01', ate: '2026-11-30' };
  const vinculoId = 'vinculo-1';

  it('snapshot antigo, sem ajustesTardios, segue valido', () => {
    const antigo: Record<string, unknown> = { ...snapshotZerado(vinculoId) };
    delete antigo.ajustesTardios;
    expect(snapshotValido(antigo, vinculoId, periodo)).toBe(true);
  });

  it('aceita contagem de ajustes tardios', () => {
    expect(
      snapshotValido(
        { ...snapshotZerado(vinculoId), ajustesTardios: 3 },
        vinculoId,
        periodo,
      ),
    ).toBe(true);
  });

  it('rejeita contagem negativa', () => {
    expect(
      snapshotValido(
        { ...snapshotZerado(vinculoId), ajustesTardios: -1 },
        vinculoId,
        periodo,
      ),
    ).toBe(false);
  });

  it('rejeita campo extra fora da lista', () => {
    expect(
      snapshotValido(
        { ...snapshotZerado(vinculoId), extra: 1 },
        vinculoId,
        periodo,
      ),
    ).toBe(false);
  });
});
