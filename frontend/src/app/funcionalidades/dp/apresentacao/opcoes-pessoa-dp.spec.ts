import { describe, expect, it } from 'vitest';
import { opcoesDePessoas } from './opcoes-pessoa-dp';

describe('opcoesDePessoas', () => {
  it('monta o rótulo com cargo e empresa, em ordem alfabética', () => {
    const mapa = {
      porVinculo: new Map([
        [
          'v2',
          {
            pessoaId: 'p2',
            nome: 'Zeca',
            cargo: 'Dev',
            empresaClienteId: 'e1',
          },
        ],
        [
          'v1',
          { pessoaId: 'p1', nome: 'Ana', cargo: '', empresaClienteId: 'e9' },
        ],
      ]),
      nomeDaEmpresa: new Map([['e1', 'Acme']]),
    };
    expect(opcoesDePessoas(mapa)).toEqual([
      { vinculoId: 'v1', rotulo: 'Ana' },
      { vinculoId: 'v2', rotulo: 'Zeca · Dev · Acme' },
    ]);
  });

  it('sem o mapa devolve lista vazia', () => {
    expect(opcoesDePessoas(null)).toEqual([]);
  });
});
