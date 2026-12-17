export type SituacaoPontoDia =
  'PRESENTE' | 'ATRASADO' | 'AUSENTE' | 'EM_FERIAS' | 'NAO_UTIL';

export type ItemHoje = {
  vinculoId: string;
  situacao: SituacaoPontoDia;
  entrada: string | null;
  saidaIntervalo: string | null;
  retornoIntervalo: string | null;
  saida: string | null;
  atrasoMin: number;
  trabalhadoHojeMin: number | null;
};

export type PontoHoje = {
  data: string;
  entradas: number;
  atrasos: number;
  ausentes: number;
  emFerias: number;
  pendencias: number;
  bancoEquipeMin: number;
  itens: ItemHoje[];
};

export type PendenciaPonto = {
  vinculoId: string;
  dia: string;
  lembrado: boolean;
};

export type BancoEquipe = {
  equipeMin: number;
  itens: { vinculoId: string; saldoMin: number }[];
};

/** Batidas de um dia (HH:MM). Para gravar, o backend aceita as mesmas quatro. */
export type Batidas = {
  entrada: string;
  saidaIntervalo: string | null;
  retornoIntervalo: string | null;
  saida: string | null;
};

export type MarcacaoPonto = Batidas & {
  vinculoId: string;
  dia: string;
  atrasoMin: number;
  trabalhadoMin: number | null;
  origem: 'MANUAL' | 'AJUSTADA';
  observacao: string | null;
  atualizadoEm: string;
};

/** Recibo do PUT da marcação: a marcação gravada + a competência fechada do dia (tardia), se houver. */
export type MarcacaoGravada = MarcacaoPonto & { tardia: string | null };

/** Recibo do DELETE da marcação (200): só diz se o dia caía em folha fechada. */
export type ExclusaoMarcacao = { tardia: string | null };

export type MesPonto = {
  dias: MarcacaoPonto[];
  trabalhadoMin: number;
  saldoMesMin: number;
  saldoBancoMin: number;
  pendencias: string[];
};

export type JornadaPonto = {
  entradaPrevista: string;
  jornadaDiariaMin: number;
  diasUteis: number[];
};

export type AjustePonto = {
  id: string;
  dia: string;
  minutos: number;
  motivo: string;
  criadoEm: string;
  /** Opcional: o backend ainda não devolve quem lançou o ajuste. */
  criadoPorNome?: string;
};

export type FeriadoPonto = { id: string; dia: string; nome: string };

export const NOMES_DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function minutosDeHora(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Checa as batidas antes de enviar. A API valida de novo; aqui só se evita o envio ruim.
 * Devolve a mensagem do primeiro problema, ou null.
 */
export function validarBatidas(batidas: Batidas): string | null {
  if (!batidas.entrada) return 'Informe a entrada.';
  const intervalo = [batidas.saidaIntervalo, batidas.retornoIntervalo];
  if (intervalo.some(Boolean) && !intervalo.every(Boolean)) {
    return 'Preencha a saída e a volta do intervalo, ou deixe as duas em branco.';
  }
  const ordem = [
    batidas.entrada,
    batidas.saidaIntervalo,
    batidas.retornoIntervalo,
    batidas.saida,
  ].filter((hora): hora is string => Boolean(hora));
  for (let i = 0; i < ordem.length; i++) {
    if (!HORA.test(ordem[i])) return 'Use o formato de hora HH:MM.';
    if (i > 0 && minutosDeHora(ordem[i]) <= minutosDeHora(ordem[i - 1])) {
      return 'Coloque as batidas em ordem de horário.';
    }
  }
  return null;
}

/** Saldo com sinal: +2h 30min, -45min, 0h. Sem valor (módulo desligado): traço. */
export function formatarSaldo(minutos: number | null): string {
  if (minutos === null) return '—';
  if (minutos === 0) return '0h';
  const sinal = minutos > 0 ? '+' : '−'; // U+2212, como no design
  return `${sinal}${formatarDuracao(Math.abs(minutos))}`;
}

/** Duração sem sinal: 7h 32min, 45min, 8h. */
export function formatarDuracao(minutos: number | null): string {
  if (minutos === null) return '—';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto}min`;
  return resto ? `${horas}h ${String(resto).padStart(2, '0')}min` : `${horas}h`;
}

/** Valida o ajuste de banco antes do envio (a API confere de novo). Minutos zero ou fora de ±720 são recusados. */
export function validarAjusteBanco(ajuste: {
  dia: string;
  minutos: number;
  motivo: string;
}): string | null {
  if (!ajuste.dia) return 'Informe o dia.';
  if (
    !Number.isInteger(ajuste.minutos) ||
    ajuste.minutos === 0 ||
    Math.abs(ajuste.minutos) > 720
  ) {
    return 'Use entre -720 e 720 minutos, e não zero.';
  }
  if (!ajuste.motivo.trim()) return 'Informe o motivo.';
  if (ajuste.motivo.trim().length > 200)
    return 'Use até 200 caracteres no motivo.';
  return null;
}

/** Valida a jornada: entrada prevista em HH:MM, jornada de 60 a 720 minutos e ao menos um dia útil. */
export function validarJornada(jornada: JornadaPonto): string | null {
  if (!HORA.test(jornada.entradaPrevista))
    return 'Use o formato de hora HH:MM.';
  if (
    !Number.isInteger(jornada.jornadaDiariaMin) ||
    jornada.jornadaDiariaMin < 60 ||
    jornada.jornadaDiariaMin > 720
  ) {
    return 'Use de 60 a 720 minutos na jornada diária.';
  }
  if (jornada.diasUteis.length === 0) return 'Escolha pelo menos um dia útil.';
  return null;
}

export type BarraBanco = {
  lado: 'direita' | 'esquerda' | null;
  larguraPct: number;
};

/**
 * Barra divergente do banco (design Ponto): positivo à direita em preto, negativo à esquerda em azul.
 * A largura é proporcional ao maior valor absoluto da equipe.
 */
export function barraBanco(saldo: number, maiorAbsoluto: number): BarraBanco {
  if (saldo === 0 || maiorAbsoluto === 0) return { lado: null, larguraPct: 0 };
  return {
    lado: saldo > 0 ? 'direita' : 'esquerda',
    larguraPct: (Math.abs(saldo) / maiorAbsoluto) * 50,
  };
}

export function maiorAbsoluto(saldos: number[]): number {
  return saldos.reduce((maior, valor) => Math.max(maior, Math.abs(valor)), 0);
}

/** Dia civil de São Paulo por extenso: "Quinta, 3 de dezembro". */
export function dataHojeExtenso(agora: Date): string {
  const texto = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  }).format(agora);
  const [diaSemana, resto] = texto.split(', ');
  const semana = diaSemana.replace('-feira', '');
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${resto}`;
}

/** Hora atual de São Paulo em HH:MM (para o "atualizado às"). */
export function horaSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'America/Sao_Paulo',
  }).format(agora);
}

/** Mês atual de São Paulo em AAAA-MM. */
export function mesAtualSaoPaulo(agora: Date): string {
  const texto = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(agora);
  return texto.slice(0, 7);
}

/** Mês AAAA-MM de São Paulo somado de `delta` meses. */
export function somarMes(mes: string, delta: number): string {
  const [ano, m] = mes.split('-').map(Number);
  const total = ano * 12 + (m - 1) + delta;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  return `${novoAno}-${String(novoMes).padStart(2, '0')}`;
}

export function rotuloMes(mes: string): string {
  const data = new Date(`${mes}-01T12:00:00Z`);
  const texto = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(data);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
