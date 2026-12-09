import { valorNaData, type AlteracaoVigente } from './vigencia';

const alteracao = (
  vigenteDesde: string,
  valorAnterior: string | null,
  valorNovo: string | null,
  criadoEm = '2026-06-01T10:00:00Z',
): AlteracaoVigente<string | null> => ({
  vigenteDesde,
  valorAnterior,
  valorNovo,
  criadoEm: new Date(criadoEm),
});

describe('valorNaData', () => {
  it('sem alteracao, vale o valor atual em qualquer data', () => {
    expect(valorNaData<string | null>('Analista', [], '2026-01-01')).toBe(
      'Analista',
    );
  });

  it('data igual a vigenteDesde vale o novo (o valor atual)', () => {
    const lista = [alteracao('2026-06-10', 'Junior', 'Pleno')];
    expect(valorNaData<string | null>('Pleno', lista, '2026-06-10')).toBe(
      'Pleno',
    );
  });

  it('um dia antes da vigenteDesde vale o valor anterior', () => {
    const lista = [alteracao('2026-06-10', 'Junior', 'Pleno')];
    expect(valorNaData<string | null>('Pleno', lista, '2026-06-09')).toBe(
      'Junior',
    );
  });

  it('duas alteracoes: antes das duas vale o anterior da mais antiga; entre elas, o anterior da segunda', () => {
    const lista = [
      alteracao('2026-06-10', 'Pleno', 'Senior'),
      alteracao('2026-06-01', 'Junior', 'Pleno'),
    ];
    expect(valorNaData<string | null>('Senior', lista, '2026-05-31')).toBe(
      'Junior',
    );
    expect(valorNaData<string | null>('Senior', lista, '2026-06-05')).toBe(
      'Pleno',
    );
    expect(valorNaData<string | null>('Senior', lista, '2026-06-10')).toBe(
      'Senior',
    );
  });

  it('mesma vigenteDesde: vale o anterior da alteracao gravada primeiro, qualquer que seja a ordem da lista', () => {
    const primeira = alteracao('2026-06-10', 'A', 'B', '2026-06-10T09:00:00Z');
    const segunda = alteracao('2026-06-10', 'B', 'C', '2026-06-10T09:05:00Z');
    expect(
      valorNaData<string | null>('C', [segunda, primeira], '2026-06-09'),
    ).toBe('A');
    expect(
      valorNaData<string | null>('C', [primeira, segunda], '2026-06-09'),
    ).toBe('A');
  });

  it('valor null: anterior null vale null, e sem valor atual vale null', () => {
    const lista = [alteracao('2026-06-10', null, 'Pleno')];
    expect(valorNaData<string | null>(null, lista, '2026-06-09')).toBeNull();
    expect(valorNaData<string | null>(null, [], '2026-06-09')).toBeNull();
  });

  it('nao altera a lista recebida', () => {
    const lista = [
      alteracao('2026-06-10', 'A', 'B'),
      alteracao('2026-06-01', 'X', 'A'),
    ];
    const antes = [...lista];
    valorNaData<string | null>('B', lista, '2026-05-01');
    expect(lista).toEqual(antes);
  });
});
