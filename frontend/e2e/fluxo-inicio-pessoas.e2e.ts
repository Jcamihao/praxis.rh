import { expect, test, type Page } from '@playwright/test';
import { ADMIN, ANALISTA, entrar, nomeDoUsuario } from './comum';
import { falhasDeAlvo, falhasDeContraste } from './acessibilidade';
import { PESSOAS, semearPainel } from './semente-painel';

// Fluxo logado de Início e Pessoas contra o backend real (desktop e celular). A semente liga nada por conta
// própria: FERIAS e PONTO são ligados por SQL na preparação da pilha (docs/HANDOFF.md). Rodar um projeto por vez.
test.beforeAll(async () => {
  test.setTimeout(300_000);
  const api = await semearPainel();
  await api.dispose();
});

const linhas = (pagina: Page) => pagina.locator('prax-linha-pessoa');
const filtro = (pagina: Page, nome: string) =>
  pagina.getByRole('button', { name: new RegExp('^' + nome) });

test('Início: frases, linha do tempo, pedidos e ponto pendente', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await expect(page).toHaveURL(/\/inicio$/);

  const primeiroNome = (await nomeDoUsuario(ADMIN)).split(' ')[0];
  await expect(page.locator('.saudacao')).toHaveText(
    new RegExp(`^\\s*(Bom dia|Boa tarde|Boa noite), ${primeiroNome}\\.\\s*$`),
  );
  const frases = page.locator('.frases a');
  await expect(frases).toHaveText([
    /10 de 12 na empresa\./,
    /3 atrasos\./,
    /1 ausente\./,
    /2 pedidos para você\./,
  ]);

  // O celular troca a ordem: Pedidos 01, Chegadas 02, Pendências 03 (kit Mobile).
  await expect(page.locator('.numero')).toHaveText(['01', '02', '03']);
  await expect(page.locator('prax-secao-painel h2')).toHaveText(
    isMobile
      ? [/^\s*Pedidos/, /^\s*Chegadas/, /^\s*Pendências/]
      : [/^\s*Chegadas/, /^\s*Pedidos/, /^\s*Ponto/],
  );

  if (isMobile) {
    // Lista vertical com as seis primeiras entradas e o botão para ver todas.
    await expect(page.locator('prax-secao-chegadas .lista a')).toHaveCount(6);
    await expect(
      page.getByRole('link', { name: 'Ver as 10 entradas' }),
    ).toBeVisible();
  } else {
    const entradas = page.locator('.linha .entrada a');
    await expect(entradas).toHaveCount(10);
    await expect(page.locator('.linha .avatar.atrasado')).toHaveCount(3);
    await expect(entradas.first()).toHaveAttribute(
      'title',
      'Otávio Lima · 07:45',
    );
  }

  const pedidos = page.locator('.pedido');
  await expect(pedidos).toHaveCount(2);
  await expect(pedidos.filter({ hasText: 'Camila Duarte' })).toContainText(
    'Férias · 12 dias',
  );
  await expect(pedidos.filter({ hasText: 'Isabela Rocha' })).toContainText(
    'Atestado · 3 dias',
  );
  await expect(pedidos.filter({ hasText: 'Isabela Rocha' })).toContainText(
    'Consulta e repouso',
  );

  // Pendência já lembrada sai do Início (CONTRATO-PAINEL-INICIO) e o e2e de Ponto lembra algumas na mesma
  // pilha; por isso aceita de zero a três cartões, todos com "Sem registro em".
  const cartoes = page.locator('.cartao');
  expect(await cartoes.count()).toBeLessThanOrEqual(3);
  for (const cartao of await cartoes.all()) {
    await expect(cartao).toContainText('Sem registro em');
  }
});

test('Início: a frase dos atrasos abre Pessoas já filtrada', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.getByRole('link', { name: /3 atrasos\./ }).click();
  await expect(page).toHaveURL(/\/pessoas\?situacao=ATRASADO$/);
  await expect(filtro(page, 'Atrasados')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(linhas(page)).toHaveCount(3);
});

test('Início: a entrada da linha do tempo abre a pessoa na lista', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  // No celular a lista mostra só as seis primeiras entradas; Bruno (atrasado) fica fora, então abre a primeira.
  const entrada = isMobile
    ? page.locator('prax-secao-chegadas .lista a').first()
    : page.locator('.linha .entrada a[title^="Bruno Carvalho"]');
  const nome = isMobile
    ? ((await entrada.locator('.nome').textContent()) ?? '').trim()
    : 'Bruno Carvalho';
  await entrada.click();
  await expect(page).toHaveURL(/\/pessoas\?pessoa=/);
  const aberta = page.locator('prax-linha-pessoa button[aria-expanded="true"]');
  await expect(aberta).toHaveCount(1);
  await expect(aberta).toContainText(nome);
  const detalhe = page.locator('prax-linha-pessoa dl.detalhe');
  await expect(detalhe).toContainText('Na empresa desde');
  if (!isMobile) await expect(detalhe).toContainText('Henrique Alves');
});

