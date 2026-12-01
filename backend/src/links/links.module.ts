import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LinkCandidatoService } from './link-candidato.service';

@Module({
  imports: [AuditoriaModule],
  providers: [LinkCandidatoService],
  exports: [LinkCandidatoService],
})
export class LinksModule {}
