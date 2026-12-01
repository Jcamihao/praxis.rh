import { Module } from '@nestjs/common';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LinksModule } from '../links/links.module';
import { ModelosService } from '../modelos/modelos.service';
import { PessoasModule } from '../pessoas/pessoas.module';
import { AdmissoesController } from './admissoes.controller';
import { AdmissoesService } from './admissoes.service';

@Module({
  imports: [ArmazenamentoModule, AuditoriaModule, PessoasModule, LinksModule],
  controllers: [AdmissoesController],
  providers: [AdmissoesService, ModelosService],
})
export class AdmissoesModule {}
