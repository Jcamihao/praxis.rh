import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { diaCivilValido } from './regras';
import type { AlteracaoDto } from './vinculo-dto';
import {
  VinculosLeituraService,
  type VinculoNaData,
} from './vinculos-leitura.service';

// Leitura das alteracoes contratuais: abre o contexto do escritorio e delega a regra ao leitor.
@Injectable()
export class VinculoHistoricoService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly leitura: VinculosLeituraService,
  ) {}

  historico(escritorioId: string, vinculoId: string): Promise<AlteracaoDto[]> {
    return this.tenant.run(escritorioId, (tx) =>
      this.leitura.historicoDoVinculo(tx, escritorioId, vinculoId),
    );
  }

  naData(
    escritorioId: string,
    vinculoId: string,
    data: string,
  ): Promise<VinculoNaData> {
    const dia = diaCivilValido(data, 'data');
    return this.tenant.run(escritorioId, (tx) =>
      this.leitura.valoresNaData(tx, escritorioId, vinculoId, dia),
    );
  }
}
