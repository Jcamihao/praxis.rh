import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { aadDaEspecie } from '../src/ferias/campos';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  ORIGEM_TESTE,
  cookiesSessao,
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  prisma,
  tenant,
} from './auth-fixtures';

type AtorTeste = { escritorioId: string; usuarioId: string; email: string };
type Sessao = { cookie: string; csrf: string };
type Visao = {
  periodo: { de: string; ate: string };
  snapshot: { minutosNoturnos: number; vinculoId: string };
  parametros: {
    noturnoDas: string;
    noturnoAte: string;
    horaNoturnaMinutos: number;
    tetoHeMensalMinutos: number | null;
  };
};

const modulos = new ModulosService(new AuditoriaService());
const caminhoCompetencias = '/folha/competencias';
let app: NestExpressApplication;
let ator: AtorTeste;
let outro: AtorTeste;
let sessao: Sessao;
let sessaoOutro: Sessao;
let empresaClienteId: string;
let vinculoId: string;
let vinculoComLicencaId: string;
let vinculoComMestreId: string;
let licencaId: string;
const escritorios: string[] = [];

async function criarAtor(): Promise<AtorTeste> {
  const escritorioId = await criarEscritorio('Visao folha');
  escritorios.push(escritorioId);
  const email = `visao-${escritorioId}@teste.com`;
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Usuario de visao',
    email,
    papel: 'ADMIN',
  });
  const criado = { escritorioId, usuarioId: usuario.id, email };
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, criado, 'PESSOAS');
      await modulos.ligar(tx, criado, 'FOLHA');
    },
    { usuarioId: criado.usuarioId },
  );
  return criado;
}

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function visaoDe(
  vinculo: string,
  query: Record<string, string | number>,
  s: Sessao | null = sessao,
) {
  const req = request(app.getHttpServer())
    .get(`/ponto/${vinculo}/visao-folha`)
    .query(query);
  return s ? req.set('Cookie', s.cookie) : req;
}

