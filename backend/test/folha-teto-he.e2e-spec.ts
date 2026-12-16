import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { FonteTetoHe } from '../src/lembretes/pendencias/fontes/fonte-teto-he';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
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

// Teto mensal de HE de ponta a ponta: consolidacao pela API, fonte FOLHA_TETO_HE real (PostgreSQL
// com RLS). Batida de 630 min num dia util = 150 min de HE; teto 60 = 90 acima do teto.
type AtorTeste = { escritorioId: string; usuarioId: string; email: string };
type Sessao = { cookie: string; csrf: string };
type Linha = { id: string; dados: Record<string, unknown> };
const modulos = new ModulosService(new AuditoriaService());
const CAMINHO = '/folha/competencias';
const escritorios: string[] = [];
let app: NestExpressApplication;
let fonte: FonteTetoHe;
let ator: AtorTeste;
let outro: AtorTeste;
let sessao: Sessao;
let empresaClienteId: string;
let vinculoId: string;

async function criarAtor(papel: 'ADMIN' | 'ANALISTA'): Promise<AtorTeste> {
  const escritorioId = await criarEscritorio('Teto HE');
  escritorios.push(escritorioId);
  const email = `teto-${escritorioId}@teste.com`;
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Usuario Teto',
    email,
    papel,
  });
  const atorDoTeste = { escritorioId, usuarioId: usuario.id, email };
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, atorDoTeste, 'PESSOAS');
      await modulos.ligar(tx, atorDoTeste, 'FOLHA');
      await modulos.ligar(tx, atorDoTeste, 'PONTO');
    },
    { usuarioId: atorDoTeste.usuarioId },
  );
  return atorDoTeste;
}

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'put' | 'patch',
  url: string,
  corpo: object = {},
) {
  return request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

async function abrir(mes: number): Promise<{ id: string }> {
  const res = await enviar('post', CAMINHO, {
    empresaClienteId,
    ano: 2026,
    mes,
  }).expect(201);
  return res.body as { id: string };
}

async function consolidar(id: string): Promise<Linha> {
  const res = await enviar('post', `${CAMINHO}/${id}/consolidar`).expect(201);
  const [linha] = (res.body as { consolidacoes: Linha[] }).consolidacoes;
  return linha;
}

const coletaDo = (escritorioId: string) => fonte.coletar(escritorioId);

beforeAll(async () => {
  ator = await criarAtor('ADMIN');
  outro = await criarAtor('ANALISTA');
  await tenant.run(ator.escritorioId, async (tx) => {
    const empresa = await tx.empresaCliente.create({
      data: {
        escritorioId: ator.escritorioId,
        nome: 'Empresa',
        cnpj: '11222333000182',
      },
    });
    empresaClienteId = empresa.id;
    const pessoa = await tx.pessoa.create({
      data: { escritorioId: ator.escritorioId, nome: 'Pessoa Teto' },
    });
    const vinculo = await tx.vinculo.create({
      data: {
        escritorioId: ator.escritorioId,
        empresaClienteId,
        pessoaId: pessoa.id,
        cargo: 'Analista',
        dataAdmissao: new Date('2026-01-01T00:00:00Z'),
        criadoPorId: ator.usuarioId,
      },
    });
    vinculoId = vinculo.id;
    await tx.marcacaoPonto.createMany({
      data: ['2026-03-02', '2026-04-01'].map((dia) => ({
        escritorioId: ator.escritorioId,
        vinculoId,
        dia: new Date(`${dia}T00:00:00Z`),
        entrada: 480,
        saida: 1110,
        origem: 'MANUAL',
        criadoPorId: ator.usuarioId,
      })),
    });
  });
  app = await criarApp();
  fonte = app.get(FonteTetoHe, { strict: false });
  sessao = await entrar(ator.email);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('(a) consolidacao pela API: 90 min acima do teto e total de HE inalterado', async () => {
  await enviar('put', `/folha/mestres/${vinculoId}`, {
    cbo: '415105',
    tetoHeMensalMinutos: 60,
  }).expect(200);
  const marco = await abrir(3);
  const linha = await consolidar(marco.id);
  expect(linha.dados).toMatchObject({
    vinculoId,
    minutosHeAcimaDoTeto: 90,
    minutosHe50: 150,
    minutosHe100: 0,
  });
});

it('(b) fonte real devolve 1 candidato com chave TETOHE e venceEm no hoje (prazo ja passou)', async () => {
  const coleta = await coletaDo(ator.escritorioId);
  expect(coleta.completa).toBe(true);
  expect(coleta.candidatos).toEqual([
    expect.objectContaining({
      chave: `TETOHE:${vinculoId}:2026-03`,
      vinculoId,
      empresaClienteId,
      venceEm: hojeEmSaoPaulo(new Date()),
    }),
  ]);
});

it('(e) outro escritorio nao ve o candidato (RLS)', async () => {
  const coleta = await coletaDo(outro.escritorioId);
  expect(coleta.candidatos).toEqual([]);
  await tenant.run(outro.escritorioId, async (tx) => {
    expect(await tx.consolidacaoVinculo.findMany()).toEqual([]);
  });
});

it('(d) competencia FECHADA nao gera candidato', async () => {
  const abril = await abrir(4);
  await consolidar(abril.id);
  expect((await coletaDo(ator.escritorioId)).candidatos).toHaveLength(2);
  await comoOwner(
    (tx) =>
      tx.competenciaFolha.update({
        where: { id: abril.id },
        data: { estado: 'FECHADA', fechadaEm: new Date() },
      }),
    ator.escritorioId,
  );
  const coleta = await coletaDo(ator.escritorioId);
  expect(coleta.candidatos.map((c) => c.chave)).toEqual([
    `TETOHE:${vinculoId}:2026-03`,
  ]);
});

it('(c) refazer o consolidado com HE abaixo do teto tira o candidato', async () => {
  await enviar('put', `/folha/mestres/${vinculoId}`, {
    cbo: '415105',
    tetoHeMensalMinutos: 200,
  }).expect(200);
  const marco = await tenant.run(ator.escritorioId, (tx) =>
    tx.competenciaFolha.findFirstOrThrow({ where: { ano: 2026, mes: 3 } }),
  );
  const linha = await consolidar(marco.id);
  expect(linha.dados).toMatchObject({ minutosHeAcimaDoTeto: 0 });
  expect((await coletaDo(ator.escritorioId)).candidatos).toEqual([]);
});

it('teto nulo nao gera pendencia, GET devolve null e o excedente nao e editavel na correcao', async () => {
  await enviar('put', `/folha/mestres/${vinculoId}`, {
    cbo: '415105',
    tetoHeMensalMinutos: null,
  }).expect(200);
  const mestre = await request(app.getHttpServer())
    .get(`/folha/mestres/${vinculoId}`)
    .set('Cookie', sessao.cookie)
    .expect(200);
  expect(
    (mestre.body as { tetoHeMensalMinutos: unknown }).tetoHeMensalMinutos,
  ).toBeNull();
  const marco = await tenant.run(ator.escritorioId, (tx) =>
    tx.competenciaFolha.findFirstOrThrow({ where: { ano: 2026, mes: 3 } }),
  );
  const linha = await consolidar(marco.id);
  expect(linha.dados).toMatchObject({ minutosHeAcimaDoTeto: 0 });
  await enviar('patch', `/folha/consolidacoes/${linha.id}`, {
    minutosHeAcimaDoTeto: 30,
  }).expect(400);
  expect((await coletaDo(ator.escritorioId)).candidatos).toEqual([]);
});
