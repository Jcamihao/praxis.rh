import { describe, expect, it } from 'vitest';
import {
  mensagemDeCalculo,
  mensagemDeHolerite,
  traduzirMensagemHolerite,
} from './mensagem-folha';

const PADRAO = 'Não foi possível carregar.';
const SEM_CPF =
  'Esta pessoa está sem CPF no cadastro. Complete o CPF para gerar o holerite.';
const HOLERITE_INVALIDO =
  'Não foi possível montar o holerite desta linha. Confira os dados da folha.';
const SEM_MESTRE =
  'Há pessoas sem cadastro de folha (mestre). Complete o cadastro de todas antes de calcular.';

const erro = (status: number, mensagem: string) => ({ status, mensagem });

describe('traduzirMensagemHolerite', () => {
  it('traduz cpf ausente', () => {
    expect(traduzirMensagemHolerite('cpf ausente')).toBe(SEM_CPF);
  });

  it('traduz holerite invalido', () => {
    expect(traduzirMensagemHolerite('holerite invalido')).toBe(
      HOLERITE_INVALIDO,
    );
  });

  it('devolve a mensagem desconhecida do backend sem alterar', () => {
    expect(traduzirMensagemHolerite('outra coisa')).toBe('outra coisa');
  });

  it('não confunde chave herdada do objeto', () => {
    expect(traduzirMensagemHolerite('constructor')).toBe('constructor');
  });
});

describe('mensagemDeHolerite', () => {
  it('422 cpf ausente vira a frase clara', () => {
    expect(mensagemDeHolerite(erro(422, 'cpf ausente'), PADRAO)).toBe(SEM_CPF);
  });

  it('422 holerite invalido vira a frase clara', () => {
    expect(mensagemDeHolerite(erro(422, 'holerite invalido'), PADRAO)).toBe(
      HOLERITE_INVALIDO,
    );
  });

  it('422 desconhecido cai na mensagem do backend', () => {
    expect(mensagemDeHolerite(erro(422, 'regra nova'), PADRAO)).toBe(
      'regra nova',
    );
  });

  it('erro genérico cai no padrão da tela', () => {
    expect(mensagemDeHolerite(erro(500, 'boom'), PADRAO)).toBe(PADRAO);
  });
});

describe('mensagemDeCalculo', () => {
  it('404 mestre nao encontrado vira a frase de cadastro', () => {
    expect(
      mensagemDeCalculo(
        erro(404, 'mestre nao encontrado'),
        'Não foi possível calcular.',
      ),
    ).toBe(SEM_MESTRE);
  });

  it('outro 404 não usa a frase de mestre', () => {
    expect(
      mensagemDeCalculo(
        erro(404, 'competencia nao encontrada'),
        'Não foi possível calcular.',
      ),
    ).toBe('Não foi possível calcular.');
  });

  it('erro genérico cai no padrão da tela', () => {
    expect(
      mensagemDeCalculo(erro(500, 'boom'), 'Não foi possível calcular.'),
    ).toBe('Não foi possível calcular.');
  });
});
