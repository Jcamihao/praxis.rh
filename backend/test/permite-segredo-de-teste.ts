// Setup dos projetos Jest (unit e e2e): libera os segredos de teste conhecidos
// (SEGREDOS_CONHECIDOS). Nunca vai no .env.example nem em producao.
process.env.PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE = '1';
// Origem do front nos testes (validarEnv exige a lista no boot). Os testes mandam este Origin.
process.env.PRAXIS_RH_ORIGENS ??= 'https://app.teste.local';
// Segredo JWT de teste (prefixo da lista de teste): sem ele o AppModule nao sobe no boot dos e2e.
process.env.PRAXIS_RH_JWT_SECRET ??=
  'segredo-jwt-so-de-teste-e2e-Mq4Zp8Wn2Ts6Yb1Dh9Fj';
