import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { ExportacaoModule } from '../exportacao/exportacao.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { PontoModule } from '../ponto/ponto.module';
import { AdiantamentosService } from './adiantamentos.service';
import { CalculoService } from './calculo.service';
import { DescontosFolhaController } from './descontos.controller';
import { DescontosFolhaService } from './descontos.service';
import { CompetenciasController } from './competencias.controller';
import { CompetenciasService } from './competencias.service';
import { EstimativaReflexoController } from './estimativa-reflexo.controller';
import { EstimativaReflexoService } from './estimativa-reflexo.service';
import { CustosController } from './custos.controller';
import { CustosService } from './custos.service';
import { DecimoController } from './decimo.controller';
import { DecimoService } from './decimo.service';
import { ConvencoesController } from './convencoes.controller';
import { ConvencoesService } from './convencoes.service';
import { RescisoesController } from './rescisoes.controller';
import { RescisoesService } from './rescisoes.service';
import { ResumoFolhaService } from './resumo-folha.service';
import { ExportacaoFolhaController } from './exportacao-folha.controller';
import { ExportacaoFolhaService } from './exportacao-folha.service';
import { FolhaController } from './folha.controller';
import { HoleriteService } from './holerite.service';
import { IndicadoresFolhaService } from './indicadores-folha.service';
import { LinhasController } from './linhas.controller';
import { MestresController } from './mestres.controller';
import { MestresService } from './mestres.service';
import { relogioDoSistema, RELOGIO } from './relogio';
import { TabelasFolhaService } from './tabelas-folha.service';
import { VisaoFolhaController } from './visao-folha.controller';
import { VisaoFolhaService } from './visao-folha.service';

// Modulo FOLHA (folha de pagamento). O dominio de calculo nasce puro em regras/ (sem Prisma);
// os servicos orquestram por portas, no padrao do repo. Ver docs/CONTRATO-FOLHA.md e o plano da
// fase A em docs/superpowers/plans/2026-12-07-folha-fase-a.md.
@Module({
  imports: [
    AuditoriaModule,
    CriptografiaModule,
    ExportacaoModule,
    PessoasModule,
    PontoModule,
  ],
  controllers: [
    FolhaController,
    EstimativaReflexoController,
    MestresController,
    CompetenciasController,
    DescontosFolhaController,
    ConvencoesController,
    LinhasController,
    DecimoController,
    RescisoesController,
    CustosController,
    ExportacaoFolhaController,
    VisaoFolhaController,
  ],
  providers: [
    TabelasFolhaService,
    MestresService,
    CompetenciasService,
    ConvencoesService,
    CalculoService,
    EstimativaReflexoService,
    AdiantamentosService,
    DescontosFolhaService,
    HoleriteService,
    DecimoService,
    RescisoesService,
    CustosService,
    IndicadoresFolhaService,
    ExportacaoFolhaService,
    ResumoFolhaService,
    VisaoFolhaService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [
    TabelasFolhaService,
    MestresService,
    CompetenciasService,
    ConvencoesService,
    CalculoService,
    IndicadoresFolhaService,
    ResumoFolhaService,
  ],
})
export class FolhaModule {}
