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

/** Rótulos do gantt: início dos meses, semanas do primeiro e dia 11 do segundo. */
export function marcasDoEixo(de: string): Marca[] {
  const mesInicial = Number(de.slice(5, 7));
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
    } else if (mes === mesInicial ? dia % 7 === 0 : dia === 11) {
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

/** Quatro maiores saldos (o backend já ordena; a tela só corta por segurança). */
export function maioresSaldos(
  saldos: SaldoFerias[],
  limite = 4,
): SaldoFerias[] {
  return [...saldos].sort((a, b) => b.saldoDias - a.saldoDias).slice(0, limite);
}

/** Período de férias por aquisição (GET /vinculos/:id/saldo-ferias). */
export type PeriodoSaldo = {
  aquisitivoInicio: string;
  aquisitivoFim: string;
  direito: number;
  usado: number;
  previsto: number;
  saldo: number;
  fracoes: number;
};

/** Quem pode receber um pedido, com o que o diálogo precisa saber da pessoa. */
export type PessoaDoPedido = {
  vinculoId: string;
  nome: string;
  cargo: string;
  area?: string | null;
  dataAdmissao: string;
};

/** Tipos do diálogo Novo pedido, na ordem do design. */
export const OPCOES_TIPO_PEDIDO: { valor: TipoAusencia; rotulo: string }[] = [
  { valor: 'FERIAS', rotulo: 'Férias' },
  { valor: 'LICENCA', rotulo: 'Licença' },
  { valor: 'ATESTADO', rotulo: 'Atestado' },
  { valor: 'FALTA', rotulo: 'Falta justificada' },
];

export const LIMITE_FERIAS_DIAS = 30;
export const LIMITE_PERIODOS_FERIAS = 3;
export const TAMANHO_MOTIVO_MAX = 200;

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Meses inteiros de vínculo entre a admissão e hoje (AAAA-MM-DD). */
export function mesesDeVinculo(admissao: string, hoje: string): number {
  const meses =
    (Number(hoje.slice(0, 4)) - Number(admissao.slice(0, 4))) * 12 +
    Number(hoje.slice(5, 7)) -
    Number(admissao.slice(5, 7));
  return Number(hoje.slice(8, 10)) < Number(admissao.slice(8, 10))
    ? meses - 1
    : meses;
}

/** "março de 2022" para a linha "Vínculo desde". */
export function mesAnoPorExtenso(iso: string): string {
  return `${MESES_EXTENSO[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
}

/** Dias corridos do período, as duas pontas contando; null se faltar data ou o fim vier antes. */
export function diasDoPeriodo(
  inicio: string | null,
  fim: string | null,
): number | null {
  if (!inicio || !fim || fim < inicio) return null;
  return diasEntre(inicio, fim) + 1;
}

function diaSemana(iso: string): string {
  return DIAS_SEMANA[new Date(`${iso}T00:00:00Z`).getUTCDay()];
}

/** "12 dias corridos · seg, 05/01 a sex, 16/01". */
export function resumoDoPeriodo(inicio: string, fim: string): string {
  const dias = diasEntre(inicio, fim) + 1;
  const curto = (iso: string) =>
    `${diaSemana(iso)}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  return `${dias} ${dias === 1 ? 'dia corrido' : 'dias corridos'} · ${curto(inicio)} a ${curto(fim)}`;
}

export type RegraFerias = { ok: boolean; titulo: string; detalhe: string };

export type AnaliseFerias = {
  saldo: number;
  depois: string;
  regras: RegraFerias[];
  erro: string;
};

function dias(n: number): string {
  return `${n} ${n === 1 ? 'dia' : 'dias'}`;
}

/** Período aquisitivo a que as férias pertencem: o último já completo antes do início. */
export function periodoDeReferencia(
  periodos: PeriodoSaldo[],
  data: string,
): PeriodoSaldo | null {
  const completos = periodos.filter((p) => p.aquisitivoFim < data);
  return completos.length ? completos[completos.length - 1] : null;
}

/**
 * Regras objetivas de férias do design (12 meses, até 3 períodos, até 30 dias, dentro do saldo).
 * É só orientação: a API confere de novo e responde 400 com o texto do contrato.
 */
export function analisarFerias(entrada: {
  dataAdmissao: string;
  hoje: string;
  inicio: string | null;
  nDias: number | null;
  periodos: PeriodoSaldo[];
}): AnaliseFerias {
  const { dataAdmissao, hoje, inicio, nDias, periodos } = entrada;
  const meses = mesesDeVinculo(dataAdmissao, hoje);
  const ref = periodoDeReferencia(periodos, inicio ?? hoje);
  const saldo = ref?.saldo ?? 0;
  const usados = ref?.fracoes ?? 0;
  const regras: RegraFerias[] = [
    {
      ok: meses >= 12,
      titulo: 'Depois de 12 meses de vínculo',
      detalhe: `Vínculo desde ${mesAnoPorExtenso(dataAdmissao)}.`,
    },
    {
      ok: usados < LIMITE_PERIODOS_FERIAS,
      titulo: 'Em até 3 períodos',
      detalhe: `Períodos usados neste ciclo: ${usados} de 3.`,
    },
    {
      ok: !nDias || nDias <= LIMITE_FERIAS_DIAS,
      titulo: 'Até 30 dias',
      detalhe: nDias ? `Este pedido: ${dias(nDias)}.` : 'Escolha as datas.',
    },
    {
      ok: !nDias || nDias <= saldo,
      titulo: 'Dentro do saldo',
      detalhe: `Saldo: ${saldo} dias.`,
    },
  ];
  let erro = '';
  if (meses < 12) {
    erro =
      'Férias só depois de 12 meses de vínculo. Escolha outro tipo de ausência.';
  } else if (usados >= LIMITE_PERIODOS_FERIAS) {
    erro =
      'Os 3 períodos de férias deste ciclo já foram usados. Escolha outro tipo de ausência.';
  } else if (nDias && nDias > LIMITE_FERIAS_DIAS) {
    erro = 'Férias vão até 30 dias. Encurte o período.';
  } else if (nDias && nDias > saldo) {
    erro = 'O período passa do saldo de férias. Encurte o período.';
  }
  const depois =
    nDias && nDias <= saldo
      ? `Depois deste pedido: ${dias(saldo - nDias)}.`
      : '';
  return { saldo, depois, regras, erro };
}

export type ErrosPedido = { pessoa?: string; inicio?: string; fim?: string };

/** Erros de campo do diálogo (textos do design). Datas em ISO ou null quando não casaram. */
export function validarPedido(entrada: {
  vinculoId: string;
  inicioBr: string;
  fimBr: string;
  inicio: string | null;
  fim: string | null;
}): ErrosPedido {
  const erros: ErrosPedido = {};
  if (!entrada.vinculoId) erros.pessoa = 'Escolha a pessoa.';
  if (!entrada.inicio) {
    erros.inicio = entrada.inicioBr
      ? 'Data de início inválida. Use dd/mm/aaaa.'
      : 'Informe o início.';
  }
  if (!entrada.fim) {
    erros.fim = entrada.fimBr
      ? 'Data de fim inválida. Use dd/mm/aaaa.'
      : 'Informe o fim.';
  } else if (entrada.inicio && entrada.fim < entrada.inicio) {
    erros.fim = 'O fim precisa ser no mesmo dia ou depois do início.';
  }
  return erros;
}
