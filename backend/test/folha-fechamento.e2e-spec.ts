import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ModulosService } from '../src/modulos/modulos.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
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

type Sessao = { cookie: string; csrf: string };
type Lista = { competenciaId: string; estado: string; linhas: object[] };

const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha/competencias';
const MOTIVO = 'verba lancada com competência errada';
let app: NestExpressApplication;
let escritorioId: string;
let escritorios: string[];
let admin: Sessao;
let adminOutro: Sessao;
let empresaClienteId: string;
let vinculoId: string;
let competenciaId: string;
let competenciaAbertaId: string;
let consolidacaoId: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'patch',
  url: string,
  sessao: Sessao,
  corpo = {},
) {
  return request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

function ler(url: string, sessao: Sessao) {
  return request(app.getHttpServer())
    .get(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
}

function mensagem(res: request.Response): string {
  return (res.body as { message?: string }).message ?? '';
}

async function acoes(alvo: string): Promise<string[]> {
  return tenant.run(escritorioId, (tx) =>
    tx.auditoria
      .findMany({ where: { alvo }, orderBy: { em: 'asc' } })
      .then((linhas) => linhas.map((l) => l.acao)),
  );
}

beforeAll(async () => {
  const emailAdmin = `fechamento-${randomUUID()}@teste.com`;
  const emailOutro = `fechamento-outro-${randomUUID()}@teste.com`;
  escritorioId = await criarEscritorio('Fechamento');
  const outroId = await criarEscritorio('Fechamento B');
  escritorios = [escritorioId, outroId];
  const ator = {
    escritorioId,
    usuarioId: (
      await criarUsuario(escritorioId, {
        nome: 'Admin Fechamento',
        email: emailAdmin,
        papel: 'ADMIN',
      })
    ).id,
  };
  await criarUsuario(outroId, {
    nome: 'Admin B',
    email: emailOutro,
    papel: 'ADMIN',
  });
  const atorB = {
    escritorioId: outroId,
    usuarioId: (
      await criarUsuario(outroId, {
        nome: 'Analista B',
        email: `fechamento-b2-${randomUUID()}@teste.com`,
        papel: 'ADMIN',
      })
    ).id,
  };
  await tenant.run(
    outroId,
    async (tx) => {
      await modulos.ligar(tx, atorB, 'PESSOAS');
      await modulos.ligar(tx, atorB, 'PONTO');
      await modulos.ligar(tx, atorB, 'FOLHA');
    },
    { usuarioId: atorB.usuarioId },
  );
  app = await criarApp();
  const pessoaId = (
    await app
      .get(PessoasService, { strict: false })
      .criar(escritorioId, ator.usuarioId, 'Trabalhador Fechamento')
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'PONTO');
      await modulos.ligar(tx, ator, 'FOLHA');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa Fechamento',
          cnpj: '11222333000191',
        },
      });
      empresaClienteId = empresa.id;
      const pessoa = { id: pessoaId };
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: ator.usuarioId,
        },
      });
      vinculoId = vinculo.id;
      await tx.jornadaVinculo.create({
        data: {
          escritorioId,
          vinculoId: vinculo.id,
          entradaPrevistaMin: 540,
          jornadaDiariaMin: 480,
          diasUteis: 62,
        },
      });
    },
    { usuarioId: ator.usuarioId },
  );
  admin = await entrar(emailAdmin);
  adminOutro = await entrar(emailOutro);

  await request(app.getHttpServer())
    .put(`/folha/mestres/${vinculoId}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2025-01-02' },
    })
    .expect(200);

  const aberta = await enviar('post', caminho, admin, {
    empresaClienteId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  competenciaId = (aberta.body as { id: string }).id;
  const outra = await enviar('post', caminho, admin, {
    empresaClienteId,
    ano: 2026,
    mes: 2,
  }).expect(201);
  competenciaAbertaId = (outra.body as { id: string }).id;
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('fechar sem calcular: 409 transicao invalida', async () => {
  const res = await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/fechar`,
    admin,
  ).expect(409);
  expect(mensagem(res)).toBe('transicao invalida');
});

it('outro escritorio nao fecha nem reabre (404)', async () => {
  await enviar('post', `${caminho}/${competenciaId}/fechar`, adminOutro).expect(
    404,
  );
  await enviar('post', `${caminho}/${competenciaId}/reabrir`, adminOutro, {
    motivo: MOTIVO,
  }).expect(404);
});

it('reabrir em competencia aberta ou calculada: 409', async () => {
  await enviar('post', `${caminho}/${competenciaId}/reabrir`, admin, {
    motivo: MOTIVO,
  }).expect(409);
});

it('consolida marco e calcula', async () => {
  const consol = await enviar(
    'post',
    `${caminho}/${competenciaId}/consolidar`,
    admin,
  ).expect(201);
  consolidacaoId = (consol.body as { consolidacoes: { id: string }[] })
    .consolidacoes[0].id;
  await enviar('post', `${caminho}/${competenciaId}/calcular`, admin).expect(
    201,
  );
});

