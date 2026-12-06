import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';

type Tx = Prisma.TransactionClient;
import { type Ator } from '../comum/ator';

export type { Ator };

const BYTES_DO_TOKEN = 32;
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;

export function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Token de 256 bits em base64url (43 caracteres). O chamador so recebe o token; o banco so o hash.
export function gerarToken(): { token: string; hash: string } {
  const token = randomBytes(BYTES_DO_TOKEN).toString('base64url');
  return { token, hash: hashDoToken(token) };
}

@Injectable()
export class LinkCandidatoService {
  constructor(private readonly auditoria: AuditoriaService) {}

  // Quem chama ja travou a admissao (travarAdmissao) na mesma transacao: revogar e gravar nao correm.
  async criar(
    tx: Tx,
    ator: Ator,
    admissaoId: string,
    agora: Date,
  ): Promise<{ token: string; expiraEm: Date }> {
    await this.revogarAtivos(tx, ator, admissaoId, agora);
    const { token, hash } = gerarToken();
    const expiraEm = new Date(agora.getTime() + VALIDADE_MS);
    const { id } = await tx.linkCandidato.create({
      data: {
        escritorioId: ator.escritorioId,
        admissaoId,
        hashToken: hash,
        expiraEm,
      },
      select: { id: true },
    });
    await this.auditoria.registrar(tx, ator, 'GEROU_LINK', 'LinkCandidato', id);
    return { token, expiraEm };
  }

  // Revoga os links vigentes da admissao. A trilha so registra quando havia algum.
  async revogarAtivos(
    tx: Tx,
    ator: Ator,
    admissaoId: string,
    agora: Date,
  ): Promise<void> {
    const { count } = await tx.linkCandidato.updateMany({
      where: {
        admissaoId,
        escritorioId: ator.escritorioId,
        revogadoEm: null,
      },
      data: { revogadoEm: agora },
    });
    if (count > 0) {
      await this.auditoria.registrar(tx, ator, 'REVOGOU_LINK', 'LinkCandidato');
    }
  }
}
