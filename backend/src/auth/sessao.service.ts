import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { exigirTesteAtivo } from '../teste/exigir-teste-ativo';
import { FORMATO_TOKEN, novoToken, REFRESH_SEGUNDOS, Tokens } from './cookies';
import type { UsuarioAutenticado } from './jwt-auth.guard';

// Sessao = uma linha por geracao do refresh; `familia` = um login. Login cria a familia (7 dias
// de validade, que a rotacao herda e nao estende). Renovacao gira o refresh na mesma familia.
export const sha256 = (token: string) =>
  createHash('sha256').update(token).digest('hex');

type Dono = { escritorioId: string; usuarioId: string };
type Linha = {
  id: string;
  escritorioId: string;
  usuarioId: string;
  familia: string;
  expiraEm: Date;
  usadoEm: Date | null;
  revogadaEm: Date | null;
};

@Injectable()
export class SessaoService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly jwt: JwtService,
    private readonly auditoria: AuditoriaService,
  ) {}

  // Login: familia nova. DENTRO de `tx` (usuario no contexto). So o hash do refresh vai ao banco.
  async criar(tx: Prisma.TransactionClient, dono: Dono): Promise<Tokens> {
    const expiraEm = new Date(Date.now() + REFRESH_SEGUNDOS * 1000);
    return this.emitir(tx, dono, randomUUID(), expiraEm);
  }

  // Cria uma geracao do refresh e o acesso que aponta para ela (sessaoId). Mesma familia no giro.
  private async emitir(
    tx: Prisma.TransactionClient,
    dono: Dono,
    familia: string,
    expiraEm: Date,
  ): Promise<Tokens> {
    const refresh = novoToken();
    const linha = await tx.sessao.create({
      data: {
        id: randomUUID(),
        escritorioId: dono.escritorioId,
        usuarioId: dono.usuarioId,
        familia,
        hashRefresh: sha256(refresh),
        expiraEm,
      },
      select: { id: true },
    });
    const acesso = await this.jwt.signAsync({
      sub: dono.usuarioId,
      escritorioId: dono.escritorioId,
      sessaoId: linha.id,
    });
    return { acesso, refresh, csrf: novoToken() };
  }

  // Giro do refresh. Tudo numa transacao; a linha do hash e travada (FOR UPDATE), entao duas
  // renovacoes simultaneas com o mesmo refresh andam em fila: a primeira gira, a segunda ve a linha
  // ja usada e cai no reuso (familia revogada, 401).
  async renovar(refreshCru: string): Promise<Tokens | null> {
    if (!FORMATO_TOKEN.test(refreshCru)) return null;
    const hash = sha256(refreshCru);
    return this.tenant.runRefresh(hash, async (tx, assumirDono) => {
      // 1) Acha o dono pela linha do hash (policy sessao_por_hash, so SELECT). Dono vem da PROPRIA
      //    linha, nunca do cliente.
      const [achada] = await tx.$queryRaw<
        { escritorioId: string; usuarioId: string }[]
      >`
        SELECT "escritorioId", "usuarioId" FROM "Sessao" WHERE "hashRefresh" = ${hash}`;
      if (!achada) return null;
      const dono = {
        escritorioId: achada.escritorioId,
        usuarioId: achada.usuarioId,
      };
      await assumirDono(dono);
      // 2) Com o dono no contexto, trava a linha (FOR UPDATE passa pela policy de UPDATE, que so
      //    enxerga com o escritorio definido). Quem chega depois espera e le a linha ja usada.
      const [atual] = await tx.$queryRaw<Linha[]>`
        SELECT "id", "escritorioId", "usuarioId", "familia", "expiraEm", "usadoEm", "revogadaEm"
        FROM "Sessao" WHERE "hashRefresh" = ${hash} FOR UPDATE`;
      if (!atual) return null;
      if (atual.revogadaEm) return null;

      if (atual.usadoEm) return this.reusoDoRefresh(tx, dono, atual);

      const agora = new Date();
      if (agora >= atual.expiraEm) return null;
      const usuario = await tx.usuario.findFirst({
        where: { id: dono.usuarioId, escritorioId: dono.escritorioId },
        select: { ativo: true },
      });
      if (!usuario?.ativo) return null;
      // Teste encerrado: 402 antes de girar o refresh (a transacao desfaz e a sessao fica como estava).
      await exigirTesteAtivo(tx, dono.escritorioId);

      // Marca a geracao como usada. Se nao marcou (outra tx ganhou), e reuso tambem.
      const marcou = await tx.sessao.updateMany({
        where: { id: atual.id, usadoEm: null },
        data: { usadoEm: agora },
      });
      if (marcou.count !== 1) return this.reusoDoRefresh(tx, dono, atual);
      return this.emitir(tx, dono, atual.familia, atual.expiraEm);
    });
  }

  // Reuso: o refresh ja foi trocado e foi apresentado de novo (copia roubada ou corrida perdida).
  // Revoga a familia inteira e deixa rastro, na mesma transacao. Devolve null (401).
  private async reusoDoRefresh(
    tx: Prisma.TransactionClient,
    dono: Dono,
    atual: Pick<Linha, 'id' | 'familia'>,
  ): Promise<null> {
    await tx.sessao.updateMany({
      where: {
        escritorioId: dono.escritorioId,
        familia: atual.familia,
        revogadaEm: null,
      },
      data: { revogadaEm: new Date() },
    });
    await this.auditoria.registrar(
      tx,
      dono,
      'REFRESH_REUSADO',
      'Sessao',
      atual.id,
    );
    return null;
  }

  // Sair: revoga a familia da sessao atual (todas as geracoes deste aparelho).
  async sair(user: UsuarioAutenticado, sessao: { id: string }): Promise<void> {
    const dono = { escritorioId: user.escritorioId, usuarioId: user.usuarioId };
    await this.tenant.run(
      dono.escritorioId,
      async (tx) => {
        const atual = await tx.sessao.findFirst({
          where: { id: sessao.id, ...dono },
          select: { familia: true },
        });
        if (!atual) return;
        await tx.sessao.updateMany({
          where: { ...dono, familia: atual.familia, revogadaEm: null },
          data: { revogadaEm: new Date() },
        });
        await this.auditoria.registrar(tx, dono, 'SAIU', 'Sessao', sessao.id);
      },
      { usuarioId: dono.usuarioId },
    );
  }

  // Sair de todos os aparelhos: todas as sessoes ativas DESTE usuario neste escritorio.
  async sairDeTodos(
    user: UsuarioAutenticado,
    sessao: { id: string },
  ): Promise<void> {
    const dono = { escritorioId: user.escritorioId, usuarioId: user.usuarioId };
    await this.tenant.run(
      dono.escritorioId,
      async (tx) => {
        await tx.sessao.updateMany({
          where: { ...dono, revogadaEm: null },
          data: { revogadaEm: new Date() },
        });
        await this.auditoria.registrar(
          tx,
          dono,
          'SAIU_DE_TODOS',
          'Sessao',
          sessao.id,
        );
      },
      { usuarioId: dono.usuarioId },
    );
  }
}
