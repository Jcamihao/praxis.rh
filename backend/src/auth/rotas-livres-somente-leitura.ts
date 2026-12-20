// Fase somente leitura (cobranca): a conta nao grava, mas pode sair e exportar.
// Chave "METODO rota", igual a matriz de papeis. Renovar (POST /auth/renovar) e publica: ja fica fora do guard.
export const ROTAS_LIVRES_EM_SOMENTE_LEITURA: readonly string[] = [
  'POST /auth/sair',
  'POST /auth/sair-de-todos',
  'POST /folha/exportacao',
  'POST /admissoes/:id/exportar',
  'POST /admissoes/buscar',
  'POST /folha/rescisoes/simular',
  'POST /pessoas/buscar',
];
