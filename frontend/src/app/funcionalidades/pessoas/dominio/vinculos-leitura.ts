import { isoParaBr } from '../../../compartilhado/data-br';

/** Alteração contratual gravada (GET /vinculos/:id/historico). Vem do mais antigo ao mais novo. */
export type CampoHistorico = 'CARGO' | 'AREA' | 'GESTOR';

export type AlteracaoHistorico = {
  id: string;
  campo: CampoHistorico;
  valorAnterior: string | null;
  valorNovo: string | null;
  /** AAAA-MM-DD, dia civil. */
  vigenteDesde: string;
  /** Instante ISO: a tela mostra o dia em São Paulo. */
  criadoEm: string;
};

export type EventoHistorico = {
  id: string;
  titulo: string;
  subtitulo: string;
  /** Só o evento mais recente recebe o ponto azul. */
  atual: boolean;
};

export type JanelaEstabilidade = {
  inicio: string;
  fim: string;
  estabilidadeAte: string;
};

export type EstabilidadeVinculo = {
  emEstabilidade: boolean;
  janelas: JanelaEstabilidade[];
};

/** Exceção de desligamento em estabilidade. `motivo` só vai à tela quando o analista clica em "Ver motivo". */
export type ExcecaoVinculo = {
  id: string;
  tipo: string;
  motivo: string | null;
  ilegivel: boolean;
  dataDesligamento: string;
  janelaFim: string;
  criadoPorId: string;
  criadoEm: string;
};

export type LinhaExcecao = {
  id: string;
  titulo: string;
  registrada: string;
  motivo: string | null;
  ilegivel: boolean;
};

/** Valores do vínculo numa data passada (GET /vinculos/:id/na-data). */
export type ValoresNaData = {
  data: string;
  cargo: string;
  area: string | null;
  gestorVinculoId: string | null;
};

export const TITULO_JUSTA_CAUSA_ESTABILIDADE = 'Justa causa em estabilidade';

const FUSO_PRODUTO = 'America/Sao_Paulo';

/** Dia civil de um instante, em São Paulo, como AAAA-MM-DD. Não depende do fuso do aparelho. */
export function diaSaoPaulo(instante: string): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_PRODUTO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(instante));
  const valor = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}

/** Em dd/mm/aaaa, a partir de um instante, no dia de São Paulo. */
export function dataSaoPauloBr(instante: string): string {
  return isoParaBr(diaSaoPaulo(instante));
}

/**
 * Eventos da linha do tempo, do mais novo ao mais antigo. O backend manda do mais antigo;
 * a ordem de chegada é a da sequência, então inverter a lista mantém o desempate certo.
 * `nomeGestor` recebe o id do vínculo do gestor e devolve o nome (ou "Gestor definido").
 */
export function eventosDoHistorico(
  alteracoes: AlteracaoHistorico[],
  nomeGestor: (vinculoId: string) => string,
): EventoHistorico[] {
  return [...alteracoes].reverse().map((alteracao, indice) => {
    const antes = valorDoCampo(alteracao, alteracao.valorAnterior, nomeGestor);
    const depois = valorDoCampo(alteracao, alteracao.valorNovo, nomeGestor);
    return {
      id: alteracao.id,
      titulo: `${rotuloCampo(alteracao.campo)}: ${antes} → ${depois}`,
      subtitulo: `Vigente desde ${isoParaBr(alteracao.vigenteDesde)} · criado em ${dataSaoPauloBr(alteracao.criadoEm)}`,
      atual: indice === 0,
    };
  });
}

function rotuloCampo(campo: CampoHistorico): string {
  if (campo === 'CARGO') return 'Cargo';
  if (campo === 'AREA') return 'Área';
  return 'Gestor';
}

function valorDoCampo(
  alteracao: AlteracaoHistorico,
  valor: string | null,
  nomeGestor: (vinculoId: string) => string,
): string {
  if (alteracao.campo === 'GESTOR') {
    return valor ? nomeGestor(valor) : 'Sem gestor';
  }
  return valor ?? '—';
}

/**
 * Data até a qual o vínculo está em estabilidade hoje. Mesma regra do backend: a janela cobre o dia
 * de início ao fim da estabilidade, inclusive. Sem janela que cubra hoje = null (sem faixa).
 */
export function estabilidadeAteHoje(
  janelas: JanelaEstabilidade[],
  hoje: string,
): string | null {
  const cobrem = janelas
    .filter((j) => j.inicio <= hoje && hoje <= j.estabilidadeAte)
    .map((j) => j.estabilidadeAte);
  if (cobrem.length === 0) return null;
  return cobrem.reduce((maior, ate) => (ate > maior ? ate : maior));
}

/** Linhas da aba Exceções. Sem data de quem registrou: a API manda só o id, e a tela não inventa nome. */
export function linhasDasExcecoes(excecoes: ExcecaoVinculo[]): LinhaExcecao[] {
  return excecoes.map((excecao) => ({
    id: excecao.id,
    titulo: TITULO_JUSTA_CAUSA_ESTABILIDADE,
    registrada: `Registrada em ${dataSaoPauloBr(excecao.criadoEm)}`,
    motivo: excecao.motivo,
    ilegivel: excecao.ilegivel,
  }));
}

/** Data de hoje em dd/mm/aaaa → AAAA-MM-DD, ou null se não for uma data real. */
export function dataConsultaIso(br: string): string | null {
  const achado = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  if (!achado) return null;
  const [, dia, mes, ano] = achado;
  const iso = `${ano}-${mes}-${dia}`;
  const data = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== iso) {
    return null;
  }
  return iso;
}
