import { expect, test, type Page } from '@playwright/test';
import { ADMIN, entrar } from './comum';

// Rotas na raiz do domínio e API em /api na mesma origem. Contra o servidor do e2e a raiz é o app;
// contra o nginx da imagem (E2E_BASE_URL) a raiz é a landing: defina E2E_RAIZ_LANDING=1.
const RAIZ_E_LANDING = process.env.E2E_RAIZ_LANDING === '1';
const COOKIE_ACESSO = 'praxis_rh_acesso';
const COOKIE_REFRESH = 'praxis_rh_refresh';

const renovou = (pagina: Page) =>
  pagina.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/auth/renovar',
  );

test('raiz e /login abrem sem o prefixo /app', async ({ page }) => {
  const raiz = await page.goto('/');
  expect(raiz?.status()).toBe(200);
  if (!RAIZ_E_LANDING) await expect(page).toHaveURL(/\/login$/);

  const login = await page.goto('/login');
  expect(login?.status()).toBe(200);
  await expect(page.locator('input[type=email]')).toBeVisible();
});

test('login: chamadas saem em /api e o cookie de renovação vale em /api/auth', async ({
  page,
  context,
}) => {
  const chamadas: string[] = [];
  page.on('request', (r) => {
    if (['fetch', 'xhr'].includes(r.resourceType()))
      chamadas.push(new URL(r.url()).pathname);
  });

  await entrar(page, ADMIN);

  expect(chamadas).toContain('/api/auth/login');
  expect(chamadas.filter((c) => !c.startsWith('/api/'))).toEqual([]);
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === COOKIE_REFRESH)?.path).toBe(
    '/api/auth',
  );
  expect(cookies.find((c) => c.name === COOKIE_ACESSO)?.path).toBe('/');
});

test('recarregar uma rota interna continua autenticado', async ({ page }) => {
  await entrar(page, ADMIN);
  await page.goto('/pessoas');
  await page.reload();
  await expect(page).toHaveURL(/\/pessoas$/);
  await expect(page.locator('header.topo')).toBeVisible();
});

test('sem o cookie de acesso a sessão renova em /api/auth/renovar', async ({
  page,
  context,
}) => {
  await entrar(page, ADMIN);
  await page.goto('/pessoas');
  await context.clearCookies({ name: COOKIE_ACESSO });
  expect((await context.cookies()).map((c) => c.name)).toEqual(
    expect.arrayContaining([COOKIE_REFRESH, 'praxis_rh_csrf']),
  );

  const renovacao = renovou(page);
  await page.reload();

  expect((await renovacao).ok()).toBe(true);
  await expect(page).toHaveURL(/\/pessoas$/);
  await expect(page.locator('header.topo')).toBeVisible();
  expect((await context.cookies()).some((c) => c.name === COOKIE_ACESSO)).toBe(
    true,
  );
});

test('sair volta ao login e a sessão não volta', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no celular o menu do avatar tem outro controle');
  await entrar(page, ADMIN);
  await page.getByRole('button', { name: /Administrador/ }).click();
  await page.getByRole('menuitem', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/pessoas');
  await expect(page).toHaveURL(/\/login/);
});

test('/login sem violação de CSP e com os estilos carregados', async ({
  page,
}) => {
  const problemas: string[] = [];
  page.on('console', (m) => {
    if (m.text().includes('Content Security Policy')) problemas.push(m.text());
  });
  page.on('pageerror', (e) => problemas.push(e.message));

  await page.goto('/login');
  await expect(page.locator('input[type=email]')).toBeVisible();
  await page.waitForLoadState('networkidle');

  const midias = await page
    .locator('link[rel=stylesheet]')
    .evaluateAll((links) => links.map((l) => (l as HTMLLinkElement).media));
  expect(midias.length).toBeGreaterThan(0);
  expect(midias.every((m) => m === 'all' || m === '')).toBe(true);
  expect(problemas).toEqual([]);
});
