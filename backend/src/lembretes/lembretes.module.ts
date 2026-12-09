import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { MensageriaModule } from '../mensageria/mensageria.module';
import { LembretesController } from './lembretes.controller';
import { LembretesService } from './lembretes.service';
import { relogioDoSistema, RELOGIO } from './relogio';

@Module({
  imports: [AuditoriaModule, CriptografiaModule, MensageriaModule],
  controllers: [LembretesController],
  providers: [
    LembretesService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [LembretesService],
})
export class LembretesModule {}
