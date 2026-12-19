import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { DpModule } from '../dp/dp.module';
import { FolhaModule } from '../folha/folha.module';
import { MensageriaModule } from '../mensageria/mensageria.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { FonteAfastamentoPrazo } from './pendencias/fontes/fonte-afastamento-prazo';
import { FonteAsoRetorno } from './pendencias/fontes/fonte-aso-retorno';
import { FonteAsoVencendo } from './pendencias/fontes/fonte-aso-vencendo';
import { FonteAtestadoSoma } from './pendencias/fontes/fonte-atestado-soma';
import { FonteAusenciaFerias } from './pendencias/fontes/fonte-ausencia-ferias';
import { FonteCatPrazo } from './pendencias/fontes/fonte-cat-prazo';
import { FonteChecklistVencido } from './pendencias/fontes/fonte-checklist-vencido';
import { FonteDesligamentoPrazo } from './pendencias/fontes/fonte-desligamento-prazo';
import { FonteDocumentosVencendo } from './pendencias/fontes/fonte-documentos-vencendo';
import { FonteFolhaAtrasada } from './pendencias/fontes/fonte-folha-atrasada';
import { FonteMestreIncompleto } from './pendencias/fontes/fonte-mestre-incompleto';
import { FonteObrigacaoVencendo } from './pendencias/fontes/fonte-obrigacao-vencendo';
import { FonteTetoHe } from './pendencias/fontes/fonte-teto-he';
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
    FolhaModule,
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
    FonteAsoVencendo,
    FonteAsoRetorno,
    FonteCatPrazo,
    FonteAusenciaFerias,
    FonteMestreIncompleto,
    FonteFolhaAtrasada,
    FonteObrigacaoVencendo,
    FonteTetoHe,
    FonteDesligamentoPrazo,
    {
      provide: PENDENCIA_FONTES,
      useFactory: (
        documentos: FonteDocumentosVencendo,
        prazo: FonteAfastamentoPrazo,
        soma: FonteAtestadoSoma,
        checklist: FonteChecklistVencido,
        asoVencendo: FonteAsoVencendo,
        asoRetorno: FonteAsoRetorno,
        catPrazo: FonteCatPrazo,
        ausenciaFerias: FonteAusenciaFerias,
        mestreIncompleto: FonteMestreIncompleto,
        folhaAtrasada: FonteFolhaAtrasada,
        obrigacaoVencendo: FonteObrigacaoVencendo,
        tetoHe: FonteTetoHe,
        desligamentoPrazo: FonteDesligamentoPrazo,
      ) => [
        documentos,
        prazo,
        soma,
        checklist,
        asoVencendo,
        asoRetorno,
        catPrazo,
        ausenciaFerias,
        mestreIncompleto,
        folhaAtrasada,
        obrigacaoVencendo,
        tetoHe,
        desligamentoPrazo,
      ],
      inject: [
        FonteDocumentosVencendo,
        FonteAfastamentoPrazo,
        FonteAtestadoSoma,
        FonteChecklistVencido,
        FonteAsoVencendo,
        FonteAsoRetorno,
        FonteCatPrazo,
        FonteAusenciaFerias,
        FonteMestreIncompleto,
        FonteFolhaAtrasada,
        FonteObrigacaoVencendo,
        FonteTetoHe,
        FonteDesligamentoPrazo,
      ],
    },
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [LembretesService],
})
export class LembretesModule {}
