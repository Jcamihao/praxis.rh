import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PerfilContabilDto } from './perfil-contabil.dto';
import {
  alteracaoVazia,
  aplicarAlteracao,
  camposAlterados,
  normalizarAlteracao,
  type PerfilContabil,
  type RegimeTributario,
} from './perfil-contabil.regras';

type Transacao = Prisma.TransactionClient;

type LinhaPerfil = {
  regimeTributario: string | null;
  grauRisco: number | null;
  fap: string | null;
  convencaoPadraoId: string | null;
};

// Trava a empresa: dois PUTs concorrentes saem um depois do outro, nunca misturados.
async function lerPerfilTravado(
  tx: Transacao,
  escritorioId: string,
  empresaId: string,
): Promise<PerfilContabil | null> {
  const [linha] = await tx.$queryRaw<LinhaPerfil[]>`
    SELECT "regimeTributario", "grauRisco", "fap"::text AS "fap", "convencaoPadraoId"
    FROM "EmpresaCliente"
    WHERE "id" = ${empresaId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  if (!linha) return null;
  return {
    regimeTributario: linha.regimeTributario as RegimeTributario | null,
    grauRisco: linha.grauRisco,
    fap: linha.fap,
    convencaoPadraoId: linha.convencaoPadraoId,
  };
}

@Injectable()
export class PerfilContabilService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  // Devolve o recibo: o perfil lido de volta no banco, dentro da mesma transacao.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    empresaId: string,
    dto: PerfilContabilDto,
  ): Promise<PerfilContabil> {
    const alteracao = normalizarAlteracao(dto);
    if (alteracaoVazia(alteracao)) {
      throw new BadRequestException('informe ao menos um campo do perfil');
    }
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const atual = await lerPerfilTravado(tx, escritorioId, empresaId);
        if (!atual) throw new NotFoundException('nao encontrado');
        if (typeof alteracao.convencaoPadraoId === 'string') {
          await conferirConvencao(
            tx,
            escritorioId,
            empresaId,
            alteracao.convencaoPadraoId,
          );
        }
        const alterados = camposAlterados(
          atual,
          aplicarAlteracao(atual, alteracao),
        );
        if (Object.keys(alterados).length === 0) return atual;
        await tx.empresaCliente.update({
          where: { id_escritorioId: { id: empresaId, escritorioId } },
          data: alterados,
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'EmpresaCliente',
          empresaId,
        );
        const recibo = await lerPerfilTravado(tx, escritorioId, empresaId);
        if (!recibo) throw new Error('perfil sumiu dentro da transacao');
        return recibo;
      },
      { usuarioId },
    );
  }
}

async function conferirConvencao(
  tx: Transacao,
  escritorioId: string,
  empresaId: string,
  convencaoId: string,
): Promise<void> {
  const convencao = await tx.convencaoFolha.findFirst({
    where: { id: convencaoId, escritorioId, empresaClienteId: empresaId },
    select: { id: true },
  });
  if (!convencao) throw new UnprocessableEntityException('convencao invalida');
}
