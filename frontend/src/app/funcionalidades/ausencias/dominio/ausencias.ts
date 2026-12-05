export const TIPOS_AUSENCIA = [
  'FERIAS',
  'ATESTADO',
  'LICENCA',
  'FALTA',
  'OUTRO',
] as const;
export type TipoAusencia = (typeof TIPOS_AUSENCIA)[number];

export type SituacaoAusencia =
  'PEDIDA' | 'PREVISTA' | 'REGISTRADA' | 'RECUSADA' | 'CANCELADA';
export type OrigemAusencia = 'DIRETA' | 'PEDIDO';

/** Forma pública de uma ausência (CONTRATO-FERIAS e CONTRATO-PEDIDOS-AUSENCIA). Sem nome: só vinculoId. */
export type AusenciaDto = {
  id: string;
  vinculoId: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  dias: number;
  situacao: SituacaoAusencia;
  origem: OrigemAusencia;
  observacao: string | null;
  criadoEm: string;
  decididoEm: string | null;
};

export type PedidoDto = AusenciaDto & { motivoRecusa: string | null };

export type ResumoAusencias = {
  pedidos: number;
  emFeriasAgora: number;
  comAtestadoAgora: number;
};

export type ItemCalendario = {
  id: string;
  vinculoId: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  situacao: SituacaoAusencia;
};

export type SaldoFerias = { vinculoId: string; saldoDias: number };

export type NovoPedido = {
  vinculoId: string;
  tipo: TipoAusencia;
  inicio: string;
  fim: string;
  observacao?: string;
};

export type AcaoDecisao = 'aprovar' | 'recusar' | 'desfazer-decisao';

/** Janela fixa do calendário: 7 semanas, a partir do dia 1 do mês atual (design "Ausências"). */
export const DIAS_JANELA = 49;

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const MESES = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** Dia civil de São Paulo no formato AAAA-MM-DD, qualquer que seja o fuso de quem roda. */
export function hojeSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** Soma dias corridos a uma data AAAA-MM-DD, em UTC (sem depender do fuso de quem roda). */
export function somarDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

/** Dias corridos de `de` até `ate` (zero quando é o mesmo dia). */
export function diasEntre(de: string, ate: string): number {
  return Math.round(
    (Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) /
      86_400_000,
  );
}

/** Desfazer decisão só vale antes do início do período (CONTRATO-PEDIDOS-AUSENCIA); depois disso a API responde 409. */
export function podeDesfazerDecisao(inicio: string, hoje: string): boolean {
  return inicio > hoje;
}

/** Pedido só vai à API com datas bem formadas e fim não antes do início. */
export function periodoValido(inicio: string, fim: string): boolean {
  return DATA_ISO.test(inicio) && DATA_ISO.test(fim) && inicio <= fim;
}

/** Primeiro dia da janela do calendário: dia 1 do mês de hoje. */
export function inicioJanela(hoje: string): string {
  return `${hoje.slice(0, 8)}01`;
}

export type Marca = { esquerdaPct: number; rotulo: string };

/** Rótulos do topo do gantt: dia 1 (com o mês) e cada domingo-referência (dias 7, 14, 21, 28). */
export function marcasDoEixo(de: string): Marca[] {
  const marcas: Marca[] = [];
  for (let indice = 0; indice < DIAS_JANELA; indice++) {
    const iso = somarDias(de, indice);
    const dia = Number(iso.slice(8, 10));
    const mes = Number(iso.slice(5, 7));
    if (dia === 1) {
      marcas.push({
        esquerdaPct: (indice / DIAS_JANELA) * 100,
        rotulo: `1 ${MESES[mes - 1]}`,
      });
    } else if (dia % 7 === 0) {
      marcas.push({
        esquerdaPct: (indice / DIAS_JANELA) * 100,
        rotulo: String(dia),
      });
    }
  }
  return marcas;
}

/** Largura mínima, em px, para a data caber dentro da barra ("5 a 11 dez" a 13px, com folga). */
export const LARGURA_MINIMA_ROTULO_PX = 96;

export type BarraGantt = {
  id: string;
  situacao: 'APROVADA' | 'PEDIDA';
  esquerdaPct: number;
  larguraPct: number;
  /** Rótulo cabe dentro da barra na largura medida; senão vai para fora, à direita. */
  rotuloDentro: boolean;
  inicio: string;
  fim: string;
  tipo: TipoAusencia;
};

export type LinhaGantt = {
  vinculoId: string;
  nome: string;
  barras: BarraGantt[];
};

/**
 * Monta as linhas do calendário: uma por pessoa com algum período dentro da janela.
 * Recusada e cancelada não entram (o backend já não as devolve; filtro de segurança aqui).
 * `larguraTrilhoPx` é a largura medida na tela; sem ela, o rótulo cabe a partir de 7 dias.
 */
export function montarGantt(
  itens: ItemCalendario[],
  de: string,
  nomeDe: (vinculoId: string) => string,
  larguraTrilhoPx?: number,
): LinhaGantt[] {
  const ate = somarDias(de, DIAS_JANELA - 1);
  const porPessoa = new Map<string, LinhaGantt>();
  for (const item of itens) {
    if (item.situacao === 'RECUSADA' || item.situacao === 'CANCELADA') continue;
    if (item.fim < de || item.inicio > ate) continue;
    const inicioIdx = Math.max(0, diasEntre(de, item.inicio));
    const fimIdx = Math.min(DIAS_JANELA - 1, diasEntre(de, item.fim));
    const span = fimIdx - inicioIdx + 1;
    const larguraBarraPx =
      larguraTrilhoPx === undefined
        ? undefined
        : (span / DIAS_JANELA) * larguraTrilhoPx;
    const barra: BarraGantt = {
      id: item.id,
      situacao: item.situacao === 'PEDIDA' ? 'PEDIDA' : 'APROVADA',
      esquerdaPct: (inicioIdx / DIAS_JANELA) * 100,
      larguraPct: (span / DIAS_JANELA) * 100,
      rotuloDentro:
        larguraBarraPx === undefined
          ? span >= 7
          : larguraBarraPx >= LARGURA_MINIMA_ROTULO_PX,
      inicio: item.inicio,
      fim: item.fim,
      tipo: item.tipo,
    };
    const linha = porPessoa.get(item.vinculoId) ?? {
      vinculoId: item.vinculoId,
      nome: nomeDe(item.vinculoId),
      barras: [],
    };
    linha.barras.push(barra);
    porPessoa.set(item.vinculoId, linha);
  }
  return [...porPessoa.values()].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR'),
  );
}

/** Posição da linha "hoje" em %, ou null quando hoje está fora da janela. */
export function posicaoHoje(de: string, hoje: string): number | null {
  const indice = diasEntre(de, hoje);
  if (indice < 0 || indice >= DIAS_JANELA) return null;
  return ((indice + 0.5) / DIAS_JANELA) * 100;
}

const MESES_EXTENSO = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** "dezembro e janeiro" para o subtítulo do hero, a partir da janela do calendário. */
export function descreverJanela(de: string, ate: string): string {
  const mesDe = MESES_EXTENSO[Number(de.slice(5, 7)) - 1];
  const mesAte = MESES_EXTENSO[Number(ate.slice(5, 7)) - 1];
  return mesDe === mesAte ? mesDe : `${mesDe} e ${mesAte}`;
}

/** Quatro maiores saldos (o backend já ordena; a tela só corta por segurança). */
export function maioresSaldos(
  saldos: SaldoFerias[],
  limite = 4,
): SaldoFerias[] {
  return [...saldos].sort((a, b) => b.saldoDias - a.saldoDias).slice(0, limite);
}
