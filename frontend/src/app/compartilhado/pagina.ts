/** Página devolvida pelas rotas de lista do painel (`itens` + `total`). */
export type Pagina<T> = {
  itens: T[];
  total: number;
};
