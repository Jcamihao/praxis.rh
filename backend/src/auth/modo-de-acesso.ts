import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Papel } from '@prisma/client';

export const PUBLICA = 'publica';
export const CHAVE_PAPEIS = 'papeis';
export const CHAVE_QUALQUER_AUTENTICADO = 'qualquerAutenticado';

export type ModoDeAcesso =
  | { tipo: 'PUBLICA' }
  | { tipo: 'QUALQUER_AUTENTICADO' }
  | { tipo: 'PAPEIS'; papeis: Papel[] }
  | { tipo: 'NENHUM' };

// Handler ou classe (o que o Reflector aceita como alvo).
export type Alvo = Parameters<Reflector['get']>[1];

const NENHUM: ModoDeAcesso = { tipo: 'NENHUM' };

// Anotacao de UM alvo (handler ou classe). Dentro do alvo a ordem e: Publica, QualquerAutenticado, Papeis.
function modoDoAlvo(reflector: Reflector, alvo: Alvo): ModoDeAcesso | null {
  if (reflector.get<boolean | undefined>(PUBLICA, alvo)) {
    return { tipo: 'PUBLICA' };
  }
  if (reflector.get<boolean | undefined>(CHAVE_QUALQUER_AUTENTICADO, alvo)) {
    return { tipo: 'QUALQUER_AUTENTICADO' };
  }
  const papeis = reflector.get<Papel[] | undefined>(CHAVE_PAPEIS, alvo);
  return papeis ? { tipo: 'PAPEIS', papeis } : null;
}

// O alvo mais proximo vence: se o handler tem qualquer anotacao, ele decide sozinho; so sem nenhuma
// vale a da classe. Fonte unica para o JwtAuthGuard e o PapeisGuard (nao pode haver duas leituras).
export function modoDeAcessoDe(
  reflector: Reflector,
  handler: Alvo,
  classe: Alvo,
): ModoDeAcesso {
  return (
    modoDoAlvo(reflector, handler) ?? modoDoAlvo(reflector, classe) ?? NENHUM
  );
}

export const modoDeAcesso = (
  reflector: Reflector,
  ctx: ExecutionContext,
): ModoDeAcesso => modoDeAcessoDe(reflector, ctx.getHandler(), ctx.getClass());
