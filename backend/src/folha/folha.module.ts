import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { PontoModule } from '../ponto/ponto.module';
import { CompetenciasController } from './competencias.controller';
import { CompetenciasService } from './competencias.service';
import { FolhaController } from './folha.controller';
import { MestresController } from './mestres.controller';
import { MestresService } from './mestres.service';
import { relogioDoSistema, RELOGIO } from './relogio';
import { TabelasFolhaService } from './tabelas-folha.service';

// Modulo FOLHA (folha de pagamento). O dominio de calculo nasce puro em regras/ (sem Prisma);
// os servicos orquestram por portas, no padrao do repo. Ver docs/CONTRATO-FOLHA.md e o plano da
// fase A em docs/superpowers/plans/2026-12-07-folha-fase-a.md.
@Module({
  imports: [AuditoriaModule, CriptografiaModule, PontoModule],
  controllers: [FolhaController, MestresController, CompetenciasController],
  providers: [
    TabelasFolhaService,
    MestresService,
    CompetenciasService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [TabelasFolhaService, MestresService, CompetenciasService],
})
export class FolhaModule {}
