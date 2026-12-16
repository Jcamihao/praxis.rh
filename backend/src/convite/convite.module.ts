import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { relogioDoSistema, RELOGIO } from '../pessoas/relogio';
import { PublicoModule } from '../publico/publico.module';
import { ConvitePublicoController } from './convite-publico.controller';
import { ConviteService } from './convite.service';

@Module({
  imports: [AuditoriaModule, PublicoModule],
  controllers: [ConvitePublicoController],
  providers: [ConviteService, { provide: RELOGIO, useValue: relogioDoSistema }],
})
export class ConviteModule {}
