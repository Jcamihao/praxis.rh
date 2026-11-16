import { Module } from '@nestjs/common';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { PrismaModule } from './prisma/prisma.module';
import { SaudeController } from './saude/saude.controller';

@Module({
  imports: [PrismaModule, AuditoriaModule],
  controllers: [SaudeController],
})
export class AppModule {}
