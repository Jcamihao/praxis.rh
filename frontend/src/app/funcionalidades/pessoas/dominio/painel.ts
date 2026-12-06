export const SITUACOES = [
  'TODOS',
  'NA_EMPRESA',
  'ATRASADO',
  'AUSENTE',
  'EM_FERIAS',
] as const;
export type SituacaoFiltro = (typeof SITUACOES)[number];

/** Situação do dia (null em dia não útil: não conta como ausente). */
export type SituacaoDia = 'PRESENTE' | 'ATRASADO' | 'AUSENTE' | 'EM_FERIAS';

export type PessoaPainel = {
  pessoaId: string;
  vinculoId: string;
  nome: string;
  cargo: string;
  situacaoDia: SituacaoDia | null;
  entrada: string | null;
  atrasoMin: number;
  dataAdmissao: string;
  gestor: { vinculoId: string; nome: string } | null;
  saldoFeriasDias: number | null;
  bancoHorasMin: number | null;
};

export type AreaPainel = {
  area: string | null;
  total: number;
  naEmpresa: number;
  itens: PessoaPainel[];
};

export type ContadoresPainel = {
  todos: number;
  naEmpresa: number | null;
  atrasados: number | null;
  ausentes: number | null;
  emFerias: number | null;
};

export type PainelPessoas = {
  contadores: ContadoresPainel;
  areas: AreaPainel[];
};

export type FiltroPainel = {
  situacao: SituacaoFiltro;
  /** Opcional: limita o painel a uma empresa (usado para listar gestores possíveis). */
  empresaClienteId?: string;
};

/** Valor da URL ou o padrão TODOS: nunca deixa passar um valor fora da lista. */
export function situacaoValida(
  valor: string | null | undefined,
): SituacaoFiltro {
  return (SITUACOES as readonly string[]).includes(valor ?? '')
    ? (valor as SituacaoFiltro)
    : 'TODOS';
}

const ROTULOS_SITUACAO: Record<SituacaoDia, string> = {
  PRESENTE: 'Presente',
  ATRASADO: 'Atrasado',
  AUSENTE: 'Ausente',
  EM_FERIAS: 'Em férias',
};

/** Busca por nome ou cargo, sem acento e sem caixa, feita no front sobre a lista já carregada. */
export function filtrarAreas(areas: AreaPainel[], busca: string): AreaPainel[] {
  const termo = normalizar(busca);
  if (!termo) return areas;
  return areas
    .map((area) => {
      const itens = area.itens.filter((pessoa) =>
        normalizar(`${pessoa.nome} ${pessoa.cargo}`).includes(termo),
      );
      return {
        ...area,
        itens,
        total: itens.length,
        naEmpresa: itens.filter(estaNaEmpresa).length,
      };
    })
    .filter((area) => area.itens.length > 0);
}

/** Presente ou atrasado conta como "na empresa" (regra do backend, CONTRATO-PAINEL-INICIO). */
export function estaNaEmpresa(pessoa: PessoaPainel): boolean {
  return pessoa.situacaoDia === 'PRESENTE' || pessoa.situacaoDia === 'ATRASADO';
}

/** Classe da etiqueta de situação: o texto sempre aparece junto, e Ausente também muda a forma (pílula tracejada). */
export function tomSituacao(situacao: SituacaoDia | null): string {
  switch (situacao) {
    case 'PRESENTE':
      return 'presente';
    case 'ATRASADO':
      return 'atrasado';
    case 'EM_FERIAS':
      return 'ferias';
    case 'AUSENTE':
      return 'ausente';
    default:
      return 'sem';
  }
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function rotuloSituacao(situacao: SituacaoDia | null): string {
  return situacao ? ROTULOS_SITUACAO[situacao] : 'Sem situação hoje';
}

/** Minutos com sinal em horas: +2h 30min, -45min, — quando o módulo está desligado. */
export function formatarMinutos(minutos: number | null): string {
  if (minutos === null) return '—';
  if (minutos === 0) return '0h';
  const sinal = minutos > 0 ? '+' : '-';
  const absoluto = Math.abs(minutos);
  const horas = Math.floor(absoluto / 60);
  const resto = absoluto % 60;
  if (horas === 0) return `${sinal}${resto}min`;
  return `${sinal}${horas}h${resto ? ` ${resto}min` : ''}`;
}
