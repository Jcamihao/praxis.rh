import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { AvisoPrevioRepositorio } from '../pessoas/aviso-previo.repositorio';
import { BancoHorasService } from './banco-horas.service';
import { ExcecaoService } from './excecao.service';
import { FeriadosService } from './feriados.service';
import { JornadaService } from './jornada.service';
import { MarcacoesService } from './marcacoes.service';
import { PainelHojeService } from './painel-hoje.service';
import { PendenciasService } from './pendencias.service';
import { PontoController } from './ponto.controller';
import { PontoLeitura } from './ponto-leitura';
import { relogioDoSistema, RELOGIO } from './relogio';

// Modulo PONTO (depende de PESSOAS: a tabela Vinculo e o chao do ponto). Ausencia e lida do banco, sem acoplar.
@Module({
  imports: [AuditoriaModule, CriptografiaModule],
  controllers: [PontoController],
  providers: [
    PontoLeitura,
    AvisoPrevioRepositorio,
    PainelHojeService,
    PendenciasService,
    BancoHorasService,
    FeriadosService,
    JornadaService,
    MarcacoesService,
    ExcecaoService,
    { provide: RELOGIO, useValue: relogioDoSistema },
  ],
  // Leitura para o painel de pessoas e o inicio (reuso, sem repetir a regra de calculo).
  exports: [
    PontoLeitura,
    PainelHojeService,
    BancoHorasService,
    PendenciasService,
    // Perfil 360 (P2): o panorama so consome mes(), que nao audita nem grava.
    MarcacoesService,
  ],
})
export class PontoModule {}
