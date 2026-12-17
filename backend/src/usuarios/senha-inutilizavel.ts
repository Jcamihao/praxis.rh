import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { CUSTO_BCRYPT } from '../auth/auth.service';

// Hash de 32 bytes aleatorios: o usuario pendente nao tem senha conhecida ate aceitar o convite.
export async function senhaInutilizavel(): Promise<string> {
  return bcrypt.hash(randomBytes(32).toString('base64'), CUSTO_BCRYPT);
}
