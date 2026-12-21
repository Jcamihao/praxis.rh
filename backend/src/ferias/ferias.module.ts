import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { AusenciasController } from './ausencias.controller';
import { AusenciasService } from './ausencias.service';
import { AplicarFeriasColetivasService } from './coletivas/aplicar-ferias-coletivas.service';
import { FeriasColetivasController } from './coletivas/ferias-coletivas.controller';
import { FeriasColetivasService } from './coletivas/ferias-coletivas.service';
import { PedidosAusenciaController } from './pedidos-ausencia.controller';
import { PedidosAusenciaService } from './pedidos-ausencia.service';
import { ResumoAusenciasController } from './resumo-ausencias.controller';
import { ResumoAusenciasService } from './resumo-ausencias.service';
import { SaldoFeriasController } from './saldo-ferias.controller';
import { SaldoFeriasService } from './saldo-ferias.service';
import { relogioDoSistema, RELOGIO } from './relogio';

// Modulo FERIAS (depende de PESSOAS: a tabela Vinculo e o chao das ausencias).
@Module({
  imports: [AuditoriaModule, CriptografiaModule],
  controllers: [
    AusenciasController,
    FeriasColetivasController,
    PedidosAusenciaController,
    ResumoAusenciasController,
    SaldoFeriasController,
  ],
  providers: [
    AusenciasService,
    AplicarFeriasColetivasService,
    FeriasColetivasService,
    PedidosAusenciaService,
    ResumoAusenciasService,
    SaldoFeriasService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [PedidosAusenciaService, ResumoAusenciasService, SaldoFeriasService],
})
export class FeriasModule {}
