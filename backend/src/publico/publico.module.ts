import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { DocumentosModule } from '../documentos/documentos.module';
import { LimiteTentativasModule } from '../limite-tentativas/limite-tentativas.module';
import { LimiteCandidato } from './limite-candidato';
import { PessoasModule } from '../pessoas/pessoas.module';
import { AdmissaoPublicaService } from './admissao-publica.service';
import { PublicoController } from './publico.controller';
import { TriagemUploadGuard } from './triagem-upload.guard';

@Module({
  imports: [
    AuditoriaModule,
    PessoasModule,
    DocumentosModule,
    LimiteTentativasModule,
  ],
  controllers: [PublicoController],
  providers: [AdmissaoPublicaService, LimiteCandidato, TriagemUploadGuard],
  exports: [LimiteCandidato],
})
export class PublicoModule {}
