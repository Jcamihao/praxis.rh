import { apurarProventos } from './motor';
import { comporLinha } from './deducoes';
import type { EntradaLinha } from './motor';

jest.mock('./motor', () => ({
  ...jest.requireActual<typeof import('./motor')>('./motor'),
  apurarProventos: jest.fn(),
}));

const apurarProventosMock = jest.mocked(apurarProventos);

describe('comporLinha: guarda de saldo de salario', () => {
  it('lanca erro estavel quando a linha traz saldo de salario junto com salario base', () => {
    apurarProventosMock.mockReturnValue({
      verbas: [
        { codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 100 },
        { codigo: 'SALDO_SALARIO', evento: 'PROVENTO', valor: 50 },
      ],
      avisos: [],
    });
    expect(() => comporLinha({} as EntradaLinha)).toThrow(
      'saldo de salario nao soma ao salario base do mes',
    );
  });
});
