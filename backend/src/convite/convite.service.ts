import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import { CUSTO_BCRYPT } from '../auth/auth.service';
import { validarSenha } from '../auth/politica-senha';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hashDoToken } from '../links/link-candidato.service';
import { estadoDoUsuario } from '../usuarios/estado-usuario';
import { RELOGIO, type Relogio } from '../pessoas/relogio';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { LimiteCandidato } from '../publico/limite-candidato';
import { tamanhoEmBytesEntre } from '../comum/validacao';
import {
  type ConviteEmitido,
  type DadosConvite,
  gravarConvite,
  travarUsuario,
} from './grava-convite';

type Tx = Prisma.TransactionClient;
type AssumirDono = (dono: {
  escritorioId: string;
  usuarioId: string;
}) => Promise<void>;
type EstadoConvite = {
  usadoEm: Date | null;
  revogadoEm: Date | null;
  expiraEm: Date;
};

const TOKEN_MINIMO = 20;
const TOKEN_MAXIMO = 128;
const SENHA_MAXIMA_BYTES = 72;

// Erro UNICO para todo convite invalido (inexistente, usado, revogado, expirado, usuario ja ativo).
export class ConviteInvalidoException extends BadRequestException {
  constructor() {
    super('convite invalido ou expirado');
  }
}

function hashDoConvite(token: unknown): string | null {
  return typeof token === 'string' &&
    token.length >= TOKEN_MINIMO &&
    token.length <= TOKEN_MAXIMO
    ? hashDoToken(token)
    : null;
}

function estaVigente(convite: EstadoConvite | undefined, agora: Date): boolean {
  return (
    convite !== undefined &&
    convite.usadoEm === null &&
    convite.revogadoEm === null &&
    convite.expiraEm.getTime() > agora.getTime()
  );
}

// Trava a linha do convite (FOR NO KEY UPDATE): quem chega depois espera e le o estado ja usado.
async function travarConvite(
  tx: Tx,
  id: string,
): Promise<EstadoConvite | undefined> {
  const [linha] = await tx.$queryRaw<EstadoConvite[]>`
    SELECT "usadoEm", "revogadoEm", "expiraEm" FROM "ConviteUsuario"
    WHERE "id" = ${id} FOR NO KEY UPDATE`;
  return linha;
}

@Injectable()
export class ConviteService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly limite: LimiteCandidato,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  emitir(tx: Tx, dados: DadosConvite): Promise<ConviteEmitido> {
    return gravarConvite(tx, dados, this.relogio());
  }

  // Aceita o convite: define a senha, ativa o usuario e derruba as sessoes antigas, numa transacao.
  // Sem auto-login: a pessoa entra depois pelo login normal.
  async aceitar(tokenCru: unknown, senha: unknown, ip: string): Promise<void> {
    this.limite.exigirIpLiberado(ip);
    const hash = hashDoConvite(tokenCru);
    if (hash === null) {
      this.limite.registrarFalhaDeToken(ip);
      throw new ConviteInvalidoException();
    }
    if (!tamanhoEmBytesEntre(senha, 1, SENHA_MAXIMA_BYTES)) {
      throw new BadRequestException('senha invalida');
    }
    const senhaTexto = senha;
    try {
      await this.tenant.runConvite(hash, (tx, assumirDono) =>
        this.consumir(tx, assumirDono, hash, senhaTexto),
      );
    } catch (erro) {
      if (erro instanceof ConviteInvalidoException) {
        this.limite.registrarFalhaDeToken(ip);
      }
      throw erro;
    }
  }

  private async consumir(
    tx: Tx,
    assumirDono: AssumirDono,
    hash: string,
    senha: string,
  ): Promise<void> {
    const convite = await tx.conviteUsuario.findFirst({
      where: { hashToken: hash },
      select: { id: true, escritorioId: true, usuarioId: true },
    });
    if (!convite) throw new ConviteInvalidoException();
    await assumirDono({
      escritorioId: convite.escritorioId,
      usuarioId: convite.usuarioId,
    });

    const agora = this.relogio();
    // Ordem de travas igual a de desativar e reemitir: usuario primeiro, convite depois (sem deadlock).
    await travarUsuario(tx, convite.escritorioId, convite.usuarioId);
    const travado = await travarConvite(tx, convite.id);
    if (!estaVigente(travado, agora)) throw new ConviteInvalidoException();

    const { escritorioId, usuarioId } = convite;
    const usuario = await tx.usuario.findFirst({
      where: { id: usuarioId, escritorioId },
      select: {
        id: true,
        nome: true,
        email: true,
        ativo: true,
        desativadoEm: true,
      },
    });
    if (!usuario || estadoDoUsuario(usuario) !== 'PENDENTE') {
      throw new ConviteInvalidoException();
    }

    // Politica antes de consumir: senha fraca lanca 422 e o rollback deixa o convite valido.
    validarSenha(senha, { email: usuario.email, nome: usuario.nome });
    const senhaHash = await bcrypt.hash(senha, CUSTO_BCRYPT);

    await tx.usuario.update({
      where: { id: usuario.id },
      data: { senhaHash, ativo: true },
    });
    await tx.conviteUsuario.update({
      where: { id: convite.id },
      data: { usadoEm: agora },
    });
    await tx.sessao.updateMany({
      where: { escritorioId, usuarioId, revogadaEm: null },
      data: { revogadaEm: agora },
    });
    await this.auditoria.registrar(
      tx,
      { escritorioId, usuarioId },
      'ACEITOU_CONVITE',
      'Usuario',
      usuario.id,
    );
  }
}
