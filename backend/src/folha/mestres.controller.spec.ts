import { MestresController } from './mestres.controller';

it('restringe o mestre de folha a ADMIN e ANALISTA', () => {
  expect(Reflect.getMetadata('papeis', MestresController)).toEqual([
    'ADMIN',
    'ANALISTA',
  ]);
});
