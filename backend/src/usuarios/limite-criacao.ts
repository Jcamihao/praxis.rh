// Usuarios criados no escritorio por hora (criados pelo ADMIN ou seed). Acima = 429.
export const LIMITE_USUARIOS_CRIADOS_POR_HORA = 20;

export const passouDoLimiteDeCriacao = (criadosNaJanela: number): boolean =>
  criadosNaJanela >= LIMITE_USUARIOS_CRIADOS_POR_HORA;
