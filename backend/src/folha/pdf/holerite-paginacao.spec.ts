import { HoleriteInvalidoError } from './holerite-validacao';
import { Paginacao } from './holerite-paginacao';
import { holeriteBase } from './holerite-fixtura-teste';
import { ElementoPagina } from './pagina-pdf';

function elementoComAltura(altura: number): ElementoPagina {
  return { altura, desenhar: () => undefined };
}

describe('Paginacao', () => {
  it('lanca holerite invalido quando um elemento nao cabe nem em pagina vazia', () => {
    const paginacao = new Paginacao(holeriteBase());
    expect(() => paginacao.encaixar(elementoComAltura(10000))).toThrow(
      HoleriteInvalidoError,
    );
    expect(() => paginacao.encaixar(elementoComAltura(10000))).toThrow(
      'holerite invalido',
    );
  });

  it('abre nova pagina quando o elemento nao cabe na atual', () => {
    const paginacao = new Paginacao(holeriteBase());
    paginacao.encaixar(elementoComAltura(600));
    expect(paginacao.paginas).toHaveLength(2);
  });
});
