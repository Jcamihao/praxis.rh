import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { DATA_FIXA, gravar, mockarApi, resumo, SAIDA } from './apoio';
import { comparar } from './comparacao';
import { iniciarReferencia, urlDaTela, type ServidorReferencia } from './referencia';
import { TELAS } from './telas';

const nomeDoBotao = 'Novo pedido';
const saldoDoPrototipo = {
  periodos: [{
    aquisitivoInicio: '2025-03-01',
    aquisitivoFim: '2026-02-28',
    direito: 30,
    usado: 12,
    previsto: 0,
    saldo: 18,
    fracoes: 1,
  }],
};

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

test('mede o conteúdo do diálogo Novo pedido no viewport da referência', async ({ page }, info) => {
  const tela = TELAS.find((item) => item.id === 'novoPedido');
  const viewport = page.viewportSize();
  if (!tela || !viewport) throw new Error('Tela ou viewport ausente no harness');

  await page.clock.setFixedTime(DATA_FIXA);
  await mockarApi(page, referencia.url);
  await page.route('**/api/vinculos/*/saldo-ferias', (rota) => rota.fulfill({ json: saldoDoPrototipo }));

  if (info.project.name === 'celular') {
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.goto(urlDaTela(referencia.url, tela));
  if (info.project.name === 'celular') {
    await page.getByRole('button', { name: 'Celular', exact: true }).click();
  }
  await page.addStyleTag({ content: 'div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }' });
  const referenciaDialogo = page.getByRole('dialog', { name: /^Novo pedido/ });
  await expect(referenciaDialogo).toContainText('18 dias');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const ref = await referenciaDialogo.screenshot();

  await page.setViewportSize(viewport);
  await page.goto('/ausencias');
  await expect(page.getByRole('heading', { name: 'Pedidos' })).toBeVisible();
  await page.getByRole('button', { name: nomeDoBotao, exact: true }).click();
  const appDialogo = page.getByRole('dialog', { name: /^Novo pedido/ });
  await appDialogo.getByRole('textbox', { name: 'Buscar pessoa por nome' }).fill('Ana Ribeiro');
  await appDialogo.getByRole('button', { name: /Ana Ribeiro/ }).click();
  await appDialogo.getByRole('textbox', { name: 'Início' }).fill('05/01/2027');
  await appDialogo.getByRole('textbox', { name: 'Fim' }).fill('16/01/2027');
  await expect(appDialogo).toContainText('18 dias');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await appDialogo.evaluate((elemento) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    elemento.scrollTop = 0;
  });
  const app = await appDialogo.screenshot();

  mkdirSync(SAIDA, { recursive: true });
  const resultado = await comparar(page, ref, app);
  gravar(info.project.name, 'novo-pedido-referencia', ref);
  gravar(info.project.name, 'novo-pedido-app', app);
  gravar(info.project.name, 'novo-pedido-diff', resultado.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${info.project.name}-novo-pedido.json`),
    JSON.stringify({ projeto: info.project.name, tela: 'novoPedido', conteudo: resumo(resultado) }, null, 2),
  );
  expect(resultado.percentual).toBeLessThan(2);
});
