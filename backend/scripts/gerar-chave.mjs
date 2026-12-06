// Gera uma chave mestra de criptografia: 32 bytes aleatorios em hex (64 caracteres).
// Uso: npm run chave:gerar. Equivale a `openssl rand -hex 32`. Nunca commitar a saida.
import { randomBytes } from 'node:crypto';

process.stdout.write(`${randomBytes(32).toString('hex')}\n`);
