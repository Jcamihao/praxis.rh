import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LimiteTentativasModule } from '../limite-tentativas/limite-tentativas.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { ExportacaoService } from './exportacao.service';
import { LimiteExportacao } from './limite-exportacao';

@Module({
  imports: [AuditoriaModule, PessoasModule, LimiteTentativasModule],
  providers: [ExportacaoService, LimiteExportacao],
  exports: [ExportacaoService, LimiteExportacao],
})
export class ExportacaoModule {}
