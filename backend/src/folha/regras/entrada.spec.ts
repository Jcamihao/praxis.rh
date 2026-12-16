import { snapshotValido, snapshotZerado } from './entrada';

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
