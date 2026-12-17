// Limite de envios de convite por usuario (regra pura, sem I/O).
export const LIMITE_CONVITES_POR_HORA = 3;
const MS_POR_HORA = 60 * 60 * 1000;

// Convites criados na janela: o novo so sai se ainda houver folga.
export const passouDoLimite = (convitesNaJanela: number): boolean =>
  convitesNaJanela >= LIMITE_CONVITES_POR_HORA;

export const inicioDaJanela = (agora: Date): Date =>
  new Date(agora.getTime() - MS_POR_HORA);
