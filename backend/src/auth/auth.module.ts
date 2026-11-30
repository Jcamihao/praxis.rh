import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { LimiteTentativasModule } from '../limite-tentativas/limite-tentativas.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CsrfGuard } from './csrf.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { opcoesJwt } from './jwt.config';
import { PapeisGuard } from './papeis';
import { SessaoService } from './sessao.service';
import { TetoHashService } from './teto-hash';

@Module({
  // registerAsync: o segredo e lido e validado ao subir o app, nao no import.
  imports: [
    JwtModule.registerAsync({ useFactory: () => opcoesJwt() }),
    AuditoriaModule,
    LimiteTentativasModule,
  ],
  controllers: [AuthController],
  // Guards globais na ordem da lista: CSRF/Origin (403) antes do JWT (401), JWT antes de papeis (403).
  providers: [
    AuthService,
    SessaoService,
    TetoHashService,
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PapeisGuard },
  ],
})
export class AuthModule {}
