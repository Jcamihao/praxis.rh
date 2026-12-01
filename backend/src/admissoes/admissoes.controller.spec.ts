import { AdmissoesController } from './admissoes.controller';

const HEADERS = '__headers__';

type Cabecalho = { name: string; value: string };

function cabecalhosDoLerArquivo(): Record<string, string> {
  const metodo: unknown = Object.getOwnPropertyDescriptor(
    AdmissoesController.prototype,
    'lerArquivo',
  )?.value;
  const lista = Reflect.getMetadata(HEADERS, metodo as object) as Cabecalho[];
  return Object.fromEntries(lista.map((c) => [c.name, c.value]));
}

describe('AdmissoesController.lerArquivo', () => {
  it('declara nosniff e no-store (defesa propria, alem do helmet global)', () => {
    const cabecalhos = cabecalhosDoLerArquivo();
    expect(cabecalhos['X-Content-Type-Options']).toBe('nosniff');
    expect(cabecalhos['Cache-Control']).toBe('no-store');
  });
});
