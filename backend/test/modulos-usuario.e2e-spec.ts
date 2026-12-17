import { randomUUID } from 'node:crypto';
import { Controller, Get, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { QualquerAutenticado } from '../src/auth/papeis';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { type Modulo } from '../src/modulos/modulos.service';
import { RequerModulo } from '../src/modulos/requer-modulo';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { aadDaPendencia } from '../src/lembretes/pendencias/campos';
import { TRANSPORTE_EMAIL } from '../src/mensageria/transporte';
import { apagarEscritorios } from './acesso-owner';
import {
  cookiesSessao,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// Modulos por usuario (fatia 3b). Postgres real, papel praxis_rh_app (sujeito a RLS).
// Rotas de teste so aqui: uma por modulo, para provar a trava do guard sem depender do dominio.
@Controller('teste-modulos-usuario')
class TesteModulosUsuarioController {
  @QualquerAutenticado()
  @RequerModulo('FOLHA')
  @Get('folha')
  folha() {
    return { ok: true };
  }

  @QualquerAutenticado()
  @RequerModulo('PONTO')
  @Get('ponto')
  ponto() {
    return { ok: true };
  }

  @QualquerAutenticado()
  @RequerModulo('DP')
  @Get('dp')
  dp() {
    return { ok: true };
  }
}

@Module({ controllers: [TesteModulosUsuarioController] })
class TesteModulosUsuarioModule {}

const SEM_ENVIO = { enviar: () => Promise.resolve() };
const CONTRATADOS: Modulo[] = ['PESSOAS', 'FERIAS', 'PONTO', 'FOLHA'];
const escritorios: string[] = [];
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
type Corpo = {
  id?: string;
  message?: unknown;
  modulos?: unknown;
  folha?: unknown;
  obrigacoes?: unknown;
  custo?: unknown;
};

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email);
  expect(res.status).toBe(200);
  return {
    cookie: cookiesSessao(res),
    csrf: csrfDe(res),
  };
}

const comSessao = <T extends request.Test>(req: T, s: Sessao): T =>
  req
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', s.cookie)
    .set('x-csrf-token', s.csrf);

async function escritorioComContratados(modulos: Modulo[] = CONTRATADOS) {
  const id = await criarEscritorio(`Mod ${randomUUID().slice(0, 6)}`);
  escritorios.push(id);
  await tenant.run(id, async (tx) => {
    for (const modulo of modulos) {
      await tx.moduloEscritorio.create({
        data: { escritorioId: id, modulo, ativo: true },
      });
    }
  });
  return id;
}

async function usuario(
  escritorioId: string,
  papel: 'ADMIN' | 'ANALISTA',
  restritos: Modulo[] = [],
) {
  const dados = await criarUsuario(escritorioId, {
    nome: papel,
    email: `${randomUUID().slice(0, 10)}@modulos.test`,
    papel,
  });
  if (restritos.length > 0) {
    await tenant.run(escritorioId, (tx) =>
      tx.usuarioModulo.createMany({
        data: restritos.map((modulo) => ({
          usuarioId: dados.id,
          escritorioId,
          modulo,
        })),
      }),
    );
  }
  return { ...dados, sessao: await sessaoDe(dados.email) };
}

async function linhasDe(escritorioId: string, usuarioId: string) {
  return tenant.run(escritorioId, (tx) =>
    tx.usuarioModulo.findMany({
      where: { usuarioId },
      select: { modulo: true },
      orderBy: { modulo: 'asc' },
    }),
  );
}

beforeAll(async () => {
  const mod = await Test.createTestingModule({
    imports: [AppModule, TesteModulosUsuarioModule],
  })
    .overrideProvider(TRANSPORTE_EMAIL)
    .useValue(SEM_ENVIO)
    .compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
});

afterAll(async () => {
  await apagarEscritorios(escritorios);
  await app?.close();
  await prisma.$disconnect();
});

