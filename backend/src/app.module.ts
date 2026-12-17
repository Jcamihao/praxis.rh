import { Module } from '@nestjs/common';
import { AdmissoesModule } from './admissoes/admissoes.module';
import { ArmazenamentoModule } from './armazenamento/armazenamento.module';
import { ConviteModule } from './convite/convite.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { EmpresasModule } from './empresas/empresas.module';
import { FeriasModule } from './ferias/ferias.module';
import { FolhaModule } from './folha/folha.module';
import { InicioModule } from './inicio/inicio.module';
import { LembretesModule } from './lembretes/lembretes.module';
import { AuthModule } from './auth/auth.module';
import { LimiteTentativasModule } from './limite-tentativas/limite-tentativas.module';
import { MensageriaModule } from './mensageria/mensageria.module';
import { PessoasModule } from './pessoas/pessoas.module';
import { PontoModule } from './ponto/ponto.module';
import { DpModule } from './dp/dp.module';
import { ModulosModule } from './modulos/modulos.module';
import { PrismaModule } from './prisma/prisma.module';
import { PublicoModule } from './publico/publico.module';
import { SaudeController } from './saude/saude.controller';

@Module({
  imports: [
    PrismaModule,
    ArmazenamentoModule.register(),
    AuditoriaModule,
    LimiteTentativasModule,
    ModulosModule,
    AuthModule,
    EmpresasModule,
    PessoasModule,
    AdmissoesModule,
    LembretesModule,
    FeriasModule,
    FolhaModule,
    DpModule,
    PontoModule,
    InicioModule,
    MensageriaModule,
    PublicoModule,
    ConviteModule,
    UsuariosModule,
  ],
  controllers: [SaudeController],
})
export class AppModule {}
