/** Calendário de obrigações do DP: estado (A fazer, Conferida, Transmitida) e as ações que a máquina aceita. */
export type EstadoObrigacao = 'A_FAZER' | 'CONFERIDO' | 'TRANSMITIDO';

/** Linha como o backend devolve. Campos extras (conferidoPorId, substitutoId, carimbos) são ignorados aqui. */
export type LinhaCalendario = {
  codigo: string;
  rotulo: string;
  /** Vencimento já ajustado pelo backend, AAAA-MM-DD. */
  vencimento: string;
  estado: EstadoObrigacao;
  responsavelId: string | null;
};

export type PainelCalendario = {
  empresaClienteId: string;
  competencia: string;
  linhas: LinhaCalendario[];
};

export type AcaoObrigacao = { para: EstadoObrigacao; rotulo: string };

const COMPETENCIA_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function competenciaValida(texto: string): boolean {
  return COMPETENCIA_RE.test(texto);
}

/** Competência AAAA-MM de uma data ISO AAAA-MM-DD. */
export function competenciaDaData(dataIso: string): string {
  return dataIso.slice(0, 7);
}

/**
 * Ações aceitas a partir do estado. Feito sem conferência não conta: não se pula para transmitida.
 * Desfazer transmissão é só do ADMIN (o backend recusa o resto).
 */
export function acoesDaObrigacao(
  estado: EstadoObrigacao,
  ehAdmin: boolean,
): AcaoObrigacao[] {
  if (estado === 'A_FAZER') {
    return [{ para: 'CONFERIDO', rotulo: 'Marcar como conferida' }];
  }
  if (estado === 'CONFERIDO') {
    return [
      { para: 'TRANSMITIDO', rotulo: 'Marcar como transmitida' },
      { para: 'A_FAZER', rotulo: 'Desfazer conferência' },
    ];
  }
  return ehAdmin ? [{ para: 'CONFERIDO', rotulo: 'Desfazer transmissão' }] : [];
}
