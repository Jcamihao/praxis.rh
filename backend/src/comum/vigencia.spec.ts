import { valorNaData, type AlteracaoVigente } from './vigencia';

const alteracao = (
  vigenteDesde: string,
  valorAnterior: string | null,
  valorNovo: string | null,
  sequencia = 1,
): AlteracaoVigente<string | null> => ({
  vigenteDesde,
  valorAnterior,
  valorNovo,
  sequencia,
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
      alteracao('2026-06-10', 'Pleno', 'Senior', 2),
      alteracao('2026-06-01', 'Junior', 'Pleno', 1),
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

  it('mesma vigenteDesde: a menor sequencia vem antes, qualquer que seja a ordem da lista', () => {
    const primeira = alteracao('2026-06-10', 'A', 'B', 1);
    const segunda = alteracao('2026-06-10', 'B', 'C', 2);
    expect(
      valorNaData<string | null>('C', [segunda, primeira], '2026-06-09'),
    ).toBe('A');
    expect(
      valorNaData<string | null>('C', [primeira, segunda], '2026-06-09'),
    ).toBe('A');
  });

  it('mesma vigenteDesde: a sequencia decide, nao a ordem da lista (sequencia invertida)', () => {
    const aDaSequencia2 = alteracao('2026-06-10', 'A', 'B', 2);
    const bDaSequencia1 = alteracao('2026-06-10', 'B', 'C', 1);
    expect(
      valorNaData<string | null>(
        'C',
        [aDaSequencia2, bDaSequencia1],
        '2026-06-09',
      ),
    ).toBe('B');
  });

  it('valor null: anterior null vale null, e sem valor atual vale null', () => {
    const lista = [alteracao('2026-06-10', null, 'Pleno')];
    expect(valorNaData<string | null>(null, lista, '2026-06-09')).toBeNull();
    expect(valorNaData<string | null>(null, [], '2026-06-09')).toBeNull();
  });

  it('nao altera a lista recebida', () => {
    const lista = [
      alteracao('2026-06-10', 'A', 'B', 2),
      alteracao('2026-06-01', 'X', 'A', 1),
    ];
    const antes = [...lista];
    valorNaData<string | null>('B', lista, '2026-05-01');
    expect(lista).toEqual(antes);
  });
});
