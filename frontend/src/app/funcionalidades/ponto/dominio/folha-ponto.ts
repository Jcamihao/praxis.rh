import type { MesPonto } from './ponto';
import { somarMes } from './ponto';
import { nomeMes } from './mes-ponto';
import { contar } from '../../../compartilhado/contar';

/** Campos da consolidação da folha que a leitura usa (espelha SnapshotConsolidado do backend). */
export type SnapshotFolhaPonto = {
  horasTrabalhadasMinutos: number;
  minutosHe50: number;
  minutosHe100: number;
  minutosHeAcimaDoTeto: number;
  horasCompensadasMinutos: number;
  horasExcedentesMinutos: number;
  ajustesTardios: number;
  minutosNoturnos: number;
  faltasInjustificadas: number;
  faltasComAtestado: number;
  faltasDescartadas: number;
  atrasosMinutos: number;
  bancoHorasMinutos: number;
  diasRepousoMes: number;
  diasUteisMes: number;
  diasUteisTrabalhados: number;
  /** Aditivo no backend: snapshot antigo não traz o campo. */
  diasComHe?: string[];
};

/** Resposta de GET /ponto/:vinculoId/visao-folha (VisaoFolha do backend). */
export type VisaoFolhaPonto = {
  periodo: { de: string; ate: string };
  snapshot: SnapshotFolhaPonto;
  parametros: {
    noturnoDas: string;
    noturnoAte: string;
    horaNoturnaMinutos: number;
    tetoHeMensalMinutos: number | null;
  };
};

/** Mensagem do backend quando o vínculo não tem registro de ponto no mês pedido (404; a leitura é calculada na hora, não depende de consolidar). */
export const MENSAGEM_SEM_REGISTRO_NO_PERIODO =
  'vinculo sem registro no periodo';

/** Minutos em h:mm, sem sinal: 176:20, 0:42, 0:00. */
export function formatarHoraMinuto(minutos: number): string {
  const sinal = minutos < 0 ? '−' : '';
  const absoluto = Math.abs(minutos);
  const horas = Math.floor(absoluto / 60);
  const resto = absoluto % 60;
  return `${sinal}${horas}:${String(resto).padStart(2, '0')}`;
}

/** Saldo com sinal em h:mm, como no design: +6:00, +3:50, 0:00. Usa U+2212 para negativo. */
export function formatarSaldoHoraMinuto(minutos: number): string {
  if (minutos === 0) return '0:00';
  const sinal = minutos > 0 ? '+' : '';
  return `${sinal}${formatarHoraMinuto(minutos)}`;
}

/** "AAAA-MM" para "MM/AAAA", como no texto do ajuste tardio: 2026-11 vira 11/2026. */
export function mesComBarra(mes: string): string {
  return `${mes.slice(5, 7)}/${mes.slice(0, 4)}`;
}

/**
 * Aviso U3/A6 quando o recibo da marcação (PUT ou DELETE) vem com `tardia`:
 * o dia caiu em competência FECHADA; a folha não muda, o acerto é por estorno.
 */
export function avisoAjusteTardio(
  recibo: { tardia?: string | null } | null | undefined,
): string | null {
  const tardia = recibo?.tardia;
  if (!tardia) return null;
  return `Ajuste registrado como tardio em ${mesComBarra(tardia)}. A folha fechada não muda; acerte por estorno.`;
}

/** Seletor de mês da leitura: anterior, atual e seguinte, com o nome do mês capitalizado. */
export function opcoesDeMesFolha(
  mes: string,
): { valor: string; rotulo: string }[] {
  return [-1, 0, 1].map((delta) => {
    const valor = somarMes(mes, delta);
    const nome = nomeMes(valor);
    return {
      valor,
      rotulo: nome.charAt(0).toUpperCase() + nome.slice(1),
    };
  });
}

/** Janela noturna, hora noturna e teto de HE do rodapé. Sem teto (null), a frase não fala de teto. */
export function textoParametrosFolha(
  parametros: VisaoFolhaPonto['parametros'],
): string {
  const base = `Janela noturna ${parametros.noturnoDas} às ${parametros.noturnoAte} · hora noturna ${parametros.horaNoturnaMinutos} min`;
  if (parametros.tetoHeMensalMinutos === null) return `${base}.`;
  return `${base} · teto de HE ${formatarHoraMinuto(parametros.tetoHeMensalMinutos)}.`;
}

export type LinhaFolhaPonto = {
  indicador: string;
  noPonto: string;
  naFolha: string;
};

/**
 * Linhas da tabela "Indicador / No ponto / Na folha". "No ponto" só recebe o que o GET do mês já
 * devolve (horas trabalhadas, banco, atrasos). Os demais ficam em traço até o backend expor a leitura do ponto.
 */
export function linhasDaFolha(
  snapshot: SnapshotFolhaPonto,
  pontoMes: Pick<MesPonto, 'trabalhadoMin' | 'saldoMesMin' | 'dias'> | null,
): LinhaFolhaPonto[] {
  const traco = '—';
  const atrasosNoPonto = pontoMes
    ? pontoMes.dias.reduce((total, dia) => total + dia.atrasoMin, 0)
    : null;
  return [
    {
      indicador: 'Horas trabalhadas',
      noPonto: pontoMes ? formatarHoraMinuto(pontoMes.trabalhadoMin) : traco,
      naFolha: formatarHoraMinuto(snapshot.horasTrabalhadasMinutos),
    },
    {
      indicador: 'HE 50%',
      noPonto: traco,
      naFolha: formatarHoraMinuto(snapshot.minutosHe50),
    },
    {
      indicador: 'HE 100%',
      noPonto: traco,
      naFolha: formatarHoraMinuto(snapshot.minutosHe100),
    },
    {
      indicador: 'Acima do teto',
      noPonto: traco,
      naFolha: formatarHoraMinuto(snapshot.minutosHeAcimaDoTeto),
    },
    {
      indicador: 'Compensadas no banco',
      noPonto: traco,
      naFolha: formatarHoraMinuto(snapshot.horasCompensadasMinutos),
    },
    {
      indicador: 'Excedentes',
      noPonto: traco,
      naFolha: formatarHoraMinuto(snapshot.horasExcedentesMinutos),
    },
    {
      indicador: 'Noturnas',
      noPonto: traco,
      naFolha: formatarHoraMinuto(snapshot.minutosNoturnos),
    },
    {
      indicador: 'Faltas',
      noPonto: traco,
      naFolha: contar(
        snapshot.faltasInjustificadas,
        'injustificada',
        'injustificadas',
      ),
    },
    {
      indicador: 'Atrasos',
      noPonto:
        atrasosNoPonto === null ? traco : formatarHoraMinuto(atrasosNoPonto),
      naFolha: formatarHoraMinuto(snapshot.atrasosMinutos),
    },
    {
      indicador: 'Banco',
      noPonto: pontoMes ? formatarSaldoHoraMinuto(pontoMes.saldoMesMin) : traco,
      naFolha: formatarSaldoHoraMinuto(snapshot.bancoHorasMinutos),
    },
    {
      indicador: 'DSR',
      noPonto: traco,
      naFolha: contar(
        snapshot.diasRepousoMes,
        'dia de repouso',
        'dias de repouso',
      ),
    },
    {
      indicador: 'Dias úteis',
      noPonto: traco,
      naFolha: `${snapshot.diasUteisMes} (${snapshot.diasUteisTrabalhados} trabalhados)`,
    },
  ];
}
