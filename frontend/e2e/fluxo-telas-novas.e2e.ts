import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN,
  ANALISTA,
  botao,
  cadastrarEmpresa,
  cnpjUnico,
  criarAdmissao,
  entrar,
} from './comum';
import { falhasDeAlvo, falhasDeContraste } from './acessibilidade';
import { semearPainel } from './semente-painel';

// Fluxo logado das telas novas (Lembretes, Pessoa nova e detalhe, Admissões) contra o backend real.
// Cada rodada usa nomes com sufixo único, então o banco pode ter dados de rodadas anteriores.
// Roda em desktop e celular: um projeto por vez, um worker.
const RODADA = Date.now().toString(36);

test.beforeAll(async () => {
  test.setTimeout(300_000);
  const api = await semearPainel();
  await api.dispose();
});

/** Hoje em São Paulo como dd/mm/aaaa (o campo de data dos lembretes usa essa máscara). */
const hojeBr = () =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

async function criarLembrete(page: Page, titulo: string): Promise<void> {
  await page
    .locator('.hero')
    .getByRole('button', { name: 'Novo lembrete' })
    .click();
  await page.locator('#lembrete-titulo').fill(titulo);
  await page.locator('#lembrete-data').fill(hojeBr());
  await botao(page, 'Criar lembrete').click();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();
}

const linhaDe = (page: Page, titulo: string) =>
  page.locator('prax-linha-lembrete', { hasText: titulo });

test('Lembretes: criar um lembrete, editar na linha e concluir', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Lembretes/ }),
  ).toBeVisible();

  const titulo = 'Ligar para a contabilidade ' + RODADA;
  await criarLembrete(page, titulo);
  await expect(page.getByText('Lembrete criado.')).toBeVisible();

  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Editar lembrete' })
    .click();
  const novoTitulo = titulo + ' hoje';
  await page.locator('.edicao input').first().fill(novoTitulo);
  await botao(page, 'Salvar').click();
  await expect(page.getByText(novoTitulo, { exact: true })).toBeVisible();

  await linhaDe(page, novoTitulo).getByRole('checkbox').click();
  await expect(page.getByText('Lembrete concluído.')).toBeVisible();
  await expect(page.getByText(novoTitulo, { exact: true })).toHaveCount(0);
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
});

test('Lembretes: apagar pede confirmação, remove da lista e não deixa dado em armazenamento', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  const titulo = 'Renovar contrato ' + RODADA;
  await criarLembrete(page, titulo);

  const dialogo = page.getByRole('dialog');
  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Apagar lembrete' })
    .click();
  await dialogo.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();

  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Apagar lembrete' })
    .click();
  await dialogo
    .getByRole('button', { name: 'Apagar lembrete', exact: true })
    .click();
  await expect(page.getByText('Lembrete apagado.')).toBeVisible();
  await expect(page.getByText(titulo, { exact: true })).toHaveCount(0);

  const guardado = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(guardado).not.toContain(titulo);
  expect(page.url()).not.toContain(titulo);
});

test('Lembretes: apagar o lembrete de outra pessoa mostra o aviso do design', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  const titulo = 'Conferir ponto ' + RODADA;
  await criarLembrete(page, titulo);

  await page.context().clearCookies();
  await entrar(page, ANALISTA);
  await page.goto('lembretes');
  await linhaDe(page, titulo)
    .getByRole('button', { name: 'Apagar lembrete' })
    .click();
  const dialogo = page.getByRole('dialog');
  await dialogo
    .getByRole('button', { name: 'Apagar lembrete', exact: true })
    .click();
  await expect(dialogo).toContainText('Você não pode apagar este lembrete');
  await expect(dialogo).toContainText(
    'Só quem criou o lembrete ou o administrador do escritório pode apagar.',
  );
  await dialogo.getByRole('button', { name: 'Marcar como concluído' }).click();
  await expect(page.getByText('Lembrete concluído.')).toBeVisible();
});

test('Pessoa nova e detalhe: cadastra com vínculo e abre o detalhe', async ({
  page,
  isMobile,
}) => {
  await entrar(page, ADMIN);
  const empresa = 'Empresa Telas ' + RODADA;
  await cadastrarEmpresa(page, empresa, cnpjUnico());

  await page.goto('pessoas/nova');
  const nome = 'Ana Telas ' + RODADA;
  await page.getByLabel('Nome completo').fill(nome);
  await page.getByLabel('Empresa').selectOption({ label: empresa });
  await page.getByLabel('Cargo').fill('Analista de RH');
  await page.locator('input[type=date]').fill('2026-12-15');
  await page.getByLabel(/^Área/).fill('Comercial');
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
  await botao(page, 'Salvar pessoa').click();

  await expect(page).toHaveURL(/\/pessoas\/[^/]+$/);
  await expect(
    page.getByRole('heading', { level: 1, name: new RegExp(nome) }),
  ).toBeVisible();
  // A área digitada no cadastro chegou ao vínculo.
  await expect(page.getByText('Comercial · Sem gestor')).toBeVisible();
  expect(page.url()).not.toContain(nome.split(' ')[0]!);
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);

  await page.getByRole('button', { name: /^Editar vínculo em/ }).click();
  await page.getByLabel(/^Área/).fill('Pessoas');
  await botao(page, 'Salvar vínculo').click();
  await expect(page.getByText('Vínculo salvo.')).toBeVisible();
  await expect(page.getByText('Pessoas · Sem gestor')).toBeVisible();
});

test('Admissões: painel com indicadores, detalhe e etiqueta de situação', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  const empresa = 'Empresa Adm ' + RODADA;
  const pessoa = 'Bruno Adm ' + RODADA;
  await cadastrarEmpresa(page, empresa, cnpjUnico());
  await criarAdmissao(page, empresa, pessoa);

  await page.goto('admissoes');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Admissões/ }),
  ).toBeVisible();
  const indicadores = page.locator('.indicadores');
  await expect(indicadores).toContainText('abertas');
  await expect(indicadores).toContainText('para conferir');

  const linha = page.getByRole('row', { name: new RegExp(pessoa) });
  await expect(linha.locator('.pill-status')).toHaveText(/\S/);
  await page.getByRole('link', { name: pessoa }).click();
  await expect(page).toHaveURL(/\/admissoes\/[^/]+$/);
  await expect(
    page.getByRole('heading', { level: 1, name: pessoa }),
  ).toBeVisible();
  await expect(page.locator('.resumo-admissao .pill-status')).toBeVisible();
});
