import { Module } from '@nestjs/common';
import { DpController } from './dp.controller';

// Modulo DP (departamento pessoal): motor de afastamentos e checklist de admissao, no padrao
// do repo. Ver docs/CONTRATO-DP.md e o plano da fase 1 em
// docs/superpowers/plans/2026-12-10-dp-fase-1.md.
@Module({
  controllers: [DpController],
})
export class DpModule {}
