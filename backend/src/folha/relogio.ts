// Relogio injetado (mesmo padrão de ferias/ponto): o service pede "hoje" por aqui e o teste troca.
export const RELOGIO = Symbol('RELOGIO');
export type Relogio = () => Date;
export const relogioDoSistema: Relogio = () => new Date();
