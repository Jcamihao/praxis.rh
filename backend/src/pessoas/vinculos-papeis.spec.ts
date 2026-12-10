import 'reflect-metadata';
import { Papel } from '@prisma/client';
import { VinculosController } from './vinculos.controller';

// Metadata do decorator @Papeis (chave 'papeis', ver src/auth/papeis.ts): explicito nas rotas de estabilidade e no PATCH.
const PAPEIS = 'papeis';
const ADMIN_E_ANALISTA: Papel[] = ['ADMIN', 'ANALISTA'];

describe('papeis explicitos nas rotas de vinculo (item 9)', () => {
  it.each([['atualizar'], ['estabilidadeDoVinculo'], ['excecoesDoVinculo']])(
    '%s exige ADMIN e ANALISTA',
    (rota) => {
      const metodo = (
        VinculosController.prototype as unknown as Record<string, object>
      )[rota];
      expect(Reflect.getMetadata(PAPEIS, metodo)).toEqual(ADMIN_E_ANALISTA);
    },
  );
});
