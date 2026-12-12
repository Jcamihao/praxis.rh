import { LIMITE_INFERIOR } from './holerite-constantes';
import { cabeNoEspaco } from './holerite-espaco';

describe('cabeNoEspaco', () => {
  it('cabe quando sobra exatamente o limite inferior', () => {
    expect(cabeNoEspaco(LIMITE_INFERIOR + 14, 14)).toBe(true);
  });

  it('nao cabe um centesimo abaixo do limite inferior', () => {
    expect(cabeNoEspaco(LIMITE_INFERIOR + 14 - 0.01, 14)).toBe(false);
  });
});
