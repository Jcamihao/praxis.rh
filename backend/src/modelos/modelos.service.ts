import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ItemModeloDto } from './item-modelo.dto';
import { TIPOS_PADRAO } from './tipos-padrao';

type Tx = Prisma.TransactionClient;

function validarLista(itens: ItemModeloDto[]): void {
  if (itens.length === 0) {
    throw new UnprocessableEntityException('modelo vazio');
  }
  if (new Set(itens.map((item) => item.tipo)).size !== itens.length) {
    throw new UnprocessableEntityException('tipo repetido');
  }
}

async function buscarModelo(tx: Tx, escritorioId: string, empresaId: string) {
  const modelo = await tx.modeloDocumentos.findFirst({
    where: { empresaClienteId: empresaId, escritorioId },
    select: {
      id: true,
      itens: {
        orderBy: { ordem: 'asc' },
        select: { tipo: true, obrigatorio: true },
      },
    },
  });
  if (!modelo) throw new NotFoundException('nao encontrado');
  return modelo;
}

async function gravarItens(
  tx: Tx,
  escritorioId: string,
  modeloId: string,
  itens: readonly ItemModeloDto[],
): Promise<void> {
  await tx.itemModelo.createMany({
    data: itens.map((item, ordem) => ({
      escritorioId,
      modeloId,
      tipo: item.tipo,
      obrigatorio: item.obrigatorio,
      ordem,
    })),
  });
}

@Injectable()
export class ModelosService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  // Parte da criacao da empresa, na mesma transacao. Sem auditoria propria: a criacao da empresa audita.
  async criarPadrao(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
  ): Promise<void> {
    const modelo = await tx.modeloDocumentos.create({
      data: { escritorioId, empresaClienteId },
      select: { id: true },
    });
    await gravarItens(tx, escritorioId, modelo.id, TIPOS_PADRAO);
  }

  // Itens do modelo na transacao de quem chama (criar admissao copia o modelo no mesmo commit).
  async itensDoModelo(
    tx: Tx,
    escritorioId: string,
    empresaId: string,
  ): Promise<ItemModeloDto[]> {
    const modelo = await buscarModelo(tx, escritorioId, empresaId);
    return modelo.itens;
  }

  obter(escritorioId: string, empresaId: string): Promise<ItemModeloDto[]> {
    return this.tenant.run(escritorioId, async (tx) => {
      const modelo = await buscarModelo(tx, escritorioId, empresaId);
      return modelo.itens;
    });
  }

  async substituir(
    escritorioId: string,
    usuarioId: string,
    empresaId: string,
    itens: ItemModeloDto[],
  ): Promise<ItemModeloDto[]> {
    validarLista(itens);
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const modelo = await buscarModelo(tx, escritorioId, empresaId);
        // O app nao tem UPDATE em ModeloDocumentos (sem FOR UPDATE): o lock consultivo serializa
        // dois PUT do mesmo modelo, que de outro jeito colidiriam em unique (modeloId, tipo).
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${modelo.id}))`;
        await tx.itemModelo.deleteMany({
          where: { modeloId: modelo.id, escritorioId },
        });
        await gravarItens(tx, escritorioId, modelo.id, itens);
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'ModeloDocumentos',
          modelo.id,
        );
        return itens.map(({ tipo, obrigatorio }) => ({ tipo, obrigatorio }));
      },
      { usuarioId },
    );
  }
}
