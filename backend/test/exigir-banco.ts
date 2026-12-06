// Testes de integracao exigem Postgres real: sem DATABASE_URL falha alto, nunca pula.
// O backend nao le .env sozinho: exporte as variaveis antes (ver backend/.env.example).
if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL ausente: testes e2e exigem Postgres real (exporte as variaveis do backend/.env)',
  );
}
