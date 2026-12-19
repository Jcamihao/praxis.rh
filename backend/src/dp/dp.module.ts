import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LimiteExportacao } from '../exportacao/limite-exportacao';
import { LimiteTentativasModule } from '../limite-tentativas/limite-tentativas.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { AfastamentosController } from './afastamentos.controller';
import { AssinaturaService } from './assinatura.service';
import { AsosController } from './asos.controller';
import { AsoService } from './aso.service';
import { AfastamentosService } from './afastamentos.service';
import { ChecklistsController } from './checklists.controller';
import { ChecklistsService } from './checklists.service';
import { DpController } from './dp.controller';
import { SaudeController } from './saude.controller';
import { PeriodicidadeController } from './periodicidade.controller';
import { PeriodicidadeService } from './periodicidade.service';
import { CatsController } from './cats.controller';
import { CatService } from './cat.service';
import { PgrController } from './pgr.controller';
import { PgrService } from './pgr.service';
import { CalendarioController } from './calendario.controller';
import { CalendarioService } from './calendario.service';
import { DesligamentosController } from './desligamentos.controller';
import { DesligamentosService } from './desligamentos.service';
import { ConferenciaController } from './conferencia.controller';
import { ConferenciaService } from './conferencia.service';
import { relogioDoSistema, RELOGIO } from './relogio';

// Modulo DP (departamento pessoal): motor de afastamentos e checklist de admissao, no padrao
// do repo. Ver docs/CONTRATO-DP.md e o plano da fase 1 em
// docs/superpowers/plans/2026-12-10-dp-fase-1.md.
@Module({
  imports: [AuditoriaModule, CriptografiaModule, LimiteTentativasModule],
  controllers: [
    DpController,
    AfastamentosController,
    AsosController,
    ChecklistsController,
    SaudeController,
    PeriodicidadeController,
    CatsController,
    PgrController,
    CalendarioController,
    ConferenciaController,
    DesligamentosController,
  ],
  providers: [
    AfastamentosService,
    AsoService,
    AssinaturaService,
    PeriodicidadeService,
    CatService,
    PgrService,
    ChecklistsService,
    CalendarioService,
    ConferenciaService,
    DesligamentosService,
    LimiteExportacao,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [AfastamentosService, AsoService],
})
export class DpModule {}
