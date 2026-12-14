import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { FeriasModule } from '../ferias/ferias.module';
import { PontoModule } from '../ponto/ponto.module';
import { DocumentosVencendoService } from './documentos-vencendo.service';
import { AvisoPrevioLeituraService } from './aviso-previo-leitura.service';
import { AvisoPrevioRepositorio } from './aviso-previo.repositorio';
import { EstabilidadeLeituraService } from './estabilidade-leitura.service';
import { EstabilidadeRepositorio } from './estabilidade.repositorio';
import { FolhaCandidatoRepositorio } from './folha-candidato.repositorio';
import { PainelPessoasService } from './painel-pessoas.service';
import { PessoasController } from './pessoas.controller';
import { PessoasCadastroService } from './pessoas-cadastro.service';
import { PessoasService } from './pessoas.service';
import { relogioDoSistema, RELOGIO } from './relogio';
import { VinculosController } from './vinculos.controller';
import { VinculoHistoricoService } from './vinculo-historico.service';
import { VinculosLeituraService } from './vinculos-leitura.service';
import { VinculosService } from './vinculos.service';

@Module({
  imports: [AuditoriaModule, CriptografiaModule, PontoModule, FeriasModule],
  controllers: [PessoasController, VinculosController],
  providers: [
    PessoasService,
    PessoasCadastroService,
    VinculosService,
    VinculosLeituraService,
    VinculoHistoricoService,
    EstabilidadeRepositorio,
    AvisoPrevioRepositorio,
    FolhaCandidatoRepositorio,
    AvisoPrevioLeituraService,
    EstabilidadeLeituraService,
    PainelPessoasService,
    DocumentosVencendoService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  exports: [
    PessoasService,
    VinculosLeituraService,
    DocumentosVencendoService,
    FolhaCandidatoRepositorio,
  ],
})
export class PessoasModule {}
