export type Papel = 'ADMIN' | 'ANALISTA';

export type Perfil = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  escritorio: { id: string; nome: string };
  modulos: string[];
  /** ISO da data/hora em que o teste grátis vence; null quando a conta não está em teste. */
  testeAte?: string | null;
};
