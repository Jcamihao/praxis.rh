import {
  JORNADA_PADRAO,
  jornadaDoDto,
  mascaraDeDias,
  diasDaMascara,
} from './jornada';

describe('jornada', () => {
  it('padrao e segunda a sexta (mascara 62)', () => {
    expect(mascaraDeDias([1, 2, 3, 4, 5])).toBe(62);
    expect(JORNADA_PADRAO.diasUteis).toBe(62);
    expect(diasDaMascara(62)).toEqual([1, 2, 3, 4, 5]);
  });

  it('dias fora de 0 a 6, lista vazia ou mais de 7 sao recusados', () => {
    expect(() => mascaraDeDias([])).toThrow('diasUteis invalido');
    expect(() => mascaraDeDias([7])).toThrow('diasUteis invalido');
    expect(() => mascaraDeDias(['1'])).toThrow('diasUteis invalido');
  });

  it('jornada diaria fora de 60 a 720 = 400 com mensagem fixa', () => {
    expect(() =>
      jornadaDoDto({
        entradaPrevista: '09:00',
        jornadaDiariaMin: 59,
        diasUteis: [1],
      }),
    ).toThrow('jornada fora da faixa');
    expect(
      jornadaDoDto({
        entradaPrevista: '09:00',
        jornadaDiariaMin: 720,
        diasUteis: [1],
      }).jornadaDiariaMin,
    ).toBe(720);
  });
});
