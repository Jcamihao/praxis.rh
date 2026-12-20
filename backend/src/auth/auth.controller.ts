import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { SituacaoAcessoService } from '../cobranca/situacao-acesso.service';
import { Bytes } from '../comum/validacao';
import {
  ipDaRequisicao,
  LimiteLoginGuard,
} from '../limite-tentativas/limite-tentativas.guard';
import { AuthService } from './auth.service';
import {
  COOKIE_REFRESH,
  definirCookies,
  limparCookies,
  lerCookie,
} from './cookies';
import { OrigemApenas } from './csrf.guard';
import {
  Publica,
  UsuarioAtual,
  type UsuarioAutenticado,
} from './jwt-auth.guard';
import { SessaoService } from './sessao.service';
import { TetoHash } from './teto-hash';
import { QualquerAutenticado } from './papeis';

class LoginDto {
  @IsString()
  @MaxLength(254)
  email!: string;

  // So o formato (1..72 bytes): login nao aplica politica de senha.
  @Bytes(1, 72)
  senha!: string;
}

// Respostas de sessao nunca ficam em cache. Os tokens vao so em cookie, nunca no corpo.
const semCache = (res: Response) => res.setHeader('Cache-Control', 'no-store');

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessao: SessaoService,
    private readonly situacao: SituacaoAcessoService,
  ) {}

  @Publica()
  @OrigemApenas()
  @UseGuards(LimiteLoginGuard)
  @TetoHash()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { usuario, tokens } = await this.auth.login(
      dto.email,
      dto.senha,
      ipDaRequisicao(req),
    );
    semCache(res);
    definirCookies(res, tokens);
    return { usuario };
  }

  // Renovacao: so o cookie de refresh (o de acesso pode ter vencido). 204 com cookies novos ou 401.
  @Publica()
  @OrigemApenas()
  @Post('renovar')
  @HttpCode(204)
  async renovar(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const refresh = lerCookie(req.headers.cookie, COOKIE_REFRESH) ?? '';
    const tokens = await this.sessao.renovar(refresh);
    if (!tokens) throw new UnauthorizedException();
    semCache(res);
    definirCookies(res, tokens);
  }

  @QualquerAutenticado()
  @Post('sair')
  @HttpCode(204)
  async sair(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessao.sair(usuario, { id: usuario.sessaoId });
    semCache(res);
    limparCookies(res);
  }

  @QualquerAutenticado()
  @Post('sair-de-todos')
  @HttpCode(204)
  async sairDeTodos(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessao.sairDeTodos(usuario, { id: usuario.sessaoId });
    semCache(res);
    limparCookies(res);
  }

  @QualquerAutenticado()
  @Get('eu')
  async eu(@UsuarioAtual() usuario: UsuarioAutenticado) {
    const perfil = await this.auth.eu(usuario);
    if (perfil === null) return perfil;
    const acesso = await this.situacao.acessoDo(usuario.escritorioId);
    return {
      ...perfil,
      acesso: {
        situacao: acesso.acesso,
        diasDeAtraso: acesso.diasDeAtraso,
        urlPagamento: acesso.urlPagamento,
      },
    };
  }
}
