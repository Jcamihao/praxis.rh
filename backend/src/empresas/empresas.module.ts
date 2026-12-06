import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { ModelosService } from '../modelos/modelos.service';
import { EmpresasController } from './empresas.controller';
import { EmpresasService } from './empresas.service';

@Module({
  imports: [AuditoriaModule],
  controllers: [EmpresasController],
  providers: [EmpresasService, ModelosService],
})
export class EmpresasModule {}
