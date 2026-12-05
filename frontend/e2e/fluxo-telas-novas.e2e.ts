import { expect, test } from '@playwright/test';
import { ADMIN, botao, cadastrarEmpresa, criarAdmissao, entrar } from './comum';
import { semearPainel } from './semente-painel';

// Fluxo logado das telas novas (Lembretes, Pessoa nova e detalhe, Admissões) contra o backend real.
// Cada rodada usa nomes com sufixo único, então o banco pode ter dados de rodadas anteriores.
// Roda em desktop e celular: um projeto por vez, um worker.
const RODADA = Date.now().toString(36);

// CNPJ com dígitos verificadores válidos (cada empresa precisa de um CNPJ único).
let seedCnpj = Date.now() % 100_000_000;
function cnpjUnico(): string {
  const base = String(++seedCnpj).padStart(8, '0').slice(-8) + '0001';
  const digitos = base.split('').map(Number);
  const dv = (pesos: number[]) => {
    const soma = pesos.reduce((s, p, i) => s + p * digitos[i]!, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = dv([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  digitos.push(d1);
  const d2 = dv([6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return base + String(d1) + String(d2);
}

test.beforeAll(async () => {
  test.setTimeout(300_000);
  const api = await semearPainel();
  await api.dispose();
});

test('Lembretes: criar um lembrete e concluir', async ({ page }) => {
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
});

test('Pessoa nova e detalhe: cadastra com vínculo e abre o detalhe', async ({
  page,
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
  await botao(page, 'Salvar pessoa').click();

  await expect(page).toHaveURL(/\/pessoas\/[^/]+$/);
  await expect(page.getByLabel('Nome completo')).toHaveValue(nome);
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
