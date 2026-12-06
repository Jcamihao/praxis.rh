import { Global, Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { ModulosService } from './modulos.service';

// Global: qualquer modulo de negocio usa @RequerModulo sem importar nada.
@Global()
@Module({
  imports: [AuditoriaModule],
  providers: [ModulosService],
  exports: [ModulosService],
})
export class ModulosModule {}