describe('trava por usuario no guard de modulo', () => {
  it('ANALISTA restrito a FOLHA: FOLHA passa, PONTO e DP negam com a mensagem fixa', async () => {
    const esc = await escritorioComContratados();
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const folha = await comSessao(
      request(app.getHttpServer()).get('/teste-modulos-usuario/folha'),
      ana.sessao,
    );
    expect(folha.status).toBe(200);
    for (const rota of ['ponto', 'dp']) {
      const res = await comSessao(
        request(app.getHttpServer()).get(`/teste-modulos-usuario/${rota}`),
        ana.sessao,
      );
      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        statusCode: 403,
        message: 'Modulo nao contratado',
      });
    }
  });

  it('ANALISTA sem linhas: ve todos os contratados (regra atual)', async () => {
    const esc = await escritorioComContratados();
    const ana = await usuario(esc, 'ANALISTA');
    const res = await comSessao(
      request(app.getHttpServer()).get('/teste-modulos-usuario/ponto'),
      ana.sessao,
    );
    expect(res.status).toBe(200);
  });

  it('ADMIN com linhas no banco continua vendo tudo contratado', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN', ['FOLHA']);
    const res = await comSessao(
      request(app.getHttpServer()).get('/teste-modulos-usuario/ponto'),
      adm.sessao,
    );
    expect(res.status).toBe(200);
  });

  it('desligar o modulo no escritorio tira o acesso do restrito na requisicao seguinte', async () => {
    const esc = await escritorioComContratados();
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    await tenant.run(esc, (tx) =>
      tx.moduloEscritorio.updateMany({
        where: { escritorioId: esc, modulo: 'FOLHA' },
        data: { ativo: false },
      }),
    );
    const res = await comSessao(
      request(app.getHttpServer()).get('/teste-modulos-usuario/folha'),
      ana.sessao,
    );
    expect(res.status).toBe(403);
  });
});

describe('/auth/eu e /inicio com modulos efetivos', () => {
  it('eu devolve so os modulos efetivos do restrito', async () => {
    const esc = await escritorioComContratados();
    const ana = await usuario(esc, 'ANALISTA', ['PESSOAS', 'PONTO']);
    const res = await comSessao(
      request(app.getHttpServer()).get('/auth/eu'),
      ana.sessao,
    );
    expect(res.status).toBe(200);
    expect((res.body as Corpo).modulos).toEqual(['PESSOAS', 'PONTO']);
  });

  it('eu devolve todos os contratados para o ADMIN, mesmo com linha no banco', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN', ['FOLHA']);
    const res = await comSessao(
      request(app.getHttpServer()).get('/auth/eu'),
      adm.sessao,
    );
    expect((res.body as Corpo).modulos).toEqual(CONTRATADOS);
  });

  it('inicio do analista sem FOLHA: folha, obrigacoes e custo vem null', async () => {
    const esc = await escritorioComContratados();
    const ana = await usuario(esc, 'ANALISTA', ['PESSOAS', 'PONTO']);
    const res = await comSessao(
      request(app.getHttpServer()).get('/inicio'),
      ana.sessao,
    );
    expect(res.status).toBe(200);
    expect((res.body as Corpo).folha).toBeNull();
    expect((res.body as Corpo).obrigacoes).toBeNull();
    expect((res.body as Corpo).custo).toBeNull();
  });
});

