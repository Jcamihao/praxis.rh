import type { ChegadaInicio } from './inicio';

const INICIO_PADRAO_MIN = 7 * 60 + 45; // 07:45
const FIM_PADRAO_MIN = 10 * 60; // 10:00
const AFASTAMENTO_MINIMO_PCT = 7;
const FAIXAS_PX = [64, 18, 110];
const MARCAS = 4;
const LIMITE_ATRASO_MIN = 9 * 60; // 09:00

export type EntradaNaLinha = {
  chegada: ChegadaInicio;
  /** Posição horizontal, de 0 a 100. */
  esquerdaPct: number;
  /** Altura da faixa em pixels: entradas próximas ficam em faixas diferentes. */
  topoPx: number;
};

export type LinhaDoTempo = {
  entradas: EntradaNaLinha[];
  /** Quatro marcas da escala, de ponta a ponta. */
  marcas: { esquerdaPct: number; rotulo: string }[];
  /** Linha tracejada das 09:00: quem chega depois dela aparece em azul. */
  limite: { esquerdaPct: number; rotulo: string };
};

export function minutosDoDia(horario: string): number {
  const [hora, minuto] = horario.split(':').map(Number);
  return hora * 60 + minuto;
}

function rotuloHorario(minutos: number): string {
  const hora = String(Math.floor(minutos / 60)).padStart(2, '0');
  const minuto = String(Math.round(minutos % 60)).padStart(2, '0');
  return `${hora}:${minuto}`;
}

/**
 * Linha do tempo das chegadas (design "Chegadas"): de 07:45 a 10:00, ampliada em
 * múltiplos de 15 min se alguém entrou fora dessa janela. Entradas a menos de 7% de
 * distância se espalham em três faixas verticais.
 */
export function montarLinhaDoTempo(chegadas: ChegadaInicio[]): LinhaDoTempo {
  const ordenadas = [...chegadas].sort(
    (a, b) => minutosDoDia(a.entrada) - minutosDoDia(b.entrada),
  );
  const minutos = ordenadas.map((c) => minutosDoDia(c.entrada));
  const inicio = Math.min(
    INICIO_PADRAO_MIN,
    Math.floor(Math.min(...minutos, INICIO_PADRAO_MIN) / 15) * 15,
  );
  const fim = Math.max(
    FIM_PADRAO_MIN,
    Math.ceil(Math.max(...minutos, FIM_PADRAO_MIN) / 15) * 15,
  );
  const duracao = fim - inicio;
  const ultimaPorFaixa: number[] = FAIXAS_PX.map(() => -Infinity);

  const entradas = ordenadas.map((chegada, indice) => {
    const esquerdaPct = ((minutos[indice] - inicio) / duracao) * 100;
    let faixa = ultimaPorFaixa.findIndex(
      (ultima) => esquerdaPct - ultima >= AFASTAMENTO_MINIMO_PCT,
    );
    if (faixa < 0) faixa = ultimaPorFaixa.indexOf(Math.min(...ultimaPorFaixa));
    ultimaPorFaixa[faixa] = esquerdaPct;
    return { chegada, esquerdaPct, topoPx: FAIXAS_PX[faixa] };
  });

  const marcas = Array.from({ length: MARCAS }, (_, i) => ({
    esquerdaPct: (i / (MARCAS - 1)) * 100,
    rotulo: rotuloHorario(inicio + (duracao * i) / (MARCAS - 1)),
  }));
  const limite = {
    esquerdaPct: ((LIMITE_ATRASO_MIN - inicio) / duracao) * 100,
    rotulo: rotuloHorario(LIMITE_ATRASO_MIN),
  };
  return { entradas, marcas, limite };
}
