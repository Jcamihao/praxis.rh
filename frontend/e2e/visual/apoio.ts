import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Comparacao } from './comparacao';
import {
  AJUSTES_BANCO,
  CALENDARIO_AUSENCIA,
  PEDIDOS_AUSENCIA,
  RESUMO_AUSENCIA,
  SALDOS_AUSENCIA,
  DETALHE_PESSOA,
  EMPRESAS,
  FERIADOS_ANO_2026,
  JORNADA_PADRAO,
  MES_NOVEMBRO,
  VINCULO_MES,
  INICIO,
  PAINEL_GESTORES,
  PAINEL_PESSOAS,
  PESSOA_ID,
  PONTO_BANCO,
  PONTO_HOJE,
  PONTO_PENDENCIAS,
} from './fixtures/prototipo';

// Apoio comum dos testes visuais: API mockada com os dados do protótipo, data fixa e gravação da saída.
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

/** Referência e app veem o mesmo conjunto de dados; rotas de API sem fixture devolvem 500. */
export function mockarApi(pagina: Page, urlReferencia: string): Promise<void> {
  return pagina.route('**/*', (rota) => {
    const url = rota.request().url();
    const caminho = new URL(url).pathname;
    if (url.startsWith(urlReferencia) || caminho.startsWith('/app/'))
      return rota.continue();
    if (caminho === '/auth/eu') return rota.fulfill({ json: PERFIL });
    if (caminho === '/inicio') return rota.fulfill({ json: INICIO });
    if (caminho === '/empresas') return rota.fulfill({ json: EMPRESAS });
    if (caminho === '/pessoas/painel')
      return rota.fulfill({
        json: new URL(url).searchParams.has('empresaClienteId')
          ? PAINEL_GESTORES
          : PAINEL_PESSOAS,
      });
    if (caminho === `/ponto/${VINCULO_MES}`)
      return rota.fulfill({ json: MES_NOVEMBRO });
    if (caminho === `/ponto/${VINCULO_MES}/jornada`)
      return rota.fulfill({ json: JORNADA_PADRAO });
    if (caminho === `/ponto/${VINCULO_MES}/banco-horas/ajustes`)
      return rota.fulfill({ json: AJUSTES_BANCO });
    if (caminho === '/ponto/feriados')
      return rota.fulfill({ json: FERIADOS_ANO_2026 });
    if (caminho === '/ausencias/resumo')
      return rota.fulfill({ json: RESUMO_AUSENCIA });
    if (caminho === '/ausencias/pedidos')
      return rota.fulfill({ json: PEDIDOS_AUSENCIA });
    if (caminho === '/ausencias/calendario')
      return rota.fulfill({ json: CALENDARIO_AUSENCIA });
    if (caminho === '/ausencias/saldos')
      return rota.fulfill({ json: SALDOS_AUSENCIA });
    if (caminho === '/ponto/hoje') return rota.fulfill({ json: PONTO_HOJE });
    if (caminho === '/ponto/pendencias')
      return rota.fulfill({ json: PONTO_PENDENCIAS });
    if (caminho === '/ponto/banco-horas')
      return rota.fulfill({ json: PONTO_BANCO });
    if (caminho === `/pessoas/${PESSOA_ID}`)
      return rota.fulfill({ json: DETALHE_PESSOA });
    const ehApi =
      PREFIXOS_DA_API.some(
        (p) => caminho === p || caminho.startsWith(`${p}/`),
      ) || caminho.startsWith('/auth/');
    return ehApi ? rota.fulfill({ status: 500, json: {} }) : rota.continue();
  });
}

/** Altura em pixels de um PNG (IHDR, bytes 20 a 23). */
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
