import { normalizarParaBusca } from '../comum/normalizar-busca';
import type { SituacaoDia } from '../ponto/regras/situacao';

export const SITUACOES_PAINEL = [
  'TODOS',
  'NA_EMPRESA',
  'ATRASADO',
  'AUSENTE',
  'EM_FERIAS',
] as const;
export type SituacaoPainel = (typeof SITUACOES_PAINEL)[number];

// Situacao que aparece no painel. NAO_UTIL vira null (dia nao util nao conta como ausente).
export type SituacaoPainelDia = Exclude<SituacaoDia, 'NAO_UTIL'>;

export type GestorPainel = { vinculoId: string; nome: string };

export type LinhaPainel = {
  vinculoId: string;
  pessoaId: string;
  nome: string;
  cargo: string;
  area: string | null;
  dataAdmissao: string;
  gestor: GestorPainel | null;
  situacaoDia: SituacaoPainelDia | null;
  entrada: string | null;
  atrasoMin: number | null;
  saldoFeriasDias: number | null;
  bancoHorasMin: number | null;
};

export type Contadores = {
  todos: number;
  naEmpresa: number | null;
  atrasados: number | null;
  ausentes: number | null;
  emFerias: number | null;
};

export type ModulosLigados = { ponto: boolean; ferias: boolean };

// Situacao do dia vinda do Ponto. Dia nao util e null.
export function situacaoDaLinha(
  situacao: SituacaoDia | null,
): SituacaoPainelDia | null {
  if (situacao === null || situacao === 'NAO_UTIL') return null;
  return situacao;
}

const presente = (l: LinhaPainel): boolean =>
  l.situacaoDia === 'PRESENTE' || l.situacaoDia === 'ATRASADO';

// Contadores sobre TODOS os vinculos ativos (antes de filtro de situacao e busca).
// Modulo desligado = contador null (nao zero): o escritorio nao contratou o dado.
export function contadores(
  linhas: LinhaPainel[],
  modulos: ModulosLigados,
): Contadores {
  const conta = (f: (l: LinhaPainel) => boolean) => linhas.filter(f).length;
  return {
    todos: linhas.length,
    naEmpresa: modulos.ponto ? conta(presente) : null,
    atrasados: modulos.ponto
      ? conta((l) => l.situacaoDia === 'ATRASADO')
      : null,
    ausentes: modulos.ponto ? conta((l) => l.situacaoDia === 'AUSENTE') : null,
    emFerias: modulos.ferias
      ? conta((l) => l.situacaoDia === 'EM_FERIAS')
      : null,
  };
}

function situacaoAceita(l: LinhaPainel, situacao: SituacaoPainel): boolean {
  if (situacao === 'TODOS') return true;
  if (situacao === 'NA_EMPRESA') return presente(l);
  return l.situacaoDia === situacao;
}

// Busca: nome, cargo ou id do vinculo, sem acento e sem diferenca de caixa. Termo vazio acha tudo.
function buscaAceita(l: LinhaPainel, termo: string): boolean {
  if (termo === '') return true;
  const alvo = normalizarParaBusca(termo);
  return (
    normalizarParaBusca(l.nome).includes(alvo) ||
    normalizarParaBusca(l.cargo).includes(alvo) ||
    l.vinculoId.toLowerCase().includes(termo.toLowerCase())
  );
}

export function filtrarPainel(
  linhas: LinhaPainel[],
  situacao: SituacaoPainel,
  busca: string,
): LinhaPainel[] {
  const termo = busca.trim();
  return linhas.filter(
    (l) => situacaoAceita(l, situacao) && buscaAceita(l, termo),
  );
}

export type AreaPainel = {
  area: string | null;
  total: number;
  naEmpresa: number | null;
  itens: LinhaPainel[];
};

const comparaTexto = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

// Areas em ordem alfabetica, "Sem area" (area nula) por ultimo. Itens por nome, desempate por vinculo.
export function agruparAreas(
  linhas: LinhaPainel[],
  modulos: ModulosLigados,
): AreaPainel[] {
  const porArea = new Map<string | null, LinhaPainel[]>();
  for (const l of linhas) {
    const lista = porArea.get(l.area) ?? [];
    lista.push(l);
    porArea.set(l.area, lista);
  }
  const chaves = [...porArea.keys()].sort((a, b) => {
    if (a === null) return b === null ? 0 : 1;
    if (b === null) return -1;
    return comparaTexto(a, b);
  });
  return chaves.map((area) => {
    const itens = (porArea.get(area) ?? []).sort(
      (a, b) =>
        comparaTexto(a.nome, b.nome) || comparaTexto(a.vinculoId, b.vinculoId),
    );
    return {
      area,
      total: itens.length,
      naEmpresa: modulos.ponto ? itens.filter(presente).length : null,
      itens,
    };
  });
}
