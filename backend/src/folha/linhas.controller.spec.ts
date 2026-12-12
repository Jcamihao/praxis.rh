import { LinhasController } from './linhas.controller';

// Papeis e modulo sao metadata da classe (o guard le isso). Sem teste, tirar o decorator passa.
describe('LinhasController: papeis e modulo', () => {
  it('a classe aceita so ADMIN e ANALISTA', () => {
    expect(Reflect.getMetadata('papeis', LinhasController)).toEqual([
      'ADMIN',
      'ANALISTA',
    ]);
  });

  it('a classe exige o modulo FOLHA', () => {
    expect(Reflect.getMetadata('requerModulo', LinhasController)).toBe('FOLHA');
  });
});
