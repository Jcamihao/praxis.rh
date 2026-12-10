import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { AfastamentosController } from './afastamentos.controller';
import { AfastamentosService } from './afastamentos.service';
import { ChecklistsController } from './checklists.controller';
import { ChecklistsService } from './checklists.service';
import { DpController } from './dp.controller';
import { relogioDoSistema, RELOGIO } from './relogio';

// Modulo DP (departamento pessoal): motor de afastamentos e checklist de admissao, no padrao
// do repo. Ver docs/CONTRATO-DP.md e o plano da fase 1 em
// docs/superpowers/plans/2026-12-10-dp-fase-1.md.
@Module({
  imports: [AuditoriaModule, CriptografiaModule],
  controllers: [DpController, AfastamentosController, ChecklistsController],
  providers: [
    AfastamentosService,
    ChecklistsService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [AfastamentosService],
})
export class DpModule {}
