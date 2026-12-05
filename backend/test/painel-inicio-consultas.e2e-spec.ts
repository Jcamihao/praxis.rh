import { hojeEmSaoPaulo } from '../src/comum/datas';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { ModulosService } from '../src/modulos/modulos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';
import {
  cookiesSessao,
  criarEscritorio,
  criarUsuario,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
  type UsuarioTeste,
} from './auth-fixtures';

// Sem N+1: o numero de consultas de /pessoas/painel e /inicio NAO cresce com o numero de vinculos.
// Conta as consultas do Prisma com uma extensao de query no lugar do PrismaService (so neste arquivo).
const sufixo = randomUUID().slice(0, 8);
const modulos = new ModulosService(new AuditoriaService());

let contando = false;
let consultas = 0;
const base = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
const contador = base.$extends({
  query: {
    async $allOperations({ args, query }) {
      if (contando) consultas += 1;
      // Prisma tipa query como any aqui; o retorno e repassado sem mudar.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-return
      return query(args);
    },
  },
});

let app: NestExpressApplication;
let escritorio: string;
let admin: UsuarioTeste;
let cookie: string;
let vinculosCriados = 0;
let empresa: string;

async function medir(caminho: string): Promise<number> {
  contando = true;
  consultas = 0;
  try {
    await request(app.getHttpServer())
      .get(caminho)
      .set('Cookie', cookie)
      .set('Origin', ORIGEM_TESTE)
      .expect(200);
  } finally {
    contando = false;
  }
  return consultas;
}

// Cria mais vinculos ativos (pessoa com nome cifrado pelo service, como na rota).
async function acrescentar(quantos: number) {
  const pessoas = app.get(PessoasService);
  const tenantApp = app.get(TenantPrismaService);
  for (let i = 0; i < quantos; i += 1) {
    const pessoaId = (
      await pessoas.criar(escritorio, admin.id, `Pessoa ${vinculosCriados + i}`)
    ).id;
    const vinculoId = randomUUID();
    // Cada vinculo ganha uma marcacao de hoje (vira chegada no inicio) e um pedido de ferias (PEDIDA),
    // para o inicio ter linhas a nomear: sem isso um N+1 nos nomes nao apareceria na contagem.
    await tenantApp.run(escritorio, async (tx) => {
      await tx.vinculo.create({
        data: {
          id: vinculoId,
          escritorioId: escritorio,
          pessoaId,
          empresaClienteId: empresa,
          cargo: 'Teste',
          dataAdmissao: new Date('2024-01-02T00:00:00Z'),
          criadoPorId: admin.id,
        },
      });
      await tx.marcacaoPonto.create({
        data: {
          escritorioId: escritorio,
          vinculoId,
          dia: new Date(`${hojeEmSaoPaulo()}T00:00:00Z`),
          entrada: 480,
          origem: 'MANUAL',
          criadoPorId: admin.id,
        },
      });
      await tx.ausencia.create({
        data: {
          escritorioId: escritorio,
          vinculoId,
          tipo: 'FERIAS',
          inicio: new Date('2027-03-01T00:00:00Z'),
          fim: new Date('2027-03-05T00:00:00Z'),
          situacao: 'PEDIDA',
          origem: 'PEDIDO',
          criadoPorId: admin.id,
        },
      });
    });
  }
  vinculosCriados += quantos;
}

beforeAll(async () => {
  escritorio = await criarEscritorio(`CONS-${sufixo}`);
  admin = await criarUsuario(escritorio, {
    nome: 'Adm',
    email: `adm-cons-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  for (const modulo of ['PESSOAS', 'FERIAS', 'PONTO'] as const) {
    await tenant.run(
      escritorio,
      (tx) =>
        modulos.ligar(
          tx,
          { escritorioId: escritorio, usuarioId: admin.id },
          modulo,
        ),
      { usuarioId: admin.id },
    );
  }
  empresa = randomUUID();
  await tenant.run(escritorio, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresa,
        escritorioId: escritorio,
        nome: 'Empresa Teste',
        cnpj: '11222333000181',
      },
    }),
  );
  const mod = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(contador)
    .compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
  const res = await login(app, `adm-cons-${sufixo}@escritorio.com`).expect(200);
  cookie = cookiesSessao(res);
  await acrescentar(3);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([escritorio]);
  await prisma.$disconnect();
  await base.$disconnect();
});

describe('consultas constantes com o numero de vinculos', () => {
  it('GET /pessoas/painel: mesmo numero de consultas com 3 e com 33 vinculos', async () => {
    const com3 = await medir('/pessoas/painel');
    await acrescentar(30);
    const com33 = await medir('/pessoas/painel');
    expect(com3).toBeGreaterThan(0);
    expect(com33).toBe(com3);
  });

  it('GET /inicio: mesmo numero de consultas com 33 e com 36 vinculos', async () => {
    const com33 = await medir('/inicio');
    await acrescentar(3);
    const com36 = await medir('/inicio');
    expect(com33).toBeGreaterThan(0);
    expect(com36).toBe(com33);
  });
});
