import { randomBytes } from 'node:crypto';
import {
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcrypt';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EMAIL_FORMATO, normalizarEmail } from '../comum/validacao';
import {
  chaveEmail,
  chaveIp,
  LimiteTentativasService,
} from '../limite-tentativas/limite-tentativas.guard';
import { ModulosService } from '../modulos/modulos.service';
import { exigirTesteAtivo } from '../teste/exigir-teste-ativo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { SessaoService } from './sessao.service';
import type { UsuarioAutenticado } from './jwt-auth.guard';

// Custo fixo em codigo (nao vem de env). Usado no hash falso do login.
export const CUSTO_BCRYPT = 12;

// Erro de credencial: UM so, para e-mail inexistente, senha errada e usuario inativo.
const credencialInvalida = () =>
  new UnauthorizedException({
    statusCode: 401,
    message: 'Credenciais invalidas',
  });

@Injectable()
export class AuthService implements OnModuleInit {
  private hashFalso = '';

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly sessao: SessaoService,
    private readonly auditoria: AuditoriaService,
    private readonly limite: LimiteTentativasService,
    private readonly modulos: ModulosService,
  ) {}

  // Hash falso com o MESMO custo: e-mail inexistente gasta o mesmo bcrypt que o real.
  async onModuleInit() {
    this.hashFalso = await bcrypt.hash(
      randomBytes(16).toString('hex'),
      CUSTO_BCRYPT,
    );
  }

  async login(emailBruto: string, senha: string, ip: string) {
    const email = normalizarEmail(emailBruto);
    // E-mail mal formado nao chega ao banco; cai no mesmo caminho de credencial errada.
    const usuario = EMAIL_FORMATO.test(email)
      ? await this.tenant.runLogin(email, (tx) =>
          tx.usuario.findUnique({
            where: { email },
            select: {
              id: true,
              escritorioId: true,
              nome: true,
              email: true,
              senhaHash: true,
              papel: true,
              ativo: true,
            },
          }),
        )
      : null;
    // compare SEMPRE roda (sem atalho quando o e-mail nao existe).
    const ok = await bcrypt.compare(
      senha,
      usuario?.senhaHash ?? this.hashFalso,
    );
    if (!usuario || !usuario.ativo || !ok) {
      // Uma falha, qualquer dos tres motivos: conta no e-mail e no IP.
      this.limite.registrarFalha([chaveEmail(email), chaveIp(ip)]);
      throw credencialInvalida();
    }
    // Login cria a familia de sessao e o LOGIN na auditoria, na mesma transacao.
    const tokens = await this.tenant.run(
      usuario.escritorioId,
      async (tx) => {
        await exigirTesteAtivo(tx, usuario.escritorioId);
        const t = await this.sessao.criar(tx, {
          escritorioId: usuario.escritorioId,
          usuarioId: usuario.id,
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId: usuario.escritorioId, usuarioId: usuario.id },
          'LOGIN',
          'Usuario',
          usuario.id,
        );
        return t;
      },
      { usuarioId: usuario.id },
    );
    return {
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email,
        papel: usuario.papel,
      },
      tokens,
    };
  }

  // Dados do usuario logado (GET /auth/eu), sob o escritorio do token.
  async eu({ usuarioId, escritorioId }: UsuarioAutenticado) {
    const perfil = await this.tenant.run(
      escritorioId,
      async (tx) => {
        const usuario = await tx.usuario.findFirst({
          where: { id: usuarioId, escritorioId },
          select: {
            id: true,
            nome: true,
            email: true,
            papel: true,
            escritorio: { select: { id: true, nome: true, testeAte: true } },
          },
        });
        if (!usuario) return null;
        const { escritorio, ...dados } = usuario;
        // Modulos efetivos do usuario (contratados do escritorio e restricao do usuario), para o menu.
        const modulos = await this.modulos.ativosDoUsuario(tx, {
          escritorioId,
          usuarioId: usuario.id,
          papel: usuario.papel,
        });
        return {
          ...dados,
          escritorio: { id: escritorio.id, nome: escritorio.nome },
          modulos,
          testeAte: escritorio.testeAte?.toISOString() ?? null,
        };
      },
      { usuarioId },
    );
    if (!perfil) throw credencialInvalida();
    return perfil;
  }
}
