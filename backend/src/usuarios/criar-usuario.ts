import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import type { Papel, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type ConviteEmitido, gravarConvite } from '../convite/grava-convite';
import { inicioDaJanela } from '../convite/limite-convite';
import { atorEhAdminAtivo } from './ator-admin';
import { passouDoLimiteDeCriacao } from './limite-criacao';
import { senhaInutilizavel } from './senha-inutilizavel';
import { travarUsuarios } from './travar-usuarios';

type Tx = Prisma.TransactionClient;

export type DadosNovoUsuario = {
  escritorioId: string;
  adminId: string;
  nome: string;
  email: string;
  papel: Papel;
};
export type UsuarioCriado = ConviteEmitido & { usuarioId: string };

// Cria o usuario PENDENTE e o convite na mesma transacao. O envio do e-mail e feito depois do commit.
export async function criarUsuarioPendente(
  tx: Tx,
  auditoria: AuditoriaService,
  dados: DadosNovoUsuario,
  agora: Date,
): Promise<UsuarioCriado> {
  const { escritorioId, adminId, nome, email, papel } = dados;
  await travarUsuarios(tx, escritorioId);
  if (!(await atorEhAdminAtivo(tx, escritorioId, adminId))) {
    throw new ForbiddenException('sem permissao');
  }
  const criadosNaJanela = await tx.usuario.count({
    where: { escritorioId, criadoEm: { gte: inicioDaJanela(agora) } },
  });
  if (passouDoLimiteDeCriacao(criadosNaJanela)) {
    throw new HttpException(
      'muitos usuarios criados; tente mais tarde',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  const usuarioId = randomUUID();
  await tx.usuario.create({
    data: {
      id: usuarioId,
      escritorioId,
      nome,
      email,
      senhaHash: await senhaInutilizavel(),
      papel,
      ativo: false,
      criadoEm: agora,
    },
    select: { id: true },
  });
  const convite = await gravarConvite(
    tx,
    { escritorioId, usuarioId, emitidoPor: adminId },
    agora,
  );
  await auditoria.registrar(
    tx,
    { escritorioId, usuarioId: adminId },
    'CRIOU',
    'Usuario',
    usuarioId,
  );
  return { ...convite, usuarioId };
}
