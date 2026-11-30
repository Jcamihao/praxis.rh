import { Module } from '@nestjs/common';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { AuthModule } from './auth/auth.module';
import { LimiteTentativasModule } from './limite-tentativas/limite-tentativas.module';
import { PrismaModule } from './prisma/prisma.module';
import { SaudeController } from './saude/saude.controller';

@Module({
  imports: [PrismaModule, AuditoriaModule, LimiteTentativasModule, AuthModule],
  controllers: [SaudeController],
})
export class AppModule {}
