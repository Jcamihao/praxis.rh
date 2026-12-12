import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EstadoCompetencia, type Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { type Ator } from '../comum/ator';
import { LimiteExportacao } from '../exportacao/limite-exportacao';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ExportarFolhaDto } from './exportacao-folha-dto';
import {
  montarExportacao,
  type ArquivosExportacao,
  type LinhaExportavel,
} from './regras/exportacao-canonica';

type Tx = Prisma.TransactionClient;

// So competencia FECHADA sai. A leitura e a auditoria EXPOROU na mesma transacao: sem auditoria, sem arquivo.
@Injectable()
export class ExportacaoFolhaService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly limite: LimiteExportacao,
  ) {}

  async exportar(
    ator: Ator,
    dto: ExportarFolhaDto,
  ): Promise<ArquivosExportacao> {
    this.limite.contar(ator.usuarioId, 'FOLHA');
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.exportarNaTransacao(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  private async exportarNaTransacao(
    tx: Tx,
    ator: Ator,
    dto: ExportarFolhaDto,
  ): Promise<ArquivosExportacao> {
    const { escritorioId } = ator;
    const empresa = await tx.empresaCliente.findUnique({
      where: { id_escritorioId: { id: dto.empresaClienteId, escritorioId } },
      select: { id: true, nome: true, cnpj: true },
    });
    if (!empresa) throw new NotFoundException('empresa nao encontrada');
    const [ano, mes] = dto.competencia.split('-').map(Number);
    const competencia = await tx.competenciaFolha.findFirst({
      where: { escritorioId, empresaClienteId: dto.empresaClienteId, ano, mes },
      select: { id: true, estado: true, fechadaEm: true },
    });
    if (!competencia) throw new NotFoundException('competencia nao encontrada');
    if (
      competencia.estado !== EstadoCompetencia.FECHADA ||
      competencia.fechadaEm === null
    ) {
      throw new UnprocessableEntityException('competencia nao fechada');
    }
    const linhas = await this.lerLinhas(tx, escritorioId, competencia.id);
    await this.auditoria.registrar(
      tx,
      ator,
      'EXPOROU',
      'CompetenciaFolha',
      competencia.id,
    );
    return montarExportacao({
      empresa,
      competencia: dto.competencia,
      fechadaEm: competencia.fechadaEm.toISOString(),
      linhas,
    });
  }

  private async lerLinhas(
    tx: Tx,
    escritorioId: string,
    competenciaId: string,
  ): Promise<LinhaExportavel[]> {
    const gravadas = await tx.folhaLinha.findMany({
      where: { escritorioId, competenciaId },
      select: {
        vinculoId: true,
        liquido: true,
        avisos: true,
        calculadaEm: true,
        baseInss: true,
        baseIrrf: true,
        baseFgts: true,
        vinculo: { select: { pessoaId: true } },
        verbas: {
          select: {
            codigo: true,
            evento: true,
            valor: true,
            base: true,
            tratamento: true,
          },
        },
      },
    });
    return gravadas.map((linha) => ({
      vinculoId: linha.vinculoId,
      pessoaId: linha.vinculo.pessoaId,
      liquido: linha.liquido,
      avisos: linha.avisos as string[],
      calculadaEm: linha.calculadaEm.toISOString(),
      baseInss: linha.baseInss,
      baseIrrf: linha.baseIrrf,
      baseFgts: linha.baseFgts,
      verbas: linha.verbas.map((verba) => ({
        codigo: verba.codigo,
        evento: verba.evento,
        valor: verba.valor,
        base: verba.base,
        tratamento: verba.tratamento as Record<string, boolean>,
      })),
    }));
  }
}
