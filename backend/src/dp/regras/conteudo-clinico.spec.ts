import { contemConteudoClinico } from './conteudo-clinico';

describe('guarda de conteudo clinico', () => {
  it('barra o vocabulario clinico em qualquer caixa', () => {
    for (const texto of [
      'CID J45.0',
      'cid-10',
      'Diagnostico: lombalgia',
      'laudo do medico',
      'Laudo pericial conclui por nexo causal',
      'doença ocupacional com nexo CAUSAL',
    ]) {
      expect(contemConteudoClinico(texto)).toBe(true);
    }
  });

  it('nao barra o vocabulario operacional do dominio', () => {
    // registrado: "medico" e "atestado" sao words do dia a dia de DP (nome de documento,
    // de profissional); barra-los tornaria o campo de observacao inutil.
    for (const texto of [
      'atestado entregue pelo medico do trabalho',
      'aguardando atestado de medico particular',
      'encaminhado ao INSS com atestado',
      'observacao generica sem nada clinico',
    ]) {
      expect(contemConteudoClinico(texto)).toBe(false);
    }
  });

  it('a palavra isolada dentro de outra nao dispara', () => {
    // \bcid\b nao casa "Cidreira" nem "decidir"; o vocabulario e fechado, nao e peneira fuzzy.
    expect(contemConteudoClinico('colaborador da filial Cidreira')).toBe(false);
    expect(contemConteudoClinico('decidiu retornar ao trabalho')).toBe(false);
  });
});
