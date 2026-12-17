import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Module, Controller, Get } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { RELOGIO } from '../src/pessoas/relogio';
import { AppModule } from '../src/app.module';
import { Papeis, QualquerAutenticado } from '../src/auth/papeis';
import {
  UsuarioAtual,
  type UsuarioAutenticado,
} from '../src/auth/jwt-auth.guard';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  TRANSPORTE_EMAIL,
  type TransporteEmail,
} from '../src/mensageria/transporte';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';

export const SENHA_TESTE = 'senha-de-teste-e2e-1';

export const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
export const tenant = new TenantPrismaService(
  prisma as unknown as PrismaService,
);

// Rotas de teste (so para o e2e): uma so de ADMIN, uma para qualquer autenticado.
@Controller('teste')
class TesteController {
  @Papeis('ADMIN')
  @Get('so-admin')
  soAdmin() {
    return { ok: true };
  }

  @QualquerAutenticado()
  @Get('qualquer')
  qualquer(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return { ok: true, papel: usuario.papel };
  }
}

@Module({ controllers: [TesteController] })
class TesteModule {}

// App com o AppModule real (guards globais, JWT, limites) e as rotas de teste.
export async function criarApp(
  relogio?: () => Date,
  transporte?: TransporteEmail,
): Promise<NestExpressApplication> {
  const construtor = Test.createTestingModule({
    imports: [AppModule, TesteModule],
  });
  if (relogio) construtor.overrideProvider(RELOGIO).useValue(relogio);
  if (transporte) {
    construtor.overrideProvider(TRANSPORTE_EMAIL).useValue(transporte);
  }
  const mod = await construtor.compile();
  const app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
  return app;
}

export async function criarEscritorio(nome: string): Promise<string> {
  const id = randomUUID();
  await tenant.run(id, (tx) => tx.escritorio.create({ data: { id, nome } }));
  return id;
}

export type UsuarioTeste = {
  id: string;
  nome: string;
  email: string;
  papel: 'ADMIN' | 'ANALISTA';
};

export async function criarUsuario(
  escritorioId: string,
  dados: {
    nome: string;
    email: string;
    papel?: 'ADMIN' | 'ANALISTA';
    ativo?: boolean;
  },
): Promise<UsuarioTeste> {
  const id = randomUUID();
  // Custo baixo so no teste: o compare aceita qualquer custo.
  const senhaHash = await bcrypt.hash(SENHA_TESTE, 4);
  const papel = dados.papel ?? 'ANALISTA';
  await tenant.run(escritorioId, (tx) =>
    tx.usuario.create({
      data: {
        id,
        escritorioId,
        nome: dados.nome,
        email: dados.email,
        senhaHash,
        papel,
        ativo: dados.ativo ?? true,
      },
    }),
  );
  return { id, nome: dados.nome, email: dados.email, papel };
}

// Origin permitida nos testes (ver permite-segredo-de-teste.ts). Toda requisicao de teste manda.
export const ORIGEM_TESTE = process.env.PRAXIS_RH_ORIGENS!;

export const login = (
  app: NestExpressApplication,
  email: string,
  senha = SENHA_TESTE,
) =>
  request(app.getHttpServer())
    .post('/auth/login')
    .set('Origin', ORIGEM_TESTE)
    .send({ email, senha });

// Valor de um cookie da resposta, no formato `nome=valor` (pronto para o cabecalho Cookie).
export function cookieDe(
  res: { headers: Record<string, unknown> },
  nome = 'praxis_rh_acesso',
): string {
  const linhas = (res.headers['set-cookie'] ?? []) as string[];
  const achado = linhas.find((c) => c.startsWith(`${nome}=`));
  if (!achado) throw new Error(`cookie ${nome} ausente`);
  return achado.split(';')[0];
}

// Os tres cookies de sessao de uma resposta, juntos no cabecalho Cookie (sem os de limpeza).
export function cookiesSessao(res: {
  headers: Record<string, unknown>;
}): string {
  return ['praxis_rh_acesso', 'praxis_rh_refresh', 'praxis_rh_csrf']
    .map((n) => cookieDe(res, n))
    .join('; ');
}

// Valor do csrf (cookie legivel): o que o front manda no header x-csrf-token.
export function csrfDe(res: { headers: Record<string, unknown> }): string {
  return cookieDe(res, 'praxis_rh_csrf').split('=')[1];
}
