import type { FeriadoPonto, JornadaPonto, MesPonto } from './ponto';
import { formatarDuracao } from './ponto';
import { brParaIso } from '../../../compartilhado/data-br';

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SEMANA_ABREVIADA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = [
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
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export const JORNADA_PADRAO: JornadaPonto = {
  entradaPrevista: '09:00',
  jornadaDiariaMin: 480,
  diasUteis: [1, 2, 3, 4, 5],
};

/** Situação de um dia na grade do mês (PunchDayRow do kit). */
export type TipoDiaPonto = 'ok' | 'feriado' | 'pendente' | 'folga';

export type LinhaMes = {
  /** AAAA-MM-DD. */
  dia: string;
  /** Dia do mês com dois dígitos: "04". */
  numero: string;
  /** Dia da semana curto: "qua". */
  semana: string;
  /** Entrada, saída p/ intervalo, retorno e saída; null se não há batida. */
  batidas: string[] | null;
  horas: string;
  tipo: TipoDiaPonto;
  rotulo: string;
};

/** Máscara HH:MM enquanto digita. */
export function mascararHora(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d;
}

export function horaValida(hora: string): boolean {
  return HORA.test(hora);
}

/** Dia da semana (0 = domingo) de uma data AAAA-MM-DD, sem depender do fuso. */
export function diaDaSemana(dia: string): number {
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

export function semanaCurta(dia: string): string {
  return SEMANA_CURTA[diaDaSemana(dia)];
}

export function semanaAbreviada(dia: string): string {
  return SEMANA_ABREVIADA[diaDaSemana(dia)];
}

/** "11/11" de uma data AAAA-MM-DD. */
export function diaMes(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

/** Nome do mês em minúsculas, de AAAA-MM: "novembro". */
export function nomeMes(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1];
}

/** "5 de novembro" de uma data AAAA-MM-DD. */
export function diaPorExtenso(dia: string): string {
  return `${Number(dia.slice(8, 10))} de ${nomeMes(dia.slice(0, 7))}`;
}

export function diasDoMes(mes: string): string[] {
  const [ano, m] = mes.split('-').map(Number);
  const total = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return Array.from(
    { length: total },
    (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`,
  );
}

/** Uma linha por dia do mês: batidas do dia, feriado, folga (fora dos dias úteis) ou pendência. */
export function montarLinhasMes(
  mes: string,
  dados: { mes: MesPonto; jornada: JornadaPonto; feriados: FeriadoPonto[] },
): LinhaMes[] {
  const marcacoes = new Map(dados.mes.dias.map((m) => [m.dia, m]));
  const feriados = new Map(dados.feriados.map((f) => [f.dia, f.nome]));
  const pendencias = new Set(dados.mes.pendencias);
  return diasDoMes(mes).map((dia) => {
    const marcacao = marcacoes.get(dia);
    const feriado = feriados.get(dia);
    const util = dados.jornada.diasUteis.includes(diaDaSemana(dia));
    const base = {
      dia,
      numero: dia.slice(8, 10),
      semana: semanaCurta(dia),
      batidas: marcacao
        ? [
            marcacao.entrada,
            marcacao.saidaIntervalo ?? '—',
            marcacao.retornoIntervalo ?? '—',
            marcacao.saida ?? '—',
          ]
        : null,
      horas: marcacao ? formatarDuracao(marcacao.trabalhadoMin) : '—',
    };
    if (feriado !== undefined) {
      return { ...base, tipo: 'feriado', rotulo: `Feriado · ${feriado}` };
    }
    if (!util) return { ...base, tipo: 'folga', rotulo: 'Folga' };
    if (pendencias.has(dia) && !marcacao) {
      return { ...base, tipo: 'pendente', rotulo: 'Sem registro' };
    }
    return { ...base, tipo: 'ok', rotulo: '' };
  });
}

/** Dias úteis da API (0 = domingo) para os sete chips, de segunda a domingo. */
export function diasUteisParaChips(dias: number[]): boolean[] {
  return [1, 2, 3, 4, 5, 6, 0].map((dia) => dias.includes(dia));
}

export function chipsParaDiasUteis(chips: boolean[]): number[] {
  return [1, 2, 3, 4, 5, 6, 0].filter((_, i) => chips[i]).sort((a, b) => a - b);
}

/** "8 h", "7 h 30 min". */
export function textoHoras(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
}

/** "5 dias · 40 h por semana"; vazio sem dia útil. */
export function resumoJornada(dias: number, jornadaMin: number): string {
  if (!dias) return '';
  return `${dias} ${dias === 1 ? 'dia' : 'dias'} · ${textoHoras(dias * jornadaMin)} por semana`;
}

export type ErrosAjusteBanco = {
  dia?: string;
  horas?: string;
  minutos?: string;
  motivo?: string;
};

export type FormAjusteBanco = {
  dia: string;
  sinal: '+' | '-';
  horas: string;
  minutos: string;
  motivo: string;
};

export function minutosDoAjuste(form: FormAjusteBanco): number {
  const total = Number(form.horas || 0) * 60 + Number(form.minutos || 0);
  return form.sinal === '+' ? total : -total;
}

/** Erros por campo do novo ajuste de banco (dia dd/mm/aaaa, até 12 h). A API confere de novo. */
export function errosAjusteBanco(form: FormAjusteBanco): ErrosAjusteBanco {
  const erros: ErrosAjusteBanco = {};
  const total = Math.abs(minutosDoAjuste(form));
  if (!brParaIso(form.dia)) erros.dia = 'Data inválida. Use dd/mm/aaaa.';
  if (Number(form.minutos || 0) > 59) erros.minutos = 'Minutos vão de 0 a 59.';
  else if (!total) erros.horas = 'Informe horas ou minutos.';
  else if (total > 720) {
    erros.horas = 'O ajuste vai até 12 horas. Diminua o valor.';
  }
  if (!form.motivo.trim()) erros.motivo = 'Escreva o motivo.';
  return erros;
}

export type ErrosBatidas = {
  entrada?: string;
  saidaIntervalo?: string;
  retorno?: string;
  saida?: string;
  ordem?: string;
};

export type FormBatidas = {
  entrada: string;
  saidaIntervalo: string;
  retorno: string;
  saida: string;
};

/** As quatro batidas do dia: formato HH:MM e ordem crescente (como no design). */
export function errosBatidas(form: FormBatidas): ErrosBatidas {
  const erros: ErrosBatidas = {};
  const campos = ['entrada', 'saidaIntervalo', 'retorno', 'saida'] as const;
  for (const campo of campos) {
    if (!horaValida(form[campo])) erros[campo] = 'Horário inválido. Use HH:MM.';
  }
  if (Object.keys(erros).length) return erros;
  const minutos = campos.map((campo) => {
    const [h, m] = form[campo].split(':').map(Number);
    return h * 60 + m;
  });
  if (!(
    minutos[0] < minutos[1] &&
    minutos[1] < minutos[2] &&
    minutos[2] < minutos[3]
  )) {
    erros.ordem =
      'Os horários precisam estar em ordem: entrada, intervalo, retorno e saída.';
  }
  return erros;
}

export function errosJornada(
  entrada: string,
  diasLigados: number,
): { entrada?: string; dias?: string } {
  const erros: { entrada?: string; dias?: string } = {};
  if (!horaValida(entrada)) erros.entrada = 'Horário inválido. Use HH:MM.';
  if (!diasLigados) erros.dias = 'Escolha pelo menos um dia útil.';
  return erros;
}

export function errosFeriado(
  form: { dia: string; nome: string },
  existentes: FeriadoPonto[],
): { dia?: string; nome?: string } {
  const erros: { dia?: string; nome?: string } = {};
  const iso = brParaIso(form.dia);
  if (!iso) {
    erros.dia = form.dia ? 'Data inválida. Use dd/mm/aaaa.' : 'Informe a data.';
  } else if (existentes.some((f) => f.dia === iso)) {
    erros.dia =
      'Já existe feriado nesta data. Escolha outra data ou remova o que está na lista.';
  }
  if (!form.nome.trim()) erros.nome = 'Escreva o nome do feriado.';
  return erros;
}
