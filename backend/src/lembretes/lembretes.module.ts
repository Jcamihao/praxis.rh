import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { DpModule } from '../dp/dp.module';
import { MensageriaModule } from '../mensageria/mensageria.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { FonteAfastamentoPrazo } from './pendencias/fontes/fonte-afastamento-prazo';
import { FonteAtestadoSoma } from './pendencias/fontes/fonte-atestado-soma';
import { FonteChecklistVencido } from './pendencias/fontes/fonte-checklist-vencido';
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
    DpModule,
    MensageriaModule,
    PessoasModule,
  ],
  controllers: [LembretesController, PendenciasRegraController],
  providers: [
    LembretesService,
    PendenciasRegraService,
    PendenciasRegraRepositorio,
    FonteDocumentosVencendo,
    FonteAfastamentoPrazo,
    FonteAtestadoSoma,
    FonteChecklistVencido,
    {
      provide: PENDENCIA_FONTES,
      useFactory: (
        documentos: FonteDocumentosVencendo,
        prazo: FonteAfastamentoPrazo,
        soma: FonteAtestadoSoma,
        checklist: FonteChecklistVencido,
      ) => [documentos, prazo, soma, checklist],
      inject: [
        FonteDocumentosVencendo,
        FonteAfastamentoPrazo,
        FonteAtestadoSoma,
        FonteChecklistVencido,
      ],
    },
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [LembretesService],
})
export class LembretesModule {}
