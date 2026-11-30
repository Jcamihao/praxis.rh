import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { Bytes } from '../comum/validacao';
import {
  ipDaRequisicao,
  LimiteLoginGuard,
} from '../limite-tentativas/limite-tentativas.guard';
import { AuthService } from './auth.service';
import {
  COOKIE_ACESSO,
  Publica,
  UsuarioAtual,
  type UsuarioAutenticado,
} from './jwt-auth.guard';
import { ACESSO_SEGUNDOS } from './jwt.config';
import { TetoHash } from './teto-hash';

class LoginDto {
  @IsString()
  @MaxLength(254)
  email!: string;

  // So o formato (1..72 bytes): login nao aplica politica de senha.
  @Bytes(1, 72)
  senha!: string;
}

// Cookie de acesso: httpOnly, SameSite=Strict, Secure em producao, 15 min. Le o ambiente na
// hora (sem cache), para o teste e o deploy valerem sem reiniciar.
export function opcoesCookieAcesso(env: NodeJS.ProcessEnv = process.env) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: ACESSO_SEGUNDOS * 1000,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publica()
  @UseGuards(LimiteLoginGuard)
  @TetoHash()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { usuario, acesso } = await this.auth.login(
      dto.email,
      dto.senha,
      ipDaRequisicao(req),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.cookie(COOKIE_ACESSO, acesso, opcoesCookieAcesso());
    return { usuario };
  }

  @Get('eu')
  eu(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.auth.eu(usuario);
  }
}
