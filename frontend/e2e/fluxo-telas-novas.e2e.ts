import { expect, test } from '@playwright/test';
import {
  ADMIN,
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

test('Lembretes: criar um lembrete e concluir', async ({ page, isMobile }) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  await expect(
    page.getByRole('heading', { level: 1, name: /^Lembretes/ }),
  ).toBeVisible();

  const titulo = 'Ligar para a contabilidade ' + RODADA;
  await botao(page, '+ Novo lembrete').click();
  await page.getByLabel('O que precisa ser feito').fill(titulo);
  await botao(page, 'Criar lembrete').click();

  const item = page.getByText(titulo, { exact: true });
  await expect(item).toBeVisible();
  await page
    .locator('li', { has: item })
    .getByRole('button', { name: /Concluir/ })
    .click();
  await expect(page.getByText(/concluído/i).first()).toBeVisible();
  expect(await falhasDeContraste(page)).toEqual([]);
  if (isMobile) expect(await falhasDeAlvo(page)).toEqual([]);
});

test('Lembretes: apagar pede confirmação, remove da lista e não deixa dado em armazenamento', async ({
  page,
}) => {
  await entrar(page, ADMIN);
  await page.goto('lembretes');
  const titulo = 'Renovar contrato ' + RODADA;
  await botao(page, '+ Novo lembrete').click();
  await page.getByLabel('O que precisa ser feito').fill(titulo);
  await botao(page, 'Criar lembrete').click();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Apagar ' + titulo }).click();
  await botao(page, 'Voltar').click();
  await expect(page.getByText(titulo, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Apagar ' + titulo }).click();
  await botao(page, 'Apagar lembrete').click();
  await expect(page.getByText('Lembrete apagado.')).toBeVisible();
  await expect(page.getByText(titulo, { exact: true })).toHaveCount(0);

  const guardado = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(guardado).not.toContain(titulo);
  expect(page.url()).not.toContain(titulo);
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
