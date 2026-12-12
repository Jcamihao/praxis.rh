import { LembretesEnviadosController } from './lembretes-enviados.controller';
import { LembretesEnviadosService } from './lembretes-enviados.service';
import { Module } from '@nestjs/common';
import { ExportacaoModule } from '../exportacao/exportacao.module';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LimiteTentativasModule } from '../limite-tentativas/limite-tentativas.module';
import { LinksModule } from '../links/links.module';
import { MensageriaModule } from '../mensageria/mensageria.module';
import { ModelosService } from '../modelos/modelos.service';
import { PessoasModule } from '../pessoas/pessoas.module';
import { AdmissoesController } from './admissoes.controller';
import { AdmissoesService } from './admissoes.service';
import { ConferenciaService } from './conferencia.service';
import { LimiteBusca } from './limite-busca';
import { ConfiguracaoLembretesController } from './configuracao-lembretes.controller';
import { ConfiguracaoLembretesService } from './configuracao-lembretes.service';

@Module({
  imports: [
    AuditoriaModule,
    ExportacaoModule,
    PessoasModule,
    LinksModule,
    LimiteTentativasModule,
    MensageriaModule,
  ],
  controllers: [
    AdmissoesController,
    ConfiguracaoLembretesController,
    LembretesEnviadosController,
  ],
  providers: [
    AdmissoesService,
    ConferenciaService,
    ModelosService,
    LimiteBusca,
    ConfiguracaoLembretesService,
    LembretesEnviadosService,
  ],
})
export class AdmissoesModule {}
