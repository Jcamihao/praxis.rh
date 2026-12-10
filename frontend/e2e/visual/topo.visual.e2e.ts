import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { comparar, type Comparacao } from './comparacao';
import { capturaReferencia, iniciarReferencia, type ServidorReferencia } from './referencia';
import { TELAS, type Tela } from './telas';
import { INICIO, PAINEL_PESSOAS } from './fixtures/prototipo';

// Medição do CONTEÚDO (abaixo da moldura) de Início e Pessoas: referência x app, no viewport do projeto.
// A API é mockada com os dados do protótipo (fixtures/prototipo.ts): referência e app veem o mesmo conjunto.
// Data fixada em 3/dez/2026 de manhã, como o protótipo.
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
const DATA_FIXA = new Date('2026-12-03T10:00:00-03:00');

const TELA = (id: string): Tela => TELAS.find((t) => t.id === id) as Tela;
const TELAS_MEDIDAS = [
  { nome: 'inicio', tela: TELA('inicio'), rota: '/app/' },
  { nome: 'pessoas', tela: TELA('pessoas'), rota: '/app/pessoas' },
] as const;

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
    if (caminho === '/inicio') return rota.fulfill({ json: INICIO });
    if (caminho === '/pessoas/painel') return rota.fulfill({ json: PAINEL_PESSOAS });
    const ehApi = PREFIXOS_DA_API.some((p) => caminho === p || caminho.startsWith(`${p}/`)) || caminho.startsWith('/auth/');
    return ehApi ? rota.fulfill({ status: 500, json: {} }) : rota.continue();
  });
}

/** Altura em pixels de um PNG (IHDR, bytes 20 a 23). */
function alturaDoPng(png: Buffer): number {
  return png.readUInt32BE(20);
}

/** Y onde termina a moldura (primeiro header da página), em pixels de página. */
async function fimDaMoldura(pagina: Page, seletor: string): Promise<number> {
  const caixa = await pagina.locator(seletor).first().boundingBox();
  if (!caixa) throw new Error(`moldura não encontrada: ${seletor}`);
  return Math.round(caixa.y + caixa.height);
}

function gravar(projeto: string, nome: string, png: Buffer | string): void {
  const bytes = typeof png === 'string' ? Buffer.from(png, 'base64') : png;
  writeFileSync(join(SAIDA, `${projeto}-${nome}.png`), bytes);
}

function resumo(c: Comparacao): Omit<Comparacao, 'diffPng'> {
  const { diffPng: _descartado, ...dados } = c;
  return dados;
}

for (const medida of TELAS_MEDIDAS) {
  test(`mede conteúdo de ${medida.nome}: referência x app`, async ({ page }, info) => {
    test.setTimeout(300_000);
    const projeto = info.project.name;
    const largura = page.viewportSize()?.width ?? 1440;
    mkdirSync(SAIDA, { recursive: true });
    await page.clock.setFixedTime(DATA_FIXA);
    await mockarApi(page);

    const ref = await capturaReferencia(page, referencia.url, medida.tela);
    const alturaRef = alturaDoPng(ref);
    const corteRef = await fimDaMoldura(page, 'header');

    // O app tem scroll interno: a altura do viewport vai à altura da referência para a página inteira caber.
    await page.setViewportSize({ width: largura, height: alturaRef });
    await page.goto(medida.rota);
    await page.locator('header.topo').waitFor();
    await page.waitForTimeout(1000);
    const app = await page.screenshot({ fullPage: true });
    const corteApp = await fimDaMoldura(page, 'header.topo');

    const c = await comparar(page, ref, app, { a: corteRef, b: corteApp });
    gravar(projeto, `${medida.nome}-referencia`, ref);
    gravar(projeto, `${medida.nome}-app`, app);
    gravar(projeto, `${medida.nome}-diff`, c.diffPng);
    writeFileSync(
      join(SAIDA, `medicao-${projeto}-${medida.nome}.json`),
      JSON.stringify({ projeto, tela: medida.nome, data: new Date().toISOString(), cortes: { referencia: corteRef, app: corteApp }, conteudo: resumo(c) }, null, 2),
    );
    expect(c.pixels).toBeGreaterThan(0);
  });
}