describe('PATCH e POST de modulos do usuario', () => {
  it('ADMIN troca o conjunto; o alvo ve o efeito sem novo login', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA');
    const troca = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: ['FOLHA', 'PONTO', 'FOLHA'] });
    expect(troca.status).toBe(400);
    const ok = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: ['PONTO', 'FOLHA'] });
    expect(ok.status).toBe(200);
    expect((ok.body as Corpo).modulos).toEqual(['PONTO', 'FOLHA']);
    const negado = await comSessao(
      request(app.getHttpServer()).get('/teste-modulos-usuario/dp'),
      ana.sessao,
    );
    expect(negado.status).toBe(403);
    const pontoOk = await comSessao(
      request(app.getHttpServer()).get('/teste-modulos-usuario/ponto'),
      ana.sessao,
    );
    expect(pontoOk.status).toBe(200);
  });

  it('[] remove a restricao e a resposta volta a null', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const res = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: [] });
    expect(res.status).toBe(200);
    expect((res.body as Corpo).modulos).toBeNull();
    expect(await linhasDe(esc, ana.id)).toEqual([]);
  });

  it('modulo nao contratado no escritorio: 409 e nada gravado', async () => {
    const esc = await escritorioComContratados(['PESSOAS', 'FERIAS', 'PONTO']);
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA', ['PONTO']);
    const res = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: ['FOLHA'] });
    expect(res.status).toBe(409);
    expect((res.body as Corpo).message).toBe('modulo nao contratado');
    expect(await linhasDe(esc, ana.id)).toEqual([{ modulo: 'PONTO' }]);
  });

  it('POST cria o analista com modulos; modulo invalido e null sao 400', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const base = {
      nome: 'Novo',
      email: `novo-${randomUUID().slice(0, 8)}@modulos.test`,
      papel: 'ANALISTA',
    };
    const invalido = await comSessao(
      request(app.getHttpServer()).post('/usuarios'),
      adm.sessao,
    ).send({ ...base, modulos: ['XPTO'] });
    expect(invalido.status).toBe(400);
    const nulo = await comSessao(
      request(app.getHttpServer()).post('/usuarios'),
      adm.sessao,
    ).send({ ...base, modulos: null });
    expect(nulo.status).toBe(400);
    const criado = await comSessao(
      request(app.getHttpServer()).post('/usuarios'),
      adm.sessao,
    ).send({ ...base, modulos: ['FOLHA'] });
    expect(criado.status).toBe(201);
    const lista = await comSessao(
      request(app.getHttpServer()).get('/usuarios'),
      adm.sessao,
    );
    const linha = (lista.body as { id: string; modulos: unknown }[]).find(
      (u) => u.id === (criado.body as Corpo).id,
    );
    expect(linha?.modulos).toEqual(['FOLHA']);
  });

  it('ANALISTA nao altera usuarios; ADMIN nao altera os proprios modulos; outro escritorio = 404', async () => {
    const esc = await escritorioComContratados();
    const outro = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA');
    const alheio = await usuario(outro, 'ANALISTA');
    const porAnalista = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      ana.sessao,
    ).send({ modulos: ['FOLHA'] });
    expect(porAnalista.status).toBe(403);
    const proprio = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${adm.id}`),
      adm.sessao,
    ).send({ modulos: ['FOLHA'] });
    expect(proprio.status).toBe(403);
    const naoEhDoEscritorio = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${alheio.id}`),
      adm.sessao,
    ).send({ modulos: ['FOLHA'] });
    expect(naoEhDoEscritorio.status).toBe(404);
  });

  it('a troca fica na auditoria (acao, sem dados de modulo no texto)', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA');
    await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: ['FOLHA'] });
    const trilha = await tenant.run(esc, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: esc, acao: 'ALTEROU_MODULOS_USUARIO' },
      }),
    );
    expect(trilha).toHaveLength(1);
    expect(trilha[0].alvo).toBe(`Usuario:${ana.id}`);
  });

  it('RLS: outro escritorio nao le nem grava a restricao do usuario', async () => {
    const esc = await escritorioComContratados();
    const outro = await escritorioComContratados();
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const lidas = await tenant.run(outro, (tx) =>
      tx.usuarioModulo.findMany({ where: { usuarioId: ana.id } }),
    );
    expect(lidas).toEqual([]);
    await expect(
      tenant.run(outro, (tx) =>
        tx.usuarioModulo.create({
          data: { usuarioId: ana.id, escritorioId: esc, modulo: 'DP' },
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('promover a ADMIN limpa a restricao; POST e PATCH rejeitam entradas ruins', () => {
  it('PATCH papel=ADMIN apaga as linhas; rebaixar depois = todos os modulos', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const promove = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ papel: 'ADMIN' });
    expect(promove.status).toBe(200);
    expect(await linhasDe(esc, ana.id)).toEqual([]);
    const rebaixa = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ papel: 'ANALISTA' });
    expect(rebaixa.status).toBe(200);
    expect((rebaixa.body as Corpo).modulos).toBeNull();
    const eu = await comSessao(
      request(app.getHttpServer()).get('/auth/eu'),
      ana.sessao,
    );
    expect((eu.body as Corpo).modulos).toEqual(CONTRATADOS);
  });

  it('PATCH papel=ADMIN com modulos no mesmo pedido tambem nao deixa linhas', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const res = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ papel: 'ADMIN', modulos: ['PONTO'] });
    expect(res.status).toBe(200);
    expect((res.body as Corpo).modulos).toBeNull();
    expect(await linhasDe(esc, ana.id)).toEqual([]);
  });

  it('PATCH com modulos null e 400 e nao apaga a restricao', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const res = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: null });
    expect(res.status).toBe(400);
    expect(await linhasDe(esc, ana.id)).toEqual([{ modulo: 'FOLHA' }]);
  });

  it('PATCH troca o conjunto inteiro; lista com modulo nao contratado nao deixa conjunto vazio', async () => {
    const esc = await escritorioComContratados(['PESSOAS', 'FERIAS', 'PONTO']);
    const adm = await usuario(esc, 'ADMIN');
    const ana = await usuario(esc, 'ANALISTA', ['PONTO', 'PESSOAS']);
    const ruim = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: ['FERIAS', 'FOLHA'] });
    expect(ruim.status).toBe(409);
    expect(await linhasDe(esc, ana.id)).toEqual([
      { modulo: 'PESSOAS' },
      { modulo: 'PONTO' },
    ]);
    const boa = await comSessao(
      request(app.getHttpServer()).patch(`/usuarios/${ana.id}`),
      adm.sessao,
    ).send({ modulos: ['FERIAS'] });
    expect(boa.status).toBe(200);
    expect(await linhasDe(esc, ana.id)).toEqual([{ modulo: 'FERIAS' }]);
  });

  it('POST: modulo nao contratado = 409 sem criar usuario; mais de 6 e duplicata = 400', async () => {
    const esc = await escritorioComContratados(['PESSOAS', 'FERIAS', 'PONTO']);
    const adm = await usuario(esc, 'ADMIN');
    const email = `novo-${randomUUID().slice(0, 8)}@modulos.test`;
    const base = { nome: 'Novo', email, papel: 'ANALISTA' };
    const naoContratado = await comSessao(
      request(app.getHttpServer()).post('/usuarios'),
      adm.sessao,
    ).send({ ...base, modulos: ['FOLHA'] });
    expect(naoContratado.status).toBe(409);
    expect(JSON.stringify(naoContratado.body)).not.toContain('FOLHA');
    const criados = await tenant.run(esc, (tx) =>
      tx.usuario.count({ where: { escritorioId: esc, email } }),
    );
    expect(criados).toBe(0);
    for (const modulos of [
      ['PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO', 'FOLHA', 'DP', 'PESSOAS'],
      ['PONTO', 'PONTO'],
    ]) {
      const res = await comSessao(
        request(app.getHttpServer()).post('/usuarios'),
        adm.sessao,
      ).send({ ...base, modulos });
      expect(res.status).toBe(400);
    }
  });

  it('POST de ADMIN com modulos: nada gravado e modulos null', async () => {
    const esc = await escritorioComContratados();
    const adm = await usuario(esc, 'ADMIN');
    const res = await comSessao(
      request(app.getHttpServer()).post('/usuarios'),
      adm.sessao,
    ).send({
      nome: 'Outro Admin',
      email: `adm-${randomUUID().slice(0, 8)}@modulos.test`,
      papel: 'ADMIN',
      modulos: ['FOLHA'],
    });
    expect(res.status).toBe(201);
    const id = (res.body as Corpo).id as string;
    expect(await linhasDe(esc, id)).toEqual([]);
  });
});

