import 'reflect-metadata';
import { PessoasController } from './pessoas.controller';

// Metadata do guard de papeis: a rota de documentos que vencem so aceita ADMIN e ANALISTA.
describe('PessoasController: papeis da rota vencendo', () => {
  it('GET vencendo declara ADMIN e ANALISTA (nao e aberta)', () => {
    const metodo = Object.getOwnPropertyDescriptor(
      PessoasController.prototype,
      'documentosVencendo',
    )?.value as object;
    expect(Reflect.getMetadata('papeis', metodo)).toEqual([
      'ADMIN',
      'ANALISTA',
    ]);
  });
});
