import { describe, expect, it } from 'vitest';
import { mensagemDeFalhaDp } from './mensagem-dp';

const PADRAO = 'Não deu para salvar. Tente de novo.';

describe('mensagemDeFalhaDp', () => {
  it('traduz mensagem conhecida de 409 e de 422 para o texto do design', () => {
    expect(
      mensagemDeFalhaDp(
        { status: 409, mensagem: 'afastamento sobreposto' },
        PADRAO,
      ),
    ).toBe('Afastamento sobreposto.');
    expect(
      mensagemDeFalhaDp({ status: 422, mensagem: 'arquivo vazio' }, PADRAO),
    ).toBe('Arquivo vazio.');
  });

  it('mensagem desconhecida de regra cai no padrão da ação', () => {
    expect(
      mensagemDeFalhaDp({ status: 409, mensagem: 'erro novo' }, PADRAO),
    ).toBe(PADRAO);
  });

  it('400 de validação genérica (sem mapa) cai no padrão, sem eco', () => {
    expect(
      mensagemDeFalhaDp({ status: 400, mensagem: 'fim invalido' }, PADRAO),
    ).toBe(PADRAO);
  });

  it('429 usa a espera do servidor', () => {
    expect(
      mensagemDeFalhaDp(
        { status: 429, mensagem: 'x', retryAfterSegundos: 30 },
        PADRAO,
      ),
    ).toBe('Muitas tentativas. Tente de novo em 30 segundos.');
  });

  it('falha sem corpo usa o padrão', () => {
    expect(mensagemDeFalhaDp(new Error('rede'), PADRAO)).toBe(PADRAO);
  });
});
