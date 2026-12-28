import { BadRequestException } from '@nestjs/common';
import { horaParaMinutos } from './hora';
import {
  AvisoDoPeriodo,
  EfeitoDoAviso,
  efeitoDoAvisoOuNada,
} from './aviso-trabalhado';
import {
  cobertoPorAusenciaSemAtraso,
  ContextoDias,
  ehDiaDeTrabalho,
} from './calendario';
import { Jornada } from './jornada';

// As quatro batidas de um dia, em minutos. Saida nula = dia em aberto. Intervalo: as duas pontas ou nenhuma.
export type Batidas = {
  entrada: number;
  saidaIntervalo: number | null;
  retornoIntervalo: number | null;
  saida: number | null;
};

export type BatidasTexto = {
  entrada: string;
  saidaIntervalo?: string | null;
  retornoIntervalo?: string | null;
  saida?: string | null;
};

const TAMANHO_OBSERVACAO = 300;

const aMinutos = (hora: string | null | undefined): number | null =>
  hora === null || hora === undefined ? null : horaParaMinutos(hora);

export function batidasDe(texto: BatidasTexto): Batidas {
  return {
    entrada: horaParaMinutos(texto.entrada),
    saidaIntervalo: aMinutos(texto.saidaIntervalo),
    retornoIntervalo: aMinutos(texto.retornoIntervalo),
    saida: aMinutos(texto.saida),
  };
}

// Intervalo pela metade = 400. Ordem: entrada < saida do intervalo < retorno < saida (estritamente).
export function exigirBatidasValidas(b: Batidas): void {
  if ((b.saidaIntervalo === null) !== (b.retornoIntervalo === null)) {
    throw new BadRequestException('intervalo incompleto');
  }
  const sequencia = [
    b.entrada,
    b.saidaIntervalo,
    b.retornoIntervalo,
    b.saida,
  ].filter((h): h is number => h !== null);
  for (let i = 1; i < sequencia.length; i++) {
    if (sequencia[i] <= sequencia[i - 1]) {
      throw new BadRequestException('ordem das batidas invalida');
    }
  }
}

// Minutos trabalhados (sem o intervalo). Dia em aberto: so conta se vier o "agora" (apenas para hoje).
export function trabalhadoMin(b: Batidas, agoraMin?: number): number | null {
  const saida = b.saida ?? agoraMin ?? null;
  if (saida === null) return null;
  const intervalo =
    b.saidaIntervalo !== null && b.retornoIntervalo !== null
      ? b.retornoIntervalo - b.saidaIntervalo
      : 0;
  return Math.max(0, saida - b.entrada - intervalo);
}

const SEM_EFEITO: EfeitoDoAviso = { reducaoJornadaMin: 0, diaAbonado: false };

// Atraso = entrada depois da prevista, menos a reducao de jornada do aviso (so o excedente conta).
// Sem tolerancia nesta fatia. Folga e feriado (dia que nao e de trabalho) nao tem atraso, como na folha.
// Dia abonado (aviso trabalhado) tambem nao tem atraso.
export function atrasoMin(
  entrada: number,
  entradaPrevistaMin: number,
  diaDeTrabalho: boolean,
  efeito: EfeitoDoAviso = SEM_EFEITO,
): number {
  if (!diaDeTrabalho || efeito.diaAbonado) return 0;
  return Math.max(0, entrada - entradaPrevistaMin - efeito.reducaoJornadaMin);
}

// Atraso de uma entrada num dia do vinculo: so dia de trabalho sem ausencia conta; o aviso reduz ou abona.
export function atrasoNoDia(
  entrada: number,
  dia: string,
  jornada: Jornada,
  ctx: ContextoDias,
  aviso: AvisoDoPeriodo | null,
): number {
  const exigeHorario =
    ehDiaDeTrabalho(dia, jornada, ctx) &&
    !cobertoPorAusenciaSemAtraso(dia, ctx.ausencias);
  return atrasoMin(
    entrada,
    jornada.entradaPrevistaMin,
    exigeHorario,
    efeitoDoAvisoOuNada(aviso, dia),
  );
}

// Observacao: opcional, ate 300. Vazia vira null. Nunca ecoa o texto na mensagem.
export function observacaoPontoValida(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string')
    throw new BadRequestException('observacao invalida');
  const limpo = valor.trim();
  if (limpo === '') return null;
  if (limpo.length > TAMANHO_OBSERVACAO) {
    throw new BadRequestException(
      `observacao deve ter ate ${TAMANHO_OBSERVACAO} caracteres`,
    );
  }
  return limpo;
}
