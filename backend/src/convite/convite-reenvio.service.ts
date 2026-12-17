import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { RELOGIO, type Relogio } from '../pessoas/relogio';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { urlBaseApp } from '../mensageria/constantes-email';
import {
  TRANSPORTE_EMAIL,
  type TransporteEmail,
} from '../mensageria/transporte';
import { type ResultadoEnvio, enviarConvite } from './enviar-convite';
import { reemitirConvite } from './reemitir-convite';

// Reenvio do convite pelo ADMIN: emite convite NOVO (revoga o anterior) e manda o e-mail direto.
// Token e link nunca vao para log, auditoria ou resposta.
@Injectable()
export class ConviteReenvioService {
  private readonly log = new Logger(ConviteReenvioService.name);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(TRANSPORTE_EMAIL) private readonly transporte: TransporteEmail,
  ) {}

  async reenviar(
    escritorioId: string,
    adminId: string,
    usuarioId: string,
  ): Promise<{ estado: ResultadoEnvio }> {
    const emissao = await this.tenant.run(
      escritorioId,
      (tx) =>
        reemitirConvite(
          tx,
          { escritorioId, usuarioId, emitidoPor: adminId },
          this.relogio(),
        ),
      { usuarioId: adminId },
    );
    if (emissao.tipo === 'NAO_ENCONTRADO') {
      throw new NotFoundException('convite nao encontrado');
    }
    if (emissao.tipo === 'LIMITE') {
      throw new HttpException(
        'muitos envios; tente mais tarde',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const estado = await enviarConvite(this.transporte, {
      destinatario: emissao.usuario.email,
      nome: emissao.usuario.nome,
      token: emissao.token,
      urlApp: urlBaseApp(),
    });
    await this.registrarEnvio(escritorioId, adminId, emissao.conviteId, estado);
    return { estado };
  }

  // Etapa auxiliar depois do commit: falha aqui nao muda a resposta nem repete o envio.
  private async registrarEnvio(
    escritorioId: string,
    adminId: string,
    conviteId: string,
    estado: ResultadoEnvio,
  ): Promise<void> {
    try {
      await this.tenant.run(
        escritorioId,
        (tx) =>
          this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId: adminId },
            'ENVIOU_CONVITE',
            'ConviteUsuario',
            conviteId,
          ),
        { usuarioId: adminId },
      );
    } catch {
      this.log.warn(
        `auditoria do envio falhou: conviteId=${conviteId} estado=${estado}`,
      );
    }
  }
}
