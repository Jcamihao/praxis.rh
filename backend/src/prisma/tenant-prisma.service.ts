// UNICO lugar do codigo com set_config. Contexto de tenant = transacao interativa com
// set_config LOCAL (is_local = true): some no COMMIT/ROLLBACK e nao vaza para a proxima
// requisicao que pegar a mesma conexao do pool.
// Dentro de `fn`: so banco via `tx`. Sem I/O de rede (segura a conexao e estoura o timeout
// de 5 s) e sem `run`/`runLogin` aninhado (abriria outra transacao, sem o contexto).
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { isUUID } from 'class-validator';
import { PrismaService } from './prisma.service';

type Fn<T> = (tx: Prisma.TransactionClient) => Promise<T>;
type Dono = { escritorioId: string; usuarioId: string };
type AssumirDono = (dono: Dono) => Promise<void>;
type AssumirEscritorio = (escritorioId: string) => Promise<void>;

const OPCOES_TX = { timeout: 5000, maxWait: 2000 };
// Teto do timeout pedido por quem grava arquivo grande (5 MB cifrado leva mais de 5 s sob carga).
const TIMEOUT_MAXIMO_MS = 30000;
const HASH_RE = /^[0-9a-f]{64}$/;

function timeoutValido(timeout: number): boolean {
  return (
    Number.isInteger(timeout) && timeout >= 1 && timeout <= TIMEOUT_MAXIMO_MS
  );
}
// Formato simples de e-mail e limite de 254 (RFC). A normalizacao (trim + minusculas) e de quem chama.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class TenantPrismaService {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(
    escritorioId: string,
    fn: Fn<T>,
    opcoes?: { usuarioId?: string; timeoutMs?: number },
  ): Promise<T> {
    // Valida antes de tocar o banco. A mensagem nao ecoa o valor.
    const timeout = opcoes?.timeoutMs ?? OPCOES_TX.timeout;
    if (!timeoutValido(timeout)) {
      return Promise.reject(new Error('timeoutMs invalido'));
    }
    if (!isUUID(escritorioId))
      return Promise.reject(new Error('escritorioId invalido'));
    const usuarioId = opcoes?.usuarioId;
    if (usuarioId !== undefined && !isUUID(usuarioId)) {
      return Promise.reject(new Error('usuarioId invalido'));
    }
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
        if (usuarioId !== undefined) {
          await tx.$queryRaw`SELECT set_config('app.current_usuario_id', ${usuarioId}, true)`;
        }
        return fn(tx);
      },
      { ...OPCOES_TX, timeout },
    );
  }

  // So para o login: abre a policy login_lookup (SELECT em Usuario pelo e-mail).
  runLogin<T>(email: string, fn: Fn<T>): Promise<T> {
    if (
      typeof email !== 'string' ||
      email.length > 254 ||
      !EMAIL_RE.test(email)
    ) {
      return Promise.reject(new Error('email invalido'));
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.login_email', ${email}, true)`;
      return fn(tx);
    }, OPCOES_TX);
  }

  // ROTA PUBLICA do candidato: so a policy link_por_hash (SELECT em LinkCandidato pelo hash) enxerga
  // a linha. Achada, `assumirDono` poe o escritorio LIDO DA PROPRIA LINHA; daí em diante vale tenant_isolation.
  runLink<T>(
    hash: string,
    fn: (
      tx: Prisma.TransactionClient,
      assumirDono: AssumirEscritorio,
    ) => Promise<T>,
    opcoes?: { timeoutMs?: number },
  ): Promise<T> {
    return this.porHash(
      (tx, valor) =>
        tx.$queryRaw`SELECT set_config('app.link_hash', ${valor}, true)`,
      hash,
      fn,
      opcoes?.timeoutMs,
    );
  }

  // ROTA PUBLICA do convite: policy convite_por_hash (app.convite_hash). Achada a linha, `assumirDono`
  // poe escritorio e usuario LIDOS DA LINHA (a trilha exige o usuario do contexto no INSERT).
  runConvite<T>(
    hash: string,
    fn: (tx: Prisma.TransactionClient, assumirDono: AssumirDono) => Promise<T>,
  ): Promise<T> {
    if (typeof hash !== 'string' || !HASH_RE.test(hash)) {
      return Promise.reject(new Error('hashLink invalido'));
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.convite_hash', ${hash}, true)`;
      const assumirDono: AssumirDono = async (dono) => {
        if (!isUUID(dono.escritorioId) || !isUUID(dono.usuarioId)) {
          throw new Error('dono do convite invalido');
        }
        await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${dono.escritorioId}, true)`;
        await tx.$queryRaw`SELECT set_config('app.current_usuario_id', ${dono.usuarioId}, true)`;
      };
      return fn(tx, assumirDono);
    }, OPCOES_TX);
  }

  private porHash<T>(
    marcarHash: (
      tx: Prisma.TransactionClient,
      hash: string,
    ) => Promise<unknown>,
    hash: string,
    fn: (
      tx: Prisma.TransactionClient,
      assumirEscritorio: AssumirEscritorio,
    ) => Promise<T>,
    timeoutMs?: number,
  ): Promise<T> {
    if (typeof hash !== 'string' || !HASH_RE.test(hash)) {
      return Promise.reject(new Error('hashLink invalido'));
    }
    const timeout = timeoutMs ?? OPCOES_TX.timeout;
    if (!timeoutValido(timeout)) {
      return Promise.reject(new Error('timeoutMs invalido'));
    }
    return this.prisma.$transaction(
      async (tx) => {
        await marcarHash(tx, hash);
        const assumirEscritorio: AssumirEscritorio = async (escritorioId) => {
          if (!isUUID(escritorioId)) {
            throw new Error('escritorio do link invalido');
          }
          await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
        };
        return fn(tx, assumirEscritorio);
      },
      { ...OPCOES_TX, timeout },
    );
  }

  // RENOVACAO da sessao: o refresh vem de um cookie, sem sessao viva. So define o hash no
  // contexto (app.refresh_hash). A policy que usa o hash vem com a tabela Sessao (Tarefa 7).
  // `assumirDono` poe escritorio e usuario LIDOS DA LINHA ACHADA (nunca do cliente).
  runRefresh<T>(
    refreshHash: string,
    fn: (tx: Prisma.TransactionClient, assumirDono: AssumirDono) => Promise<T>,
  ): Promise<T> {
    if (typeof refreshHash !== 'string' || !HASH_RE.test(refreshHash)) {
      return Promise.reject(new Error('refreshHash invalido'));
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.refresh_hash', ${refreshHash}, true)`;
      const assumirDono: AssumirDono = async (dono) => {
        if (!isUUID(dono.escritorioId) || !isUUID(dono.usuarioId)) {
          throw new Error('dono da sessao invalido');
        }
        await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${dono.escritorioId}, true)`;
        await tx.$queryRaw`SELECT set_config('app.current_usuario_id', ${dono.usuarioId}, true)`;
      };
      return fn(tx, assumirDono);
    }, OPCOES_TX);
  }
}
