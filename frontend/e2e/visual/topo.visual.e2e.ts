import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { comparar, type Comparacao } from './comparacao';
import { capturaReferencia, CASCO, iniciarReferencia, type ServidorReferencia } from './referencia';
import { TELA_INICIO, TELAS, type Tela } from './telas';

// Medição (não é gate ainda): topo e Início do app contra a referência, no viewport do projeto.
// O app roda com a API mockada (sessão do administrador e 500 nas demais rotas): mede a moldura, não os dados.
const SAIDA = join(__dirname, 'saida');
const PERFIL = {
  id: 'ref-admin',
  nome: 'Marina Santos',
  email: 'marina@contabilbase.com.br',
  papel: 'ADMIN',
  escritorio: { id: 'ref', nome: 'Contabilbase' },
  modulos: ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS', 'FOLHA'],
};
const PREFIXOS_DA_API = ['/inicio', '/pessoas', '/admissoes', '/ponto', '/ausencias', '/lembretes', '/empresas', '/configuracoes', '/folha'];

let referencia: ServidorReferencia;

test.beforeAll(async () => {
  referencia = await iniciarReferencia();
});

test.afterAll(async () => {
  await referencia.fechar();
});

function mockarApi(pagina: Page): Promise<void> {
  return pagina.route('**/*', (rota) => {
    const url = rota.request().url();
    const caminho = new URL(url).pathname;
    if (url.startsWith(referencia.url) || caminho.startsWith('/app/')) return rota.continue();
    if (caminho === '/auth/eu') return rota.fulfill({ json: PERFIL });
    const ehApi = PREFIXOS_DA_API.some((p) => caminho === p || caminho.startsWith(`${p}/`)) || caminho.startsWith('/auth/');
    return ehApi ? rota.fulfill({ status: 500, json: {} }) : rota.continue();
  });
}

async function cabecalhoDaReferencia(pagina: Page): Promise<Buffer> {
  await pagina.goto(`${referencia.url}/${encodeURI(CASCO)}`);
  const topo = pagina.locator('header').first();
  await topo.waitFor();
  await pagina.waitForTimeout(2000);
  return topo.screenshot();
}

async function telasDoApp(pagina: Page, caminho = '/app/'): Promise<{ topo: Buffer; inicio: Buffer }> {
  await pagina.goto(caminho);
  const topo = pagina.locator('header.topo');
  await topo.waitFor();
  await pagina.waitForTimeout(1000);
  return { topo: await topo.screenshot(), inicio: await pagina.screenshot({ fullPage: true }) };
}

function gravar(projeto: string, nome: string, png: Buffer | string): void {
  const bytes = typeof png === 'string' ? Buffer.from(png, 'base64') : png;
  writeFileSync(join(SAIDA, `${projeto}-${nome}.png`), bytes);
}

function resumo(c: Comparacao): Omit<Comparacao, 'diffPng'> {
  const { diffPng: _descartado, ...dados } = c;
  return dados;
}

test('mede topo e Início: referência x app', async ({ page }, info) => {
  test.setTimeout(300_000);
  const projeto = info.project.name;
  mkdirSync(SAIDA, { recursive: true });
  await mockarApi(page);

  const topoRef = await cabecalhoDaReferencia(page);
  const inicioRef = await capturaReferencia(page, referencia.url, TELA_INICIO);
  const app = await telasDoApp(page);
  const pessoasRef = await capturaReferencia(page, referencia.url, TELAS.find((t) => t.id === 'pessoas') as Tela);
  const appPessoas = await telasDoApp(page, '/app/pessoas');

  const topo = await comparar(page, topoRef, app.topo);
  const inicio = await comparar(page, inicioRef, app.inicio);
  const pessoas = await comparar(page, pessoasRef, appPessoas.inicio);
  gravar(projeto, 'pessoas-referencia', pessoasRef);
  gravar(projeto, 'pessoas-app', appPessoas.inicio);
  gravar(projeto, 'pessoas-diff', pessoas.diffPng);

  gravar(projeto, 'topo-referencia', topoRef);
  gravar(projeto, 'topo-app', app.topo);
  gravar(projeto, 'topo-diff', topo.diffPng);
  gravar(projeto, 'inicio-referencia', inicioRef);
  gravar(projeto, 'inicio-app', app.inicio);
  gravar(projeto, 'inicio-diff', inicio.diffPng);
  writeFileSync(
    join(SAIDA, `medicao-${projeto}.json`),
    JSON.stringify({ projeto, data: new Date().toISOString(), topo: resumo(topo), inicio: resumo(inicio), pessoas: resumo(pessoas) }, null, 2),
  );
  expect(topo.pixels).toBeGreaterThan(0);
});
