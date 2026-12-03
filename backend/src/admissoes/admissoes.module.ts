import { Module } from '@nestjs/common';
import { ExportacaoModule } from '../exportacao/exportacao.module';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LinksModule } from '../links/links.module';
import { ModelosService } from '../modelos/modelos.service';
import { PessoasModule } from '../pessoas/pessoas.module';
import { AdmissoesController } from './admissoes.controller';
import { AdmissoesService } from './admissoes.service';
import { ConferenciaService } from './conferencia.service';

@Module({
  imports: [AuditoriaModule, ExportacaoModule, PessoasModule, LinksModule],
  controllers: [AdmissoesController],
  providers: [AdmissoesService, ConferenciaService, ModelosService],
})
export class AdmissoesModule {}
