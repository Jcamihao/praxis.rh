import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { MensageriaModule } from '../mensageria/mensageria.module';
import { relogioDoSistema, RELOGIO } from '../pessoas/relogio';
import { PublicoModule } from '../publico/publico.module';
import { ConviteReenvioController } from './convite-reenvio.controller';
import { ConviteReenvioService } from './convite-reenvio.service';
import { ConvitePublicoController } from './convite-publico.controller';
import { ConviteService } from './convite.service';

@Module({
  imports: [AuditoriaModule, PublicoModule, MensageriaModule],
  controllers: [ConvitePublicoController, ConviteReenvioController],
  providers: [
    ConviteService,
    ConviteReenvioService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [ConviteReenvioService],
})
export class ConviteModule {}
