import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LimiteTentativasModule } from '../limite-tentativas/limite-tentativas.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { opcoesJwt } from './jwt.config';
import { PapeisGuard } from './papeis';
import { TetoHashService } from './teto-hash';

@Module({
  // registerAsync: o segredo e lido e validado ao subir o app, nao no import.
  imports: [
    JwtModule.registerAsync({ useFactory: () => opcoesJwt() }),
    AuditoriaModule,
    LimiteTentativasModule,
  ],
  controllers: [AuthController],
  // Guards globais na ordem da lista: JWT (401) antes de papeis (403).
  providers: [
    AuthService,
    TetoHashService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PapeisGuard },
  ],
})
export class AuthModule {}
