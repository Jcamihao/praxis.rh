import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { ConviteModule } from '../convite/convite.module';
import { relogioDoSistema, RELOGIO } from '../pessoas/relogio';
import { UsuariosController } from './usuarios.controller';
import { UsuariosService } from './usuarios.service';

@Module({
  imports: [AuditoriaModule, ConviteModule],
  controllers: [UsuariosController],
  providers: [
    UsuariosService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
})
export class UsuariosModule {}
