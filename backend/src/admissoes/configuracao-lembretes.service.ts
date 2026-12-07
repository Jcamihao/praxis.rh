import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ConfiguracaoLembretesDto } from './configuracao-lembretes.dto';

// Guardar a regra nao ativa qualquer mecanismo de envio, que ainda nao existe.
const PADRAO: ConfiguracaoLembretesDto = {
  ativo: false,
  canal: 'EMAIL',
  dias: [7, 3, 1],
  repetirACadaDias: 2,
  hora: '09:00',
};

@Injectable()
export class ConfiguracaoLembretesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  obter(escritorioId: string) {
    return this.tenant.run(escritorioId, async (tx) => {
      const config = await tx.configLembreteAdmissao.findUnique({
        where: { escritorioId },
      });
      return config
        ? {
            ativo: config.ativo,
            canal: config.canal,
            dias: config.dias,
            repetirACadaDias: config.repetirACadaDias,
            hora: config.hora,
          }
        : { ...PADRAO, dias: [...PADRAO.dias] };
    });
  }

  salvar(
    escritorioId: string,
    usuarioId: string,
    dto: ConfiguracaoLembretesDto,
  ) {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const dados = {
          ativo: dto.ativo,
          canal: dto.canal,
          dias: dto.dias,
          repetirACadaDias: dto.repetirACadaDias,
          hora: dto.hora,
        };
        const config = await tx.configLembreteAdmissao.upsert({
          where: { escritorioId },
          create: { escritorioId, ...dados },
          update: { ...dados, atualizadoEm: new Date() },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'ConfigLembreteAdmissao',
        );
        return {
          ativo: config.ativo,
          canal: config.canal,
          dias: config.dias,
          repetirACadaDias: config.repetirACadaDias,
          hora: config.hora,
        };
      },
      { usuarioId },
    );
  }
}
