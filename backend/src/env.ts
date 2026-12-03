// Env validada no boot. Cada modulo valida a propria env (JWT no jwt.config). A mensagem cita so o
// NOME da variavel, nunca o valor.
import { lerConfigArmazenamento } from './armazenamento/config-armazenamento';
import { validarOrigens } from './comum/origens';

export function validarEnv(env: NodeJS.ProcessEnv = process.env): void {
  if (!env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL obrigatoria (papel praxis_rh_app, ver backend/.env.example)',
    );
  }
  validarOrigens(env.PRAXIS_RH_ORIGENS);
  lerConfigArmazenamento(env);
}
