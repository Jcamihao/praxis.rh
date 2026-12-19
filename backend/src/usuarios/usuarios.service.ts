import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { ConviteReenvioService } from '../convite/convite-reenvio.service';
import { ModulosService } from '../modulos/modulos.service';
import type { ResultadoEnvio } from '../convite/enviar-convite';
import { RELOGIO, type Relogio } from '../pessoas/relogio';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { alterarUsuario, type PedidoAlteracao } from './alterar-usuario';
import { criarUsuarioPendente } from './criar-usuario';
import { CriarUsuarioDto } from './dto';
import {
  listarResponsaveis,
  type ResponsavelResposta,
} from './listar-responsaveis';
import { listarUsuarios } from './listar-usuarios';
import type { UsuarioResposta } from './mapear-usuario';
import { reativarUsuario } from './reativar-usuario';

export type UsuarioCriadoResposta = {
  id: string;
  estado: 'PENDENTE';
  email: ResultadoEnvio;
};

// Erro de e-mail ja cadastrado (unicidade global). Mesma resposta para qualquer dono do e-mail.
function trocarEmailDuplicado(erro: unknown): never {
  if (
    erro instanceof Prisma.PrismaClientKnownRequestError &&
    erro.code === 'P2002'
  ) {
    throw new ConflictException('e-mail ja cadastrado');
  }
  throw erro;
}

@Injectable()
export class UsuariosService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly envio: ConviteReenvioService,
    private readonly modulos: ModulosService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  listar(escritorioId: string): Promise<UsuarioResposta[]> {
    return this.tenant.run(escritorioId, async (tx) =>
      listarUsuarios(
        tx,
        escritorioId,
        this.relogio(),
        await this.modulos.restritosPorUsuario(tx, escritorioId),
      ),
    );
  }

  responsaveis(escritorioId: string): Promise<ResponsavelResposta[]> {
    return this.tenant.run(escritorioId, (tx) =>
      listarResponsaveis(tx, escritorioId),
    );
  }

  // Reativar: DESATIVADO volta a PENDENTE com convite novo. O envio vai depois do commit.
  async reativar(
    escritorioId: string,
    adminId: string,
    alvoId: string,
  ): Promise<{ estado: 'PENDENTE' }> {
    const resultado = await this.tenant.run(
      escritorioId,
      (tx) =>
        reativarUsuario(
          tx,
          this.auditoria,
          { escritorioId, atorId: adminId, alvoId },
          this.relogio(),
        ),
      { usuarioId: adminId },
    );
    if (resultado.tipo === 'NAO_ENCONTRADO') {
      throw new NotFoundException('usuario nao encontrado');
    }
    if (resultado.tipo === 'NAO_DESATIVADO') {
      throw new ConflictException('usuario nao esta desativado');
    }
    if (resultado.tipo === 'SEM_PERMISSAO') {
      throw new ForbiddenException('sem permissao');
    }
    await this.envio.enviarEmitido(escritorioId, adminId, {
      conviteId: resultado.conviteId,
      token: resultado.token,
      destinatario: resultado.usuario.email,
      nome: resultado.usuario.nome,
    });
    return { estado: 'PENDENTE' };
  }

  async criar(
    escritorioId: string,
    adminId: string,
    dto: CriarUsuarioDto,
  ): Promise<UsuarioCriadoResposta> {
    const criado = await this.tenant
      .run(
        escritorioId,
        (tx) =>
          criarUsuarioPendente(
            tx,
            this.auditoria,
            this.modulos,
            { escritorioId, adminId, ...dto, modulos: dto.modulos ?? [] },
            this.relogio(),
          ),
        { usuarioId: adminId },
      )
      .catch(trocarEmailDuplicado);
    const estado = await this.envio.enviarEmitido(escritorioId, adminId, {
      conviteId: criado.conviteId,
      token: criado.token,
      destinatario: dto.email,
      nome: dto.nome,
    });
    return { id: criado.usuarioId, estado: 'PENDENTE', email: estado };
  }

  async alterar(
    escritorioId: string,
    atorId: string,
    alvoId: string,
    pedido: PedidoAlteracao,
  ): Promise<UsuarioResposta> {
    if (
      pedido.papel === undefined &&
      pedido.ativo === undefined &&
      pedido.modulos === undefined
    ) {
      throw new BadRequestException('informe papel, ativo ou modulos');
    }
    const resultado = await this.tenant.run(
      escritorioId,
      (tx) =>
        alterarUsuario(
          tx,
          this.auditoria,
          this.modulos,
          { escritorioId, atorId, alvoId, pedido },
          this.relogio(),
        ),
      { usuarioId: atorId },
    );
    switch (resultado.tipo) {
      case 'OK':
        return resultado.usuario;
      case 'NAO_ENCONTRADO':
        throw new NotFoundException('usuario nao encontrado');
      case 'NEGADA':
        throw new ForbiddenException(
          'operacao nao permitida sobre o proprio usuario',
        );
      case 'SEM_PERMISSAO':
        throw new ForbiddenException('sem permissao');
      case 'ULTIMO_ADMIN':
        throw new ConflictException(
          'o escritorio precisa de ao menos um administrador',
        );
    }
  }
}
