import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Comparacao } from './folha-comparacao';
import {
  COMPETENCIAS_2025,
  COMPETENCIAS_2026,
  EMPRESA,
  LINHAS_NOVEMBRO,
  PAINEL_FOLHA,
} from './fixtures/folha';

// Apoio do harness da Folha: API mockada com os dados do protótipo, data fixa e gravação da saída.
export const SAIDA = join(__dirname, 'saida');
export const DATA_FIXA = new Date('2026-12-03T10:00:00-03:00');
const PERFIL = {
  id: 'ref-admin',
  nome: 'Marina Santos',
  email: 'marina@contabilbase.com.br',
  papel: 'ADMIN',
  escritorio: { id: 'ref', nome: 'Contabilbase' },
  modulos: ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS', 'FOLHA'],
};
const PREFIXOS_DA_API = [
  '/inicio',
  '/pessoas',
  '/admissoes',
  '/ponto',
  '/ausencias',
  '/lembretes',
  '/empresas',
  '/configuracoes',
  '/folha',
];

function resposta(
  caminho: string,
  busca: URLSearchParams,
): unknown | undefined {
  if (caminho === '/auth/eu') return PERFIL;
  if (caminho === '/empresas')
    return { itens: [EMPRESA], total: 1, pagina: 1, tamanho: 100 };
  if (caminho === '/pessoas/painel') return PAINEL_FOLHA;
  if (caminho === '/folha/competencias')
    return {
      itens:
        busca.get('ano') === '2025' ? COMPETENCIAS_2025 : COMPETENCIAS_2026,
    };
  if (/^\/folha\/competencias\/[^/]+\/linhas$/.test(caminho))
    return LINHAS_NOVEMBRO;
  return undefined;
}

/** Referência e app veem o mesmo conjunto de dados; rotas de API sem fixture devolvem 500. */
export function mockarApi(pagina: Page, urlReferencia: string): Promise<void> {
  return pagina.route('**/*', (rota) => {
    const url = rota.request().url();
    const alvo = new URL(url);
    if (url.startsWith(urlReferencia) || alvo.pathname.startsWith('/app/'))
      return rota.continue();
    const json = resposta(alvo.pathname, alvo.searchParams);
    if (json !== undefined) return rota.fulfill({ json });
    const ehApi =
      PREFIXOS_DA_API.some(
        (p) => alvo.pathname === p || alvo.pathname.startsWith(`${p}/`),
      ) || alvo.pathname.startsWith('/auth/');
    return ehApi ? rota.fulfill({ status: 500, json: {} }) : rota.continue();
  });
}

export function alturaDoPng(png: Buffer): number {
  return png.readUInt32BE(20);
}

/** Y onde termina a moldura (primeiro header da página), em pixels de página. */
export async function fimDaMoldura(
  pagina: Page,
  seletor: string,
): Promise<number> {
  const caixa = await pagina.locator(seletor).first().boundingBox();
  if (!caixa) throw new Error(`moldura não encontrada: ${seletor}`);
  return Math.round(caixa.y + caixa.height);
}

export function gravar(
  projeto: string,
  nome: string,
  png: Buffer | string,
): void {
  const bytes = typeof png === 'string' ? Buffer.from(png, 'base64') : png;
  writeFileSync(join(SAIDA, `${projeto}-${nome}.png`), bytes);
}

export function resumo(c: Comparacao): Omit<Comparacao, 'diffPng'> {
  const { diffPng: _descartado, ...dados } = c;
  return dados;
}
