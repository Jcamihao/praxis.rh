// Relogio injetado da cobranca: o teste troca por um instante fixo.
export const RELOGIO = Symbol('RELOGIO');
export type Relogio = () => Date;
export const relogioDoSistema: Relogio = () => new Date();
