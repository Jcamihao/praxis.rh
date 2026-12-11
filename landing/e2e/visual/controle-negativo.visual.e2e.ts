import { test, expect } from '@playwright/test';
import { capturar } from './captura';
import { comparar } from './comparacao';
import { abrir, baseDe } from './estabilizar';
import { caixaTotal } from './medicao';
import { SECOES_LANDING } from './secoes';

/** Prova que o harness enxerga diferença: o mesmo lado, com um deslocamento de 2 px, tem de reprovar. */
test('controle negativo: alteração mínima é detectada', async ({
  page,
  context,
}) => {
  const comparador = await context.newPage();
  await comparador.goto('about:blank');
  await abrir(page, baseDe('referencia'), '/');
  const original = await capturar(page, SECOES_LANDING);
  await page.addStyleTag({
    content:
      '.hero h1 { margin-left: 2px !important; } .btn-sky { background: #30a8f0 !important; }',
  });
  const alterada = await capturar(page, SECOES_LANDING);
  const resultado = await comparar(
    comparador,
    original.png,
    caixaTotal(original),
    alterada.png,
    caixaTotal(alterada),
  );
  expect(resultado.diferentes).toBeGreaterThan(0);
  const igual = await comparar(
    comparador,
    original.png,
    caixaTotal(original),
    original.png,
    caixaTotal(original),
  );
  expect(igual.diferentes).toBe(0);
});
