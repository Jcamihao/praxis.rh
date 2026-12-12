// Relogio injetado do DP (mesmo padrao de folha/ferias/ponto): o service pede "hoje" por aqui
// e o teste troca.
export const RELOGIO = Symbol('RELOGIO_DP');
export type Relogio = () => Date;
export const relogioDoSistema: Relogio = () => new Date();
