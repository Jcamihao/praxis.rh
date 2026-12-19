import type { CandidatoPendencia, EstadoPendencia } from './tipos';

export const TAMANHO_TITULO_PENDENCIA = 120;
const RETICENCIAS = '...';

// Titulo acima do teto corta e marca com reticencias: sempre o mesmo resultado para a mesma entrada.
export function tituloDaPendencia(texto: string): string {
  const pontos = Array.from(texto);
  if (pontos.length <= TAMANHO_TITULO_PENDENCIA) return texto;
  return (
    pontos.slice(0, TAMANHO_TITULO_PENDENCIA - RETICENCIAS.length).join('') +
    RETICENCIAS
  );
}

// AAAA-MM-DD para DD/MM/AAAA, sem passar por Date (sem efeito de fuso).
export function formatarDiaBr(dia: string): string {
  const [ano, mes, diaDoMes] = dia.split('-');
  return `${diaDoMes}/${mes}/${ano}`;
}

export type PendenciaExistente = {
  id: string;
  chave: string;
  estado: EstadoPendencia;
};

export type Sincronia = {
  criar: CandidatoPendencia[];
  // RESOLVIDA cuja chave voltou na fonte: volta a SUGERIDA (ACEITA e DISPENSADA nunca voltam).
  reabrir: string[];
  resolver: string[];
};

// Compara a coleta com o que ja existe da origem. Nunca mexe em decidida (ACEITA, DISPENSADA)
// nem em RESOLVIDA: a chave que ja existe nunca vira criacao nova.
export function sincronizar(
  candidatos: CandidatoPendencia[],
  existentes: PendenciaExistente[],
): Sincronia {
  const unicos = semRepetidas(candidatos).sort(porChave);
  const chavesExistentes = new Set(existentes.map((e) => e.chave));
  const chavesColetadas = new Set(unicos.map((c) => c.chave));
  return {
    criar: unicos.filter((c) => !chavesExistentes.has(c.chave)),
    reabrir: existentes
      .filter((e) => e.estado === 'RESOLVIDA' && chavesColetadas.has(e.chave))
      .map((e) => e.id),
    resolver: existentes
      .filter((e) => e.estado === 'SUGERIDA' && !chavesColetadas.has(e.chave))
      .map((e) => e.id),
  };
}

// So a sugestao aberta aceita ou dispensa. Decidida nao volta a ser decidida.
export function podeDecidir(estado: EstadoPendencia): boolean {
  return estado === 'SUGERIDA';
}

// Comparacao de texto simples: a ordem nao depende de locale.
function porChave(a: CandidatoPendencia, b: CandidatoPendencia): number {
  if (a.chave === b.chave) return 0;
  return a.chave < b.chave ? -1 : 1;
}

function semRepetidas(candidatos: CandidatoPendencia[]): CandidatoPendencia[] {
  const porChave = new Map<string, CandidatoPendencia>();
  for (const candidato of candidatos) {
    if (!porChave.has(candidato.chave))
      porChave.set(candidato.chave, candidato);
  }
  return [...porChave.values()];
}
