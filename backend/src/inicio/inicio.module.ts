import { Module } from '@nestjs/common';
import { FeriasModule } from '../ferias/ferias.module';
import { FolhaModule } from '../folha/folha.module';
import { LembretesModule } from '../lembretes/lembretes.module';
import { PontoModule } from '../ponto/ponto.module';
import { PessoasModule } from '../pessoas/pessoas.module';
import { relogioDoSistema, RELOGIO } from '../pessoas/relogio';
import { InicioController } from './inicio.controller';
import { InicioService } from './inicio.service';

// Inicio agregado (modulo PESSOAS). Nao tem dado proprio: so le dos modulos que agrega.
@Module({
  imports: [
    PessoasModule,
    PontoModule,
    FeriasModule,
    FolhaModule,
    LembretesModule,
  ],
  controllers: [InicioController],
  providers: [InicioService, { provide: RELOGIO, useValue: relogioDoSistema }],
})
export class InicioModule {}
