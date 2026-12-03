export type Papel = 'ADMIN' | 'ANALISTA';

export type Perfil = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  escritorio: { id: string; nome: string };
  modulos: string[];
};