function enviar(url: string, s: Sessao, corpo = {}) {
  return request(app.getHttpServer())
    .post(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', s.cookie)
    .set('x-csrf-token', s.csrf)
    .send(corpo);
}

async function contarConsolidacoes(escritorioId: string): Promise<number> {
  return tenant.run(escritorioId, (tx) =>
    tx.consolidacaoVinculo.count({ where: { escritorioId } }),
  );
}

async function contarLeituras(vinculo: string): Promise<number> {
  return tenant.run(ator.escritorioId, (tx) =>
    tx.auditoria.count({
      where: {
        escritorioId: ator.escritorioId,
        acao: 'LEU',
        alvo: `ConsolidacaoVinculo:${vinculo}`,
      },
    }),
  );
}

async function gravarDadosConsolidados(
  competenciaId: string,
  vinculo: string,
  dados: Record<string, unknown>,
) {
  await tenant.run(
    ator.escritorioId,
    async (tx) => {
      const atual = await tx.consolidacaoVinculo.findUniqueOrThrow({
        where: {
          competenciaId_vinculoId: { competenciaId, vinculoId: vinculo },
        },
      });
      await tx.consolidacaoVinculo.update({
        where: { id: atual.id },
        data: { dados: { ...(atual.dados as object), ...dados } },
      });
    },
    { usuarioId: ator.usuarioId },
  );
}

async function lerDadosConsolidados(
  competenciaId: string,
  vinculo: string,
): Promise<Record<string, unknown>> {
  return tenant.run(ator.escritorioId, async (tx) => {
    const linha = await tx.consolidacaoVinculo.findUniqueOrThrow({
      where: { competenciaId_vinculoId: { competenciaId, vinculoId: vinculo } },
    });
    return linha.dados as Record<string, unknown>;
  });
}

beforeAll(async () => {
  ator = await criarAtor();
  outro = await criarAtor();
  await tenant.run(
    ator.escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PONTO');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: ator.escritorioId,
          nome: 'Empresa',
          cnpj: '11222333000182',
        },
      });
      empresaClienteId = empresa.id;
      const criarVinculo = async (nome: string) => {
        const pessoa = await tx.pessoa.create({
          data: { escritorioId: ator.escritorioId, nome },
        });
        return tx.vinculo.create({
          data: {
            escritorioId: ator.escritorioId,
            empresaClienteId,
            pessoaId: pessoa.id,
            cargo: 'Analista',
            dataAdmissao: new Date('2026-02-01T00:00:00Z'),
            criadoPorId: ator.usuarioId,
          },
        });
      };
      const marcar = (vinculo: string) =>
        tx.marcacaoPonto.create({
          data: {
            escritorioId: ator.escritorioId,
            vinculoId: vinculo,
            dia: new Date('2026-03-10T00:00:00Z'),
            entrada: 1320,
            saida: 1439,
            origem: 'MANUAL',
            criadoPorId: ator.usuarioId,
          },
        });

      vinculoId = (await criarVinculo('Pessoa A')).id;
      await marcar(vinculoId);

      vinculoComLicencaId = (await criarVinculo('Pessoa B')).id;
      await marcar(vinculoComLicencaId);
      licencaId = randomUUID();
      await tx.ausencia.create({
        data: {
          id: licencaId,
          escritorioId: ator.escritorioId,
          vinculoId: vinculoComLicencaId,
          tipo: 'LICENCA',
          inicio: new Date('2026-03-02T00:00:00Z'),
          fim: new Date('2026-03-05T00:00:00Z'),
          situacao: 'REGISTRADA',
          criadoPorId: ator.usuarioId,
          especie: new CriptografiaService().cifrar(
            ator.escritorioId,
            'AUXILIO_DOENCA',
            aadDaEspecie(licencaId, ator.escritorioId),
          ),
        },
      });

      vinculoComMestreId = (await criarVinculo('Pessoa C')).id;
      await marcar(vinculoComMestreId);
      await tx.mestreFolha.create({
        data: {
          escritorioId: ator.escritorioId,
          vinculoId: vinculoComMestreId,
          cbo: '2512',
          noturnoDas: '21:00',
          noturnoAte: '06:00',
          horaNoturnaMinutos: 52,
          tetoHeMensalMinutos: 600,
          criadoPorId: ator.usuarioId,
        },
      });
    },
    { usuarioId: ator.usuarioId },
  );
  app = await criarApp();
  sessao = await entrar(ator.email);
  sessaoOutro = await entrar(outro.email);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('calcula o mes do ponto como a folha ve, sem gravar e com uma leitura auditada', async () => {
  const antes = await contarConsolidacoes(ator.escritorioId);
  const leiturasAntes = await contarLeituras(vinculoId);
  const res = await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(200);
  expect(res.headers['cache-control']).toBe('no-store');
  const corpo = res.body as Visao;
  expect(corpo.periodo).toEqual({ de: '2026-03-01', ate: '2026-03-31' });
  expect(corpo.snapshot.vinculoId).toBe(vinculoId);
  expect(corpo.snapshot.minutosNoturnos).toBeGreaterThan(0);
  expect(await contarConsolidacoes(ator.escritorioId)).toBe(antes);
  expect(await contarLeituras(vinculoId)).toBe(leiturasAntes + 1);
});

it('sem mestre devolve os parametros padrao e teto nulo', async () => {
  const res = await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(200);
  expect((res.body as Visao).parametros).toEqual({
    noturnoDas: '22:00',
    noturnoAte: '05:00',
    horaNoturnaMinutos: 53,
    tetoHeMensalMinutos: null,
  });
});

it('com mestre devolve os parametros do mestre', async () => {
  const res = await visaoDe(vinculoComMestreId, { ano: 2026, mes: 3 }).expect(
    200,
  );
  expect((res.body as Visao).parametros).toEqual({
    noturnoDas: '21:00',
    noturnoAte: '06:00',
    horaNoturnaMinutos: 52,
    tetoHeMensalMinutos: 600,
  });
});