test('Pessoas: contadores, áreas numeradas, filtros, busca e linha aberta', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await page.getByRole('link', { name: 'Pessoas', exact: true }).click();
  await expect(page).toHaveURL(/\/pessoas$/);
  await expect(
    page.getByRole('heading', { level: 1, name: /^Pessoas/ }),
  ).toBeVisible();
  await expect(page.locator('.subtitulo')).toContainText(
    '12 pessoas em 5 áreas.',
  );
  if (!isMobile) {
    await expect(page.locator('.subtitulo')).toContainText(
      'Toque num nome para ver os detalhes.',
    );
  }

  const contadores: [string, string][] = [
    ['Todos', '12'],
    ['Na empresa', '10'],
    ['Atrasados', '3'],
    ['Ausentes', '1'],
    ['Em férias', '1'],
  ];
  for (const [nome, total] of contadores) {
    await expect(filtro(page, nome).locator('.numero')).toHaveText(total);
  }
  await expect(page.locator('prax-secao-painel h2')).toHaveText([
    'Comercial.',
    'Engenharia.',
    'Pessoas.',
    'Produto.',
    'Sem área.',
  ]);
  await expect(page.locator('prax-secao-painel .numero')).toHaveText([
    '01',
    '02',
    '03',
    '04',
    '05',
  ]);
  // Desktop: "5 pessoas · 3 na empresa" sob o título; celular: só "5 pessoas" à direita (kit Mobile).
  await expect(
    page.locator(isMobile ? '.lado' : 'prax-secao-painel .resumo').nth(1),
  ).toHaveText(isMobile ? '5 pessoas' : '5 pessoas · 3 na empresa');
  await expect(linhas(page)).toHaveCount(PESSOAS.length);

  // Filtros: a situação vai à API; as áreas sem ninguém somem.
  await filtro(page, 'Ausentes').click();
  await expect(linhas(page)).toHaveCount(1);
  await expect(linhas(page).first()).toContainText('Marcos Teixeira');
  await expect(linhas(page).first()).toContainText('Ausente');
  await filtro(page, 'Em férias').click();
  await expect(linhas(page)).toHaveCount(1);
  await expect(linhas(page).first()).toContainText('Diego Martins');
  await filtro(page, 'Todos').click();
  await expect(linhas(page)).toHaveCount(PESSOAS.length);

  // Busca no front: sem acento e sem caixa, por nome ou cargo.
  const busca = page.getByRole('searchbox', {
    name: 'Buscar por nome ou cargo',
  });
  await busca.fill('julia');
  await expect(linhas(page)).toHaveCount(1);
  await expect(linhas(page).first()).toContainText('Júlia Prado');
  await busca.fill('tech lead');
  await expect(linhas(page).first()).toContainText('Henrique Alves');
  await busca.fill('zzzz');
  await expect(page.getByText('Ninguém por aqui.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(linhas(page)).toHaveCount(PESSOAS.length);
  await expect(busca).toHaveValue('');

  // Uma linha aberta por vez, com os quatro detalhes.
  const cabecalho = (nome: string) =>
    linhas(page).filter({ hasText: nome }).locator('button.cabecalho');
  await cabecalho('Bruno Carvalho').click();
  await expect(cabecalho('Bruno Carvalho')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const detalhe = linhas(page)
    .filter({ hasText: 'Bruno Carvalho' })
    .locator('dl.detalhe');
  await expect(detalhe).toContainText('Na empresa desde');
  await expect(detalhe).toContainText('Gestor');
  await expect(detalhe).toContainText('Henrique Alves');
  await expect(detalhe).toContainText('Saldo de férias');
  await expect(detalhe).toContainText('Banco de horas');
  await expect(detalhe.locator('dd').nth(2)).not.toHaveText('—');
  await cabecalho('Rafael Moura').click();
  await expect(cabecalho('Rafael Moura')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(cabecalho('Bruno Carvalho')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

test('ANALISTA também entra no Início e vê Pessoas', async ({ page }) => {
  await entrar(page, ANALISTA);
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.locator('.frases a').first()).toContainText('na empresa.');
  await expect(
    page.getByRole('link', { name: 'Pessoas', exact: true }),
  ).toBeVisible();
});

test('navegação: barra inferior no celular, pílula no topo no desktop', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  const nav = page.getByRole('navigation', { name: 'Navegação principal' });
  await expect(nav.locator('a')).toHaveText([
    'Início',
    'Pessoas',
    'Admissões',
    'Empresas',
    'Ponto',
    'Ausências',
    'Lembretes',
  ]);
  await expect(nav.locator('a.ativa')).toHaveText('Início');
  await expect(nav.locator('a svg')).toHaveCount(7);
  const caixa = await nav.boundingBox();
  const tela = page.viewportSize();
  if (!caixa || !tela) throw new Error('sem medidas');
  if (isMobile) {
    expect(Math.round(caixa.y + caixa.height)).toBe(tela.height);
    expect(caixa.width).toBe(tela.width);
    await expect(nav.locator('a:visible')).toHaveText([
      'Início',
      'Pessoas',
      'Ponto',
      'Ausências',
    ]);
    for (const alvo of await nav.locator('a:visible').all()) {
      const medida = await alvo.boundingBox();
      expect(medida?.width).toBeGreaterThanOrEqual(44);
      expect(medida?.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole('button', { name: 'Abrir mais opções' }).click();
    const mais = page.getByRole('menu', { name: 'Mais opções' });
    await expect(mais).toContainText('Admissões');
    await expect(mais).toContainText('Empresas');
    await expect(mais).toContainText('Lembretes');
  } else {
    expect(caixa.y).toBeLessThan(100);
  }
});

test('acessibilidade medida: contraste AA e alvo de toque de 44px', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await expect(
    page.locator('.linha .entrada a, prax-secao-chegadas .lista a').first(),
  ).toBeVisible();
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);

  await page.goto('pessoas');
  await expect(linhas(page).first()).toBeVisible();
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
});

test('sem dado pessoal em localStorage, sessionStorage ou na URL', async ({
  page,
  isMobile,
}) => {
  const primeiroNome = (await nomeDoUsuario(ADMIN)).split(' ')[0];
  await entrar(page, ADMIN);
  const entrada = isMobile
    ? page.locator('prax-secao-chegadas .lista a').first()
    : page.locator('.linha .entrada a[title^="Bruno Carvalho"]');
  await entrada.click();
  await expect(
    page.locator('prax-linha-pessoa button[aria-expanded="true"]'),
  ).toHaveCount(1);
  expect(page.url()).not.toMatch(
    new RegExp(`Bruno|Carvalho|${primeiroNome}`, 'i'),
  );
  const guardado = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(guardado).not.toMatch(new RegExp(`Bruno|Carvalho|${primeiroNome}|@`));
});

test.describe('estados da tela', () => {
  test('Início: carregando, erro 429 com segundos, 403 e tentar de novo', async ({
    page,
  }) => {
    await entrar(page, ADMIN);
    await page.route('**/api/inicio', async (rota) => {
      await new Promise((r) => setTimeout(r, 800));
      await rota.fulfill({
        status: 429,
        headers: { 'retry-after': '30' },
        json: { message: 'x' },
      });
    });
    await page.goto('./');
    await expect(page.getByLabel('Carregando o início')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(
      'Muitas tentativas. Tente de novo em 30 segundos.',
    );

    await page.unroute('**/api/inicio');
    await page.route('**/api/inicio', (rota) =>
      rota.fulfill({ status: 403, json: { message: 'x' } }),
    );
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByRole('alert')).toContainText(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );

    await page.unroute('**/api/inicio');
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator('.frases a').first()).toContainText(
      'na empresa.',
    );
  });

  test('Pessoas: erro 500 com tentar de novo e vazio da API', async ({
    page,
  }) => {
    await entrar(page, ADMIN);
    await page.route('**/api/pessoas/painel*', (rota) =>
      rota.fulfill({ status: 500, json: { message: 'x' } }),
    );
    await page.goto('pessoas');
    await expect(page.getByRole('alert')).toContainText(
      'Não deu para carregar as pessoas. Tente de novo.',
    );
    await page.unroute('**/api/pessoas/painel*');
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(linhas(page)).toHaveCount(PESSOAS.length);

    await page.route('**/api/pessoas/painel*', (rota) =>
      rota.fulfill({
        json: {
          data: '2026-12-05',
          contadores: {
            todos: 0,
            naEmpresa: 0,
            atrasados: 0,
            ausentes: 0,
            emFerias: 0,
          },
          areas: [],
        },
      }),
    );
    await filtro(page, 'Ausentes').click();
    await expect(page.getByText('Ninguém por aqui.')).toBeVisible();
  });

  test('sessão vencida (401 e renovação recusada) volta ao login', async ({
    page,
  }) => {
    await entrar(page, ADMIN);
    await page.route('**/api/inicio', (rota) =>
      rota.fulfill({ status: 401, json: { message: 'x' } }),
    );
    await page.route('**/api/auth/renovar', (rota) =>
      rota.fulfill({ status: 401, json: { message: 'x' } }),
    );
    await page.goto('./');
    await expect(page).toHaveURL(/\/login/);
  });
});
