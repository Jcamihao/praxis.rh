import type { Page } from '@playwright/test';

// Dados das medições de Jornada, Banco de horas e Feriados (Rodada 3, ponto).
// O que o protótipo já tem em prototipo.ts é importado de lá; aqui só entra o que
// a tela própria de Feriados exige a mais: os dois anos com as listas exatas que o
// próprio protótipo mostra na tela (F26/F27 do casco). prototipo.ts só conhece 2026
// — e com "Proclamação" curto, que é o rótulo que a tela de Mês usa.

export {
  AJUSTES_BANCO,
  JORNADA_PADRAO,
  MES_NOVEMBRO,
  VINCULO_MES,
} from './prototipo';

const F26: [string, string][] = [
  ['01/01', 'Confraternização Universal'],
  ['16/02', 'Carnaval'],
  ['17/02', 'Carnaval'],
  ['03/04', 'Sexta-feira Santa'],
  ['21/04', 'Tiradentes'],
  ['01/05', 'Dia do Trabalho'],
  ['04/06', 'Corpus Christi'],
  ['07/09', 'Independência'],
  ['12/10', 'Nossa Senhora Aparecida'],
  ['02/11', 'Finados'],
  ['15/11', 'Proclamação da República'],
  ['20/11', 'Consciência Negra'],
  ['24/12', 'Véspera de Natal (sem expediente)'],
  ['25/12', 'Natal'],
  ['31/12', 'Véspera de Ano-Novo (sem expediente)'],
];
const F27: [string, string][] = [
  ['01/01', 'Confraternização Universal'],
  ['08/02', 'Carnaval'],
  ['09/02', 'Carnaval'],
  ['26/03', 'Sexta-feira Santa'],
  ['21/04', 'Tiradentes'],
  ['01/05', 'Dia do Trabalho'],
  ['27/05', 'Corpus Christi'],
  ['07/09', 'Independência'],
  ['12/10', 'Nossa Senhora Aparecida'],
  ['02/11', 'Finados'],
  ['15/11', 'Proclamação da República'],
  ['20/11', 'Consciência Negra'],
  ['25/12', 'Natal'],
];

function feriadosDoAno(
  ano: number,
  prefixo: string,
  lista: [string, string][],
) {
  return {
    itens: lista.map(([dm, nome], i) => ({
      id: `${prefixo}-${i}`,
      dia: `${ano}-${dm.slice(3, 5)}-${dm.slice(0, 2)}`,
      nome,
    })),
  };
}

export const FERIADOS_DA_TELA_2026 = feriadosDoAno(2026, 'F26', F26);
export const FERIADOS_DA_TELA_2027 = feriadosDoAno(2027, 'F27', F27);

/**
 * Regra registrada depois de mockarApi: vence a dela e devolve o ano pedido.
 * apoio.ts só conhece 2026 e responderia a lista de 2026 também para ?ano=2027.
 * A rota do app (/ponto/feriados) passa: só o caminho de API é interceptado.
 */
export async function mockarFeriadosPorAno(pagina: Page): Promise<void> {
  await pagina.route('**/api/ponto/feriados*', (rota) => {
    const caminho = new URL(rota.request().url()).pathname;
    if (caminho !== '/api/ponto/feriados') return rota.continue();
    const ano = new URL(rota.request().url()).searchParams.get('ano');
    const json =
      ano === '2027'
        ? FERIADOS_DA_TELA_2027
        : ano === '2026'
          ? FERIADOS_DA_TELA_2026
          : { itens: [] };
    return rota.fulfill({ json });
  });
}
