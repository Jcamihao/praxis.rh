import { interpretarCorpo } from './corpo-email';
import { escaparHtml, renderizarEmail } from './layout-email';

const BASE = 'https://rh.praxishq.com.br';
const entrada = {
  preheader: 'Resumo oculto',
  titulo: 'Título',
  saudacao: 'Olá, Ana!',
  paragrafos: ['Primeiro', 'Segundo'],
  botao: { rotulo: 'Abrir', url: 'https://rh.praxishq.com.br/x?a=1&b=2' },
  nota: 'Vale até amanhã.',
  urlBase: BASE,
};

describe('renderizarEmail', () => {
  it('monta estrutura: lang, viewport, tabelas, logo absoluto, assinatura e rodape', () => {
    const { html } = renderizarEmail(entrada);
    expect(html).toContain('<html lang="pt-BR"');
    expect(html).toContain('name="viewport"');
    expect(html).toContain('role="presentation"');
    expect(html).toContain(
      `src="${BASE}/assets/img/email/logo-praxis-negativo.png"`,
    );
    expect(html).toContain('alt="praxis.rh"');
    expect(html).toContain('width="160" height="58"');
    expect(html).toContain('Equipe Praxis');
    expect(html).toContain('contato@praxishq.com.br');
    expect(html).toContain('Você recebeu este e-mail');
    expect(html).not.toContain('<script');
  });

  it('pre-header oculto vem antes do conteudo', () => {
    const { html } = renderizarEmail(entrada);
    const i = html.indexOf('Resumo oculto');
    expect(i).toBeGreaterThan(-1);
    expect(i).toBeLessThan(html.indexOf('<h1'));
    expect(html).toContain('display:none');
  });

  it('botao a prova de bala: celula com bgcolor, pilula e href escapado', () => {
    const { html } = renderizarEmail(entrada);
    expect(html).toContain('bgcolor="#38B6FF"');
    expect(html).toContain('border-radius:999px');
    expect(html).toContain('href="https://rh.praxishq.com.br/x?a=1&amp;b=2"');
    expect(html).toContain('>Abrir</a>');
  });

  it('escapa script e aspas em nome, cargo e titulo', () => {
    const { html } = renderizarEmail({
      ...entrada,
      titulo: '<b>"T"</b>',
      saudacao: `Olá, <script>alert(1)</script> O'Brien "X" & Cia!`,
      paragrafos: ['vaga <img src=x onerror=1>'],
    });
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('O&#39;Brien &quot;X&quot; &amp; Cia');
    expect(html).toContain('&lt;b&gt;&quot;T&quot;&lt;/b&gt;');
  });

  it('rejeita url que nao seja http(s)', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'nada']) {
      expect(() =>
        renderizarEmail({ ...entrada, botao: { rotulo: 'x', url } }),
      ).toThrow();
    }
    expect(() =>
      renderizarEmail({
        ...entrada,
        botao: { rotulo: 'x', url: 'http://a.com' },
      }),
    ).not.toThrow();
  });

  it('texto puro equivalente com rotulo: url e assinatura', () => {
    const { texto } = renderizarEmail(entrada);
    expect(texto).toBe(
      [
        'Título',
        'Olá, Ana!',
        'Primeiro',
        'Segundo',
        'Abrir: https://rh.praxishq.com.br/x?a=1&b=2',
        'Vale até amanhã.',
        'Equipe Praxis\npraxishq.com.br · contato@praxishq.com.br',
      ].join('\n\n') + '\n',
    );
  });

  it('html com tags balanceadas e abaixo do limite do Gmail', () => {
    const { html } = renderizarEmail(entrada);
    for (const tag of ['table', 'tr', 'td', 'p', 'a', 'h1', 'strong']) {
      const abre = (html.match(new RegExp(`<${tag}[\\s>]`, 'g')) ?? []).length;
      const fecha = (html.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
      expect(abre).toBe(fecha);
    }
    expect(html.length).toBeLessThan(102_000);
  });

  it('escaparHtml cobre & < > " \'', () => {
    expect(escaparHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});

describe('interpretarCorpo (convencao do corpo guardado)', () => {
  it('le titulo, paragrafos, botao e nota', () => {
    const c = interpretarCorpo(
      '# Oi\n\nOlá, Ana!\n\nTexto.\n\n[botao:Abrir] https://a.com/x\n\n> Nota\nlinha 2',
      'Assunto',
      BASE,
    );
    expect(c.titulo).toBe('Oi');
    expect(c.paragrafos).toEqual(['Olá, Ana!', 'Texto.']);
    expect(c.botao).toEqual({ rotulo: 'Abrir', url: 'https://a.com/x' });
    expect(c.nota).toBe('Nota\nlinha 2');
    expect(c.preheader).toBe('Texto.');
  });

  it('linha antiga em texto puro vira paragrafos; titulo vem do assunto', () => {
    const c = interpretarCorpo(
      'Olá, Ana!\r\n\r\nUse o link:\nhttps://a.com\r\n\r\nPraxis.rh',
      'Documentos',
      BASE,
    );
    expect(c.titulo).toBe('Documentos');
    expect(c.paragrafos).toEqual([
      'Olá, Ana!',
      'Use o link:\nhttps://a.com',
      'Praxis.rh',
    ]);
    expect(c.botao).toBeUndefined();
    expect(c.nota).toBeUndefined();
  });

  it('corpo antigo renderiza sem botao e com escape', () => {
    const { html } = renderizarEmail(
      interpretarCorpo('<b>oi</b>', 'Assunto', BASE),
    );
    expect(html).toContain('&lt;b&gt;oi&lt;/b&gt;');
    expect(html).not.toContain(
      'bgcolor="#38B6FF" style="background-color:#38B6FF;border-radius:999px;"><a',
    );
  });
});
