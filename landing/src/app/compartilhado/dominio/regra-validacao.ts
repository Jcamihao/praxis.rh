/** Devolve a mensagem de erro, ou texto vazio quando o valor é válido. */
export type Regra = (valor: string, marcado: boolean) => string;

export type Regras = Readonly<Record<string, Regra>>;
