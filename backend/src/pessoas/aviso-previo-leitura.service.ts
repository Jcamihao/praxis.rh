import { Injectable, NotFoundException } from '@nestjs/common';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  AvisoPrevioRepositorio,
  type AvisoPrevioDto,
} from './aviso-previo.repositorio';

@Injectable()
export class AvisoPrevioLeituraService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly avisos: AvisoPrevioRepositorio,
  ) {}

  // 404 quando o vinculo nao e do escritorio ou nao tem aviso (mesma resposta, sem vazar existencia).
  doVinculo(escritorioId: string, vinculoId: string): Promise<AvisoPrevioDto> {
    return this.tenant.run(escritorioId, async (tx) => {
      const aviso = await this.avisos.doVinculo(tx, escritorioId, vinculoId);
      if (aviso === null) throw new NotFoundException('aviso nao encontrado');
      return aviso;
    });
  }
}
