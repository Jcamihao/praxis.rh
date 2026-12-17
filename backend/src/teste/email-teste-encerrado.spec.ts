import {
  ASSUNTO_TESTE_ENCERRADO,
  montarEmailTesteEncerrado,
  urlPesquisaDoEnv,
} from './email-teste-encerrado';

describe('montarEmailTesteEncerrado', () => {
  it('assunto fixo e contato na mensagem', () => {
    const { assunto, corpo } = montarEmailTesteEncerrado({
      nome: 'Ana',
      emailContato: 'contato@exemplo.test',
    });
    expect(assunto).toBe('Seu teste grátis do praxis.rh terminou');
    expect(assunto).toBe(ASSUNTO_TESTE_ENCERRADO);
    expect(corpo).toContain('Olá, Ana!');
    expect(corpo).toContain('contato@exemplo.test');
    expect(corpo).toContain('30 dias');
  });

  it('com urlPesquisa, convida a responder a pesquisa com o link', () => {
    const { corpo } = montarEmailTesteEncerrado({
      nome: 'Ana',
      urlPesquisa: 'https://pesquisa.exemplo.test/x',
    });
    expect(corpo).toContain('pesquisa rápida');
    expect(corpo).toContain('https://pesquisa.exemplo.test/x');
  });

  it('sem urlPesquisa, omite a frase da pesquisa', () => {
    const { corpo } = montarEmailTesteEncerrado({ nome: 'Ana' });
    expect(corpo).not.toContain('pesquisa');
  });

  it('nome com quebras de linha vira uma linha so', () => {
    const { corpo } = montarEmailTesteEncerrado({ nome: 'Ana\n\n# Falso' });
    expect(corpo).toContain('Olá, Ana # Falso!');
  });
});

describe('urlPesquisaDoEnv', () => {
  it('aceita https', () => {
    expect(
      urlPesquisaDoEnv({ PRAXIS_RH_URL_PESQUISA_TESTE: 'https://x.test/p' }),
    ).toBe('https://x.test/p');
  });

  it('ignora http, texto e ausencia', () => {
    expect(
      urlPesquisaDoEnv({ PRAXIS_RH_URL_PESQUISA_TESTE: 'http://x.test' }),
    ).toBeUndefined();
    expect(
      urlPesquisaDoEnv({ PRAXIS_RH_URL_PESQUISA_TESTE: 'javascript:alert(1)' }),
    ).toBeUndefined();
    expect(
      urlPesquisaDoEnv({ PRAXIS_RH_URL_PESQUISA_TESTE: 'https://' }),
    ).toBeUndefined();
    expect(
      urlPesquisaDoEnv({ PRAXIS_RH_URL_PESQUISA_TESTE: 'https://x.test/a b' }),
    ).toBeUndefined();
    expect(urlPesquisaDoEnv({})).toBeUndefined();
  });
});
