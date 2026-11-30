import { createSecretKey } from 'node:crypto';
import { JwtModuleOptions } from '@nestjs/jwt';
import {
  contemConhecido,
  permiteSegredoDeTeste,
  SEGREDOS_CONHECIDOS,
} from '../comum/segredos-conhecidos';

// Acesso de 15 minutos. Sem refresh nesta tarefa (Tarefa 7).
export const ACESSO_SEGUNDOS = 15 * 60;

// HS256 fixado na assinatura E na verificacao (sem `algorithms`, o jsonwebtoken aceitaria
// HS384/HS512 com o mesmo segredo). Validado no boot: falha fechada, sem ecoar o valor.
export function opcoesJwt(
  env: NodeJS.ProcessEnv = process.env,
): JwtModuleOptions {
  const segredo = env.PRAXIS_RH_JWT_SECRET;
  // Fraco: ausente, curto, menos de 16 caracteres distintos ou valor publicado. Segredo de teste
  // so passa com PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1 (mesmo assim precisa do tamanho minimo).
  const aparado = segredo?.trim() ?? '';
  if (
    !segredo ||
    aparado.length < 32 ||
    new Set(aparado).size < 16 ||
    contemConhecido(segredo, SEGREDOS_CONHECIDOS.jwtPublicados) ||
    (contemConhecido(segredo, SEGREDOS_CONHECIDOS.jwtDeTeste) &&
      !permiteSegredoDeTeste(env))
  ) {
    throw new Error(
      'PRAXIS_RH_JWT_SECRET obrigatoria: minimo 32 caracteres aleatorios (16+ distintos), nunca um valor de exemplo ou de teste (gere com: openssl rand -base64 48)',
    );
  }
  return {
    // KeyObject: o jsonwebtoken pula o createPublicKey que tentaria a cada verify com string.
    secret: createSecretKey(Buffer.from(segredo)),
    signOptions: { algorithm: 'HS256', expiresIn: ACESSO_SEGUNDOS },
    verifyOptions: { algorithms: ['HS256'] },
  };
}
