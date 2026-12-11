import { createServer, type Server } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Page } from '@playwright/test';
import type { Tela } from './telas';

// Pasta da referência do dono (versionada): servida em HTTP local para o Chromium carregar os .dc.html.
export const RAIZ_REFERENCIA = resolve(__dirname, '../../design/referencia-2026-12-10');
export const CASCO = 'praxis.rh Protótipo completo.dc.html';
const PORTA_PREFERIDA = 3300;

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jsx': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

export type ServidorReferencia = { url: string; fechar: () => Promise<void> };

function servir(raiz: string): Server {
  return createServer(async (req, res) => {
    const caminho = decodeURIComponent(new URL(req.url ?? '/', 'http://local').pathname);
    const alvo = normalize(join(raiz, caminho));
    if (!alvo.startsWith(raiz)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const arquivo = (await stat(alvo)).isFile() ? alvo : null;
      if (!arquivo) return void res.writeHead(404).end();
      res.writeHead(200, {
        'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(await readFile(arquivo));
    } catch {
      res.writeHead(404).end();
    }
  });
}

function ouvir(servidor: Server, porta: number): Promise<number> {
  return new Promise((ok, falha) => {
    servidor.once('error', falha);
    servidor.listen(porta, '127.0.0.1', () => {
      ok((servidor.address() as AddressInfo).port);
    });
  });
}

/** Sobe a referência na porta 3300 (ou numa porta livre, se ela estiver ocupada). */
export async function iniciarReferencia(): Promise<ServidorReferencia> {
  const servidor = servir(RAIZ_REFERENCIA);
  const porta = await ouvir(servidor, PORTA_PREFERIDA).catch(() => ouvir(servidor, 0));
  return {
    url: `http://127.0.0.1:${porta}`,
    fechar: () => new Promise((ok) => servidor.close(() => ok())),
  };
}

// Esconde a faixa de controles de revisão do protótipo: ela não faz parte do produto.
const OCULTA_CONTROLES = `[aria-label="Controles de revisão"], div[style*="position: fixed"][style*="z-index: 100"] { display: none !important; }`;

export function urlDaTela(base: string, tela: Tela): string {
  const arquivo = `${base}/${encodeURI(tela.arquivo)}`;
  return tela.tela ? `${arquivo}?tela=${tela.tela}&perfil=${tela.perfil}` : arquivo;
}

/** Screenshot da página inteira de uma tela da referência (sem os controles de revisão). */
export async function capturaReferencia(pagina: Page, base: string, tela: Tela, antes?: (pagina: Page) => Promise<void>): Promise<Buffer> {
  await pagina.goto(urlDaTela(base, tela));
  await pagina.addStyleTag({ content: OCULTA_CONTROLES });
  await pagina.waitForTimeout(2500);
  if (antes) {
    await antes(pagina);
    await pagina.waitForTimeout(500);
  }
  return pagina.screenshot({ fullPage: true });
}
