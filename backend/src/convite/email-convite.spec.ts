import { VALIDADE_CONVITE_HORAS } from './grava-convite';
import { montarEmailConvite } from './email-convite';
import { interpretarCorpo } from '../mensageria/corpo-email';
import { renderizarEmail } from '../mensageria/layout-email';

const LINK = 'https://rh.exemplo.test/convite/abc';

describe('montarEmailConvite', () => {
  it('texto exato no formato do corpo guardado', () => {
    const { assunto, corpo } = montarEmailConvite({
      nome: 'Ana Teste',
      link: LINK,
    });
    expect(assunto).toBe('Seu acesso ao Praxis RH');
    expect(corpo).toBe(
      [
        '# Seu acesso ao Praxis RH',
        'Olá, Ana Teste!',
        'Sua conta no Praxis RH está pronta. Defina sua senha para entrar.',
        `[botao:Definir minha senha] ${LINK}`,
        '> O link vale por 72 horas e só pode ser usado uma vez. Se você não esperava este e-mail, ignore-o.',
      ].join('\n\n'),
    );
  });

  it('o link aparece uma vez e vira botao', () => {
    const { corpo } = montarEmailConvite({ nome: 'Ana', link: LINK });
    expect(corpo.split(LINK)).toHaveLength(2);
    const conteudo = interpretarCorpo(
      corpo,
      'Seu acesso ao Praxis RH',
      'https://x.test',
    );
    expect(conteudo.botao).toEqual({
      rotulo: 'Definir minha senha',
      url: LINK,
    });
  });

  it('nome com quebra de linha nao cria bloco novo', () => {
    const { corpo } = montarEmailConvite({
      nome: '# Falso\n\nOutro',
      link: LINK,
    });
    const conteudo = interpretarCorpo(corpo, 'x', 'https://x.test');
    expect(conteudo.titulo).toBe('Seu acesso ao Praxis RH');
    expect(corpo).toContain('Olá, # Falso Outro!');
  });

  it('nome com HTML nao vira tag no render', () => {
    const { corpo } = montarEmailConvite({
      nome: '<img src=x onerror=y>',
      link: LINK,
    });
    const { html } = renderizarEmail(
      interpretarCorpo(corpo, 'x', 'https://x.test'),
    );
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=y&gt;');
  });

  it('a validade do texto acompanha a do convite', () => {
    const { corpo } = montarEmailConvite({ nome: 'Ana', link: LINK });
    expect(corpo).toContain(`vale por ${VALIDADE_CONVITE_HORAS} horas`);
  });

  it('nao usa termos de contabilidade nem preco', () => {
    const { corpo } = montarEmailConvite({ nome: 'Ana', link: LINK });
    expect(corpo).not.toMatch(/contabil|LGPD|R\$/i);
  });
});