describe('RLS e grants estruturais de UsuarioModulo', () => {
  it('RLS ligado e forcado, com policy USING e WITH CHECK', async () => {
    const [tabela] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'UsuarioModulo'`;
    expect(tabela).toEqual({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });
    const politicas = await prisma.$queryRaw<
      { qual: string | null; with_check: string | null }[]
    >`SELECT qual, with_check FROM pg_policies WHERE tablename = 'UsuarioModulo'`;
    expect(politicas).toHaveLength(1);
    expect(politicas[0].qual).toContain('app.current_escritorio_id');
    expect(politicas[0].with_check).toContain('app.current_escritorio_id');
  });

  it('sem contexto de escritorio nao le linha alguma', async () => {
    const lidas = await prisma.usuarioModulo.findMany();
    expect(lidas).toEqual([]);
  });
});

describe('pendencias por modulo do usuario', () => {
  const ORIGENS = [
    'CAT_PRAZO',
    'ASO_VENCENDO',
    'FOLHA_TETO_HE',
    'DOCUMENTO_VENCENDO',
  ] as const;

  async function semear(
    esc: string,
    autorId: string,
    estado: 'SUGERIDA' | 'DISPENSADA',
  ) {
    const cripto = app.get(CriptografiaService);
    const ids: Record<string, string> = {};
    await tenant.run(esc, async (tx) => {
      for (const origem of ORIGENS) {
        const id = randomUUID();
        ids[origem] = id;
        await tx.pendenciaRegra.create({
          data: {
            id,
            escritorioId: esc,
            origem,
            chave: `${origem}:${id}`,
            titulo: cripto.cifrar(
              esc,
              `titulo ${origem}`,
              aadDaPendencia(id, esc),
            ),
            venceEm: new Date('2027-01-15T00:00:00Z'),
            estado,
            ...(estado === 'DISPENSADA'
              ? { decididoPorId: autorId, decididoEm: new Date() }
              : {}),
          },
        });
      }
    });
    return ids;
  }

  const origensDe = (body: unknown) =>
    (body as { itens: { origem: string }[] }).itens.map((i) => i.origem).sort();

  it('restrito a FOLHA ve so pendencia de FOLHA (nada de DP, CAT, ASO); sem restricao e ADMIN veem todas', async () => {
    const esc = await escritorioComContratados([...CONTRATADOS, 'DP']);
    // ADMIN com linha no banco: a restricao nunca vale para ADMIN.
    const adm = await usuario(esc, 'ADMIN', ['FOLHA']);
    const restrito = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const livre = await usuario(esc, 'ANALISTA');
    await semear(esc, adm.id, 'DISPENSADA');
    const listar = (s: Sessao) =>
      comSessao(
        request(app.getHttpServer()).get(
          '/lembretes/sugeridos?estado=DISPENSADA',
        ),
        s,
      );
    const doRestrito = await listar(restrito.sessao);
    expect(doRestrito.status).toBe(200);
    expect(origensDe(doRestrito.body)).toEqual(['FOLHA_TETO_HE']);
    expect((doRestrito.body as { total: number }).total).toBe(1);
    expect(JSON.stringify(doRestrito.body)).not.toContain('CAT_PRAZO');
    const todas = [...ORIGENS].sort();
    expect(origensDe((await listar(livre.sessao)).body)).toEqual(todas);
    expect(origensDe((await listar(adm.sessao)).body)).toEqual(todas);
  });

  it('restrito nao aceita nem dispensa pendencia de modulo que nao tem: 404 e nada muda', async () => {
    const esc = await escritorioComContratados([...CONTRATADOS, 'DP']);
    const adm = await usuario(esc, 'ADMIN');
    const restrito = await usuario(esc, 'ANALISTA', ['FOLHA']);
    const ids = await semear(esc, adm.id, 'SUGERIDA');
    for (const acao of ['aceitar', 'dispensar']) {
      const res = await comSessao(
        request(app.getHttpServer()).post(
          `/lembretes/sugeridos/${ids.CAT_PRAZO}/${acao}`,
        ),
        restrito.sessao,
      );
      expect(res.status).toBe(404);
    }
    const estado = await tenant.run(esc, (tx) =>
      tx.pendenciaRegra.findMany({
        where: { escritorioId: esc, id: ids.CAT_PRAZO },
        select: { estado: true },
      }),
    );
    expect(estado).toEqual([{ estado: 'SUGERIDA' }]);
    const permitida = await comSessao(
      request(app.getHttpServer()).post(
        `/lembretes/sugeridos/${ids.FOLHA_TETO_HE}/dispensar`,
      ),
      restrito.sessao,
    );
    expect(permitida.status).toBe(200);
  });
});
