import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { PontoModule } from '../ponto/ponto.module';
import { AdiantamentosService } from './adiantamentos.service';
import { CalculoService } from './calculo.service';
import { CompetenciasController } from './competencias.controller';
import { CompetenciasService } from './competencias.service';
import { CustosController } from './custos.controller';
import { CustosService } from './custos.service';
import { DecimoController } from './decimo.controller';
import { DecimoService } from './decimo.service';
import { ConvencoesController } from './convencoes.controller';
import { ConvencoesService } from './convencoes.service';
import { RescisoesController } from './rescisoes.controller';
import { RescisoesService } from './rescisoes.service';
import { FolhaController } from './folha.controller';
import { HoleriteService } from './holerite.service';
import { LinhasController } from './linhas.controller';
import { MestresController } from './mestres.controller';
import { MestresService } from './mestres.service';
import { relogioDoSistema, RELOGIO } from './relogio';
import { TabelasFolhaService } from './tabelas-folha.service';

// Modulo FOLHA (folha de pagamento). O dominio de calculo nasce puro em regras/ (sem Prisma);
// os servicos orquestram por portas, no padrao do repo. Ver docs/CONTRATO-FOLHA.md e o plano da
// fase A em docs/superpowers/plans/2026-12-07-folha-fase-a.md.
@Module({
  imports: [AuditoriaModule, CriptografiaModule, PontoModule, PessoasModule],
  controllers: [
    FolhaController,
    MestresController,
    CompetenciasController,
    ConvencoesController,
    LinhasController,
    DecimoController,
    RescisoesController,
    CustosController,
  ],
  providers: [
    TabelasFolhaService,
    MestresService,
    CompetenciasService,
    ConvencoesService,
    CalculoService,
    AdiantamentosService,
    HoleriteService,
    DecimoService,
    RescisoesService,
    CustosService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [
    TabelasFolhaService,
    MestresService,
    CompetenciasService,
    ConvencoesService,
    CalculoService,
  ],
})
export class FolhaModule {}
