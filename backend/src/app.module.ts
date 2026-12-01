import { Module } from '@nestjs/common';
import { AdmissoesModule } from './admissoes/admissoes.module';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { EmpresasModule } from './empresas/empresas.module';
import { AuthModule } from './auth/auth.module';
import { LimiteTentativasModule } from './limite-tentativas/limite-tentativas.module';
import { PessoasModule } from './pessoas/pessoas.module';
import { ModulosModule } from './modulos/modulos.module';
import { PrismaModule } from './prisma/prisma.module';
import { SaudeController } from './saude/saude.controller';

@Module({
  imports: [
    PrismaModule,
    AuditoriaModule,
    LimiteTentativasModule,
    ModulosModule,
    AuthModule,
    EmpresasModule,
    PessoasModule,
    AdmissoesModule,
  ],
  controllers: [SaudeController],
})
export class AppModule {}
