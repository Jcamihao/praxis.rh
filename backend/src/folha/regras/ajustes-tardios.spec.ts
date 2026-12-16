import {
  aplicarAjustesTardios,
  resumirAjustesTardios,
} from './ajustes-tardios';

const reg = (
  vinculoId: string,
  dia: string,
  competencia: string,
  tipo = 'ALTEROU',
) => ({ vinculoId, dia, competencia, tipo });

describe('ajustes tardios', () => {
  it('conta dias distintos por vinculo: mesmo dia com ALTEROU e EXCLUIU conta uma vez', () => {
    const ajustes = resumirAjustesTardios([
      reg('a', '2026-11-10', '2026-11', 'ALTEROU'),
      reg('a', '2026-11-10', '2026-11', 'EXCLUIU'),
      reg('a', '2026-11-11', '2026-11'),
      reg('b', '2026-11-10', '2026-11'),
    ]);
    expect(ajustes.porVinculo.get('a')).toBe(2);
    expect(ajustes.porVinculo.get('b')).toBe(1);
  });

  it('mesmo dia repetido (PUT repetido) nao duplica', () => {
    const ajustes = resumirAjustesTardios([
      reg('a', '2026-11-10', '2026-11'),
      reg('a', '2026-11-10', '2026-11'),
    ]);
    expect(ajustes.porVinculo.get('a')).toBe(1);
  });

  it('aviso cita a competencia e manda estornar', () => {
    const ajustes = resumirAjustesTardios([reg('a', '2026-11-10', '2026-11')]);
    expect(ajustes.avisos).toEqual([
      'ajuste tardio de 2026-11: acertar por estorno',
    ]);
  });

  it('aviso marca inclusao de exclusao so na competencia que teve exclusao', () => {
    const ajustes = resumirAjustesTardios([
      reg('a', '2026-10-05', '2026-10'),
      reg('a', '2026-11-10', '2026-11', 'EXCLUIU'),
      reg('a', '2026-11-11', '2026-11', 'ALTEROU'),
    ]);
    expect(ajustes.avisos).toEqual([
      'ajuste tardio de 2026-10: acertar por estorno',
      'ajuste tardio de 2026-11: acertar por estorno (inclui exclusão)',
    ]);
  });

  it('vinculo sem ajuste recebe zero', () => {
    const ajustes = resumirAjustesTardios([reg('a', '2026-11-10', '2026-11')]);
    expect(
      aplicarAjustesTardios([{ vinculoId: 'a' }, { vinculoId: 'z' }], ajustes),
    ).toEqual([
      { vinculoId: 'a', ajustesTardios: 1 },
      { vinculoId: 'z', ajustesTardios: 0 },
    ]);
  });
});
