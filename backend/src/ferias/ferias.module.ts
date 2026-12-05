import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { AusenciasController } from './ausencias.controller';
import { AusenciasService } from './ausencias.service';
import { SaldoFeriasController } from './saldo-ferias.controller';
import { SaldoFeriasService } from './saldo-ferias.service';
import { relogioDoSistema, RELOGIO } from './relogio';

// Modulo FERIAS (depende de PESSOAS: a tabela Vinculo e o chao das ausencias).
@Module({
  imports: [AuditoriaModule, CriptografiaModule],
  controllers: [AusenciasController, SaldoFeriasController],
  providers: [
    AusenciasService,
    SaldoFeriasService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
})
export class FeriasModule {}
