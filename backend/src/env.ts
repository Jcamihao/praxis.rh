// Env minima da Tarefa 1: so o banco. Cada modulo futuro valida a propria env (chave, JWT).
// A mensagem cita so o NOME da variavel, nunca o valor.
export function validarEnv(env: NodeJS.ProcessEnv = process.env): void {
  if (!env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL obrigatoria (papel praxis_rh_app, ver backend/.env.example)',
    );
  }
}
