// Bloqueio duro entre afastamento, ferias e atestado (plano fase 2, task 11). Puro: datas
// como string AAAA-MM-DD, listas vindas das queries dos services. Periodo aberto (fim null)
// vale ate o fim dos tempos — por isso ferias futuras nunca nascem sobre afastamento aberto.
export type Periodo = { inicio: string; fim: string | null };

const SEM_FIM = '9999-12-31';

function seSobpoem(a: Periodo, b: Periodo): boolean {
  return a.inicio <= (b.fim ?? SEM_FIM) && b.inicio <= (a.fim ?? SEM_FIM);
}

export function bloqueioParaAusencia(
  tipo: 'FERIAS' | 'ATESTADO' | 'LICENCA',
  periodo: Periodo,
  afastamentos: Periodo[],
  feriasEmGozo: Periodo[],
): { bloqueio: string | null; alerta: string | null } {
  const sobre = afastamentos.find((a) => seSobpoem(periodo, a));
  if (sobre) {
    if (tipo === 'FERIAS') {
      return { bloqueio: 'vinculo tem afastamento em andamento', alerta: null };
    }
    if (sobre.fim === null) {
      return { bloqueio: 'periodo ja coberto por afastamento', alerta: null };
    }
  }
  if (
    tipo !== 'FERIAS' &&
    feriasEmGozo.some((f) => seSobpoem(periodo, f))
  ) {
    return {
      bloqueio: null,
      alerta: 'atestado durante ferias: regra matizada, conferir com contador',
    };
  }
  return { bloqueio: null, alerta: null };
}

export function bloqueioParaAfastamento(
  periodo: Periodo,
  feriasOcupantes: Periodo[],
): string | null {
  return feriasOcupantes.some((f) => seSobpoem(periodo, f))
    ? 'vinculo tem ferias agendada ou em gozo'
    : null;
}
