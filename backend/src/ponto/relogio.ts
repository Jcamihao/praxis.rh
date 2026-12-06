// Relogio injetado: o service pede "agora" por aqui, e o teste troca por um instante fixo.
export const RELOGIO = Symbol('RELOGIO');
export type Relogio = () => Date;
export const relogioDoSistema: Relogio = () => new Date();
