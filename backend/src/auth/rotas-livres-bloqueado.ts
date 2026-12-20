// Fase bloqueada (cobranca, dia 5+): a conta so consegue sair. Todo o resto responde 402.
// Chave "METODO rota", igual as outras listas do guard de acesso.
export const ROTAS_LIVRES_EM_BLOQUEADO: readonly string[] = [
  'POST /auth/sair',
  'POST /auth/sair-de-todos',
];