it('fecha competencia calculada e arqueta CONCLUIU', async () => {
  const res = await enviar(
    'post',
    `${caminho}/${competenciaId}/fechar`,
    admin,
  ).expect(201);
  const corpo = res.body as { id: string; estado: string; fechadaEm: string };
  expect(corpo).toMatchObject({ id: competenciaId, estado: 'FECHADA' });
  expect(Number.isNaN(Date.parse(corpo.fechadaEm))).toBe(false);
  expect(await acoes(`CompetenciaFolha:${competenciaId}`)).toContain(
    'CONCLUIU',
  );
});

it('FECHADA nao aceita nenhum mutante: 409 competencia fechada', async () => {
  const alvo = `${caminho}/${competenciaId}`;
  const consolidarRes = await enviar(
    'post',
    `${alvo}/consolidar`,
    admin,
  ).expect(409);
  expect(mensagem(consolidarRes)).toBe('competencia fechada');
  const calcularRes = await enviar('post', `${alvo}/calcular`, admin).expect(
    409,
  );
  expect(mensagem(calcularRes)).toBe('competencia fechada');
  const adiantarRes = await enviar('post', `${alvo}/adiantamentos`, admin, {
    vinculoId,
    valorCentavos: 10_000,
  }).expect(409);
  expect(mensagem(adiantarRes)).toBe('competencia fechada');
  const fecharDeNovoRes = await enviar('post', `${alvo}/fechar`, admin).expect(
    409,
  );
  expect(mensagem(fecharDeNovoRes)).toBe('competencia fechada');
  await enviar('patch', `/folha/consolidacoes/${consolidacaoId}`, admin, {
    faltasInjustificadas: 1,
  }).expect(409);
});

it('linhas continuam visiveis e intactas com estado FECHADA', async () => {
  const lista = (await ler(`${caminho}/${competenciaId}/linhas`, admin).expect(
    200,
  )) as { body: Lista };
  expect(lista.body.estado).toBe('FECHADA');
  expect(lista.body.linhas).toHaveLength(1);
});

it('reabrir sem motivo, com motivo curto ou so espacos: 400', async () => {
  await enviar('post', `${caminho}/${competenciaId}/reabrir`, admin).expect(
    400,
  );
  await enviar('post', `${caminho}/${competenciaId}/reabrir`, admin, {
    motivo: 'curto',
  }).expect(400);
  await enviar('post', `${caminho}/${competenciaId}/reabrir`, admin, {
    motivo: '              ',
  }).expect(400);
});

it('reabrir com motivo devolve CALCULADA, guarda motivo e arqueta REABRIU', async () => {
  const res = await enviar(
    'post',
    `${caminho}/${competenciaId}/reabrir`,
    admin,
    { motivo: `  ${MOTIVO}  ` },
  ).expect(201);
  expect(res.body).toEqual({
    id: competenciaId,
    estado: 'CALCULADA',
    motivoReabertura: MOTIVO,
    linhasReabertas: 1,
  });
  expect(await acoes(`CompetenciaFolha:${competenciaId}`)).toEqual(
    expect.arrayContaining(['CONCLUIU', 'REABRIU']),
  );
  const gravada = await tenant.run(escritorioId, (tx) =>
    tx.competenciaFolha.findUnique({
      where: { id: competenciaId },
      select: { estado: true, motivoReabertura: true, fechadaEm: true },
    }),
  );
  expect(gravada).toEqual({
    estado: 'CALCULADA',
    motivoReabertura: MOTIVO,
    fechadaEm: null,
  });
});

it('fechar de novo depois de reabrir funciona', async () => {
  await enviar('post', `${caminho}/${competenciaId}/fechar`, admin).expect(201);
});

it('liquido negativo bloqueia o fechamento e a competencia segue CALCULADA', async () => {
  await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/consolidar`,
    admin,
  ).expect(201);
  await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/adiantamentos`,
    admin,
    { vinculoId, valorCentavos: 600_000 },
  ).expect(201);
  await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/calcular`,
    admin,
  ).expect(201);
  const lista = (await ler(
    `${caminho}/${competenciaAbertaId}/linhas`,
    admin,
  ).expect(200)) as {
    body: Lista & { linhas: { liquido: number; avisos: string[] }[] };
  };
  expect(lista.body.linhas[0].liquido).toBeLessThan(0);
  expect(lista.body.linhas[0].avisos).toContain('liquido negativo');

  const res = await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/fechar`,
    admin,
  ).expect(422);
  expect(mensagem(res)).toBe('competencia com linha de liquido negativo');
  const depois = (await ler(
    `${caminho}/${competenciaAbertaId}/linhas`,
    admin,
  ).expect(200)) as { body: Lista };
  expect(depois.body.estado).toBe('CALCULADA');
});

it('rotas com id malformado: 400', async () => {
  await enviar('post', `${caminho}/nao-eh-uuid/fechar`, admin).expect(400);
  await enviar('post', `${caminho}/nao-eh-uuid/reabrir`, admin, {
    motivo: MOTIVO,
  }).expect(400);
});
