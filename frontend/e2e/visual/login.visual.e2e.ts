import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { gravar, mockarApi, resumo, SAIDA } from './apoio';
import { comparar } from './comparacao';
import {
  iniciarReferencia,
  urlDaTela,
  type ServidorReferencia,
} from './referencia';
import { TELAS } from './telas';

const tela = TELAS.find((item) => item.id === 'login')!;
const ocultarControles =
  '[aria-label="Controles de revisão"] { display: none !important; }';

let referencia: ServidorReferencia;

test.use({ launchOptions: { args: ['--disable-lcd-text'] } });

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

// O login não tem moldura nem nos dois lados: a página inteira é a comparação,
// e o app recebe a mesma altura do quadro de 390 px da referência no celular.
test('mede a tela de Login (entrar) contra o Painel', async ({
  page,
}, info) => {
  const viewport = page.viewportSize()!;
  const celular = info.project.name === 'celular';
  await mockarApi(page, referencia.url);

  if (celular)
    await page.setViewportSize({ width: 1440, height: viewport.height });
  await page.goto(urlDaTela(referencia.url, tela));
  if (celular) {
    await page.getByRole('button', { name: 'Celular', exact: true }).click();
    await page
      .locator('div[style*="width: 390px"]')
      .first()
      .evaluate((dispositivo) => {
        // Remove a caixa do aparelho e o recorte do scroll. Mantém o conteúdo no modo Celular a 390 px.
        dispositivo.setAttribute('style', 'width:390px;flex:none');
        const interior = dispositivo.firstElementChild as HTMLElement;
        interior.style.height = 'auto';
        interior.style.borderRadius = '0';
        interior.style.overflow = 'visible';
        const barra = [...interior.children].find(
          (filho) => (filho as HTMLElement).style?.height === '50px',
        );
        barra?.setAttribute('hidden', '');
        const rolagem = interior.querySelector<HTMLElement>(
          ':scope > div[style*="overflow-y"]',
        )!;
        rolagem.style.overflow = 'visible';
        interior
          .querySelector('nav:last-of-type[style*="position: absolute"]')
          ?.setAttribute('hidden', '');
      });
  }
  await page.addStyleTag({
    content: ocultarControles + ' [hidden] { display: none !important; }',
  });
  await expect(
    page.getByRole('heading', { level: 2, name: /Entrar/ }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const raiz = page.locator('div[style*="width:390px"]').first();
  const alturaRef = celular
    ? Math.round((await raiz.boundingBox())!.height)
    : viewport.height;
  const ref = celular
    ? await raiz.screenshot()
    : await page.screenshot({ fullPage: true });

  // Sem moldura: o corte é zero dos dois lados e o app na mesma altura do quadro.
  await page.setViewportSize(
    celular ? { width: 390, height: alturaRef } : viewport,
  );
  await page.goto('/app/login');
  await expect(
    page.getByRole('heading', { level: 2, name: /Entrar/ }),
  ).toBeVisible();
  // A referência abre com o login de demonstração já preenchido.
  await page.getByLabel('E-mail').fill('marina@contabilbase.com.br');
  await page.getByLabel('Senha').fill('0123456789');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const app = await page.screenshot({ fullPage: true });

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app, {
    a: 0,
    b: 0,
    ...(celular ? { altura: alturaRef } : {}),
  });
  gravar(info.project.name, 'login-referencia', ref);
  gravar(info.project.name, 'login-app', app);
  gravar(info.project.name, 'login-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-login.json`),
    JSON.stringify(
      { projeto: info.project.name, conteudo: resumo(resultado) },
      null,
      2,
    ),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
