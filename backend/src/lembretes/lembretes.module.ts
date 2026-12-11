import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { MensageriaModule } from '../mensageria/mensageria.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { FonteDocumentosVencendo } from './pendencias/fontes/fonte-documentos-vencendo';
import { PendenciasRegraController } from './pendencias/pendencias-regra.controller';
import { PendenciasRegraRepositorio } from './pendencias/pendencias-regra.repositorio';
import { PendenciasRegraService } from './pendencias/pendencias-regra.service';
import { PENDENCIA_FONTES } from './pendencias/tokens';
import { LembretesController } from './lembretes.controller';
import { LembretesService } from './lembretes.service';
import { relogioDoSistema, RELOGIO } from './relogio';

// Fontes de pendencia: cada origem nova entra aqui (uma classe). O motor nao muda.
@Module({
  imports: [
    AuditoriaModule,
    CriptografiaModule,
    MensageriaModule,
    PessoasModule,
  ],
  controllers: [LembretesController, PendenciasRegraController],
  providers: [
    LembretesService,
    PendenciasRegraService,
    PendenciasRegraRepositorio,
    FonteDocumentosVencendo,
    {
      provide: PENDENCIA_FONTES,
      useFactory: (documentos: FonteDocumentosVencendo) => [documentos],
      inject: [FonteDocumentosVencendo],
    },
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [LembretesService],
})
export class LembretesModule {}