it('pedir um vinculo nao decifra nem audita a licenca de outro vinculo', async () => {
  const decifrar = jest.spyOn(app.get(CriptografiaService), 'decifrar');
  try {
    await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(200);
    const aadDaLicenca = aadDaEspecie(licencaId, ator.escritorioId);
    expect(decifrar.mock.calls.map((c) => c[2])).not.toContain(aadDaLicenca);

    await visaoDe(vinculoComLicencaId, { ano: 2026, mes: 3 }).expect(200);
    expect(decifrar.mock.calls.map((c) => c[2])).toContain(aadDaLicenca);
  } finally {
    decifrar.mockRestore();
  }
  expect(await contarLeituras(vinculoComLicencaId)).toBe(1);
});

it('competencia CONSOLIDADA: calcula na hora e nao le nem altera o snapshot gravado', async () => {
  const abertaRes = await enviar(caminhoCompetencias, sessao, {
    empresaClienteId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  const competenciaId = (abertaRes.body as { id: string }).id;
  await enviar(
    `${caminhoCompetencias}/${competenciaId}/consolidar`,
    sessao,
  ).expect(201);
  const calculado = (
    await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(200)
  ).body as Visao;

  await gravarDadosConsolidados(competenciaId, vinculoId, {
    minutosNoturnos: 9999,
  });
  const depois = (await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(200))
    .body as Visao;
  expect(depois.snapshot.minutosNoturnos).toBe(
    calculado.snapshot.minutosNoturnos,
  );
  expect(depois.snapshot.minutosNoturnos).not.toBe(9999);
  expect(await lerDadosConsolidados(competenciaId, vinculoId)).toMatchObject({
    minutosNoturnos: 9999,
  });
});

it('competencia FECHADA: calcula na hora e nao altera o snapshot gravado', async () => {
  const competencia = await tenant.run(
    ator.escritorioId,
    (tx) =>
      tx.competenciaFolha.findFirstOrThrow({
        where: { escritorioId: ator.escritorioId, ano: 2026, mes: 3 },
      }),
    { usuarioId: ator.usuarioId },
  );
  await tenant.run(
    ator.escritorioId,
    (tx) =>
      tx.competenciaFolha.update({
        where: { id: competencia.id },
        data: { estado: 'FECHADA', fechadaEm: new Date() },
      }),
    { usuarioId: ator.usuarioId },
  );
  const res = await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(200);
  expect((res.body as Visao).snapshot.minutosNoturnos).not.toBe(9999);
  expect(await lerDadosConsolidados(competencia.id, vinculoId)).toMatchObject({
    minutosNoturnos: 9999,
  });
});

it('vinculo fora da janela do mes devolve 404', async () => {
  await visaoDe(vinculoId, { ano: 2026, mes: 1 }).expect(404);
});

it('sem FOLHA ligada devolve 404', async () => {
  await tenant.run(
    ator.escritorioId,
    (tx) => modulos.desligar(tx, ator, 'FOLHA'),
    { usuarioId: ator.usuarioId },
  );
  try {
    await visaoDe(vinculoId, { ano: 2026, mes: 3 }).expect(404);
  } finally {
    await tenant.run(
      ator.escritorioId,
      (tx) => modulos.ligar(tx, ator, 'FOLHA'),
      { usuarioId: ator.usuarioId },
    );
  }
});

it('vinculo de outro escritorio devolve 404', async () => {
  await visaoDe(vinculoId, { ano: 2026, mes: 3 }, sessaoOutro).expect(404);
});

it('ano, mes ou id invalidos devolvem 400', async () => {
  await visaoDe(vinculoId, { ano: 2026, mes: 13 }).expect(400);
  await visaoDe(vinculoId, { ano: 2026, mes: 0 }).expect(400);
  await visaoDe(vinculoId, { ano: 99999, mes: 3 }).expect(400);
  await visaoDe(vinculoId, { ano: 'abc', mes: 3 }).expect(400);
  await request(app.getHttpServer())
    .get('/ponto/nao-e-uuid/visao-folha')
    .query({ ano: 2026, mes: 3 })
    .set('Cookie', sessao.cookie)
    .expect(400);
});

it('sem token devolve 401', async () => {
  await visaoDe(vinculoId, { ano: 2026, mes: 3 }, null).expect(401);
});
