import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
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

type Sessao = { cookie: string; csrf: string };
type Origem = { tipo: string; vinculoId: string; dia?: string; id?: string };
type Verba = {
  codigo: string;
  evento: string;
  valor: number;
  origens: Origem[];
};
type Holerite = { verbas: Verba[] };
type VerbaLista = {
  codigo: string;
  evento: string;
  origens: Origem[];
};
type LinhaLista = { id: string; vinculoId: string; verbas: VerbaLista[] };

const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha/competencias';
const CANDIDATO = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const CANDIDATO_2 = { ...CANDIDATO, cpf: '11144477735' };

let app: NestExpressApplication;
let escritorioId: string;
let outroId: string;
let adminId: string;
let admin: Sessao;
let adminOutro: Sessao;
let empresaId: string;
let vinculo1: string;
let vinculo2: string;
let feriasVinculo1: string;
let feriasVinculo2: string;
let competenciaId: string;
let linhaVinculo1: string;
let linhaVinculo2: string;
const escritorios: string[] = [];

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'put',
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

function holeriteDa(linhaId: string, sessao: Sessao) {
  return ler(`/folha/linhas/${linhaId}/holerite`, sessao);
}

beforeAll(async () => {
  const emailAdmin = `origens-${randomUUID()}@teste.com`;
  const emailOutro = `origens-outro-${randomUUID()}@teste.com`;
  escritorioId = await criarEscritorio('Origens');
  outroId = await criarEscritorio('Origens B');
  escritorios.push(escritorioId, outroId);
  adminId = (
    await criarUsuario(escritorioId, {
      nome: 'Admin Origens',
      email: emailAdmin,
      papel: 'ADMIN',
    })
  ).id;
  const usuarioOutro = (
    await criarUsuario(outroId, {
      nome: 'Admin B',
      email: emailOutro,
      papel: 'ADMIN',
    })
  ).id;
  await tenant.run(
    outroId,
    async (tx) => {
      const alvo = { escritorioId: outroId, usuarioId: usuarioOutro };
      await modulos.ligar(tx, alvo, 'PESSOAS');
      await modulos.ligar(tx, alvo, 'PONTO');
      await modulos.ligar(tx, alvo, 'FOLHA');
    },
    { usuarioId: usuarioOutro },
  );
  app = await criarApp();

  const pessoas = app.get(PessoasService, { strict: false });
  const pessoa1 = (
    await pessoas.criar(escritorioId, adminId, 'Trabalhador Origens')
  ).id;
  const pessoa2 = (
    await pessoas.criar(escritorioId, adminId, 'Segundo Origens')
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      const alvo = { escritorioId, usuarioId: adminId };
      await modulos.ligar(tx, alvo, 'PESSOAS');
      await modulos.ligar(tx, alvo, 'PONTO');
      await modulos.ligar(tx, alvo, 'FOLHA');
      await modulos.ligar(tx, alvo, 'FERIAS');
      await pessoas.salvarDados(tx, escritorioId, pessoa1, CANDIDATO);
      await pessoas.salvarDados(tx, escritorioId, pessoa2, CANDIDATO_2);
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId, nome: 'Empresa Origens', cnpj: '11222333000183' },
      });
      empresaId = empresa.id;
      const criarVinculo = async (pessoaId: string) => {
        const vinculo = await tx.vinculo.create({
          data: {
            escritorioId,
            empresaClienteId: empresaId,
            pessoaId,
            cargo: 'Auxiliar',
            dataAdmissao: new Date('2025-01-02T00:00:00Z'),
            criadoPorId: adminId,
          },
        });
        await tx.jornadaVinculo.create({
          data: {
            escritorioId,
            vinculoId: vinculo.id,
            entradaPrevistaMin: 540,
            jornadaDiariaMin: 480,
            diasUteis: 62,
          },
        });
        return vinculo.id;
      };
      vinculo1 = await criarVinculo(pessoa1);
      vinculo2 = await criarVinculo(pessoa2);
      // Segunda-feira com 60 min extras; terca dentro da jornada (so do vinculo 1).
      await tx.marcacaoPonto.createMany({
        data: [
          {
            escritorioId,
            vinculoId: vinculo1,
            dia: new Date('2026-03-02T00:00:00Z'),
            entrada: 540,
            saida: 1080,
            origem: 'AJUSTADA',
            criadoPorId: adminId,
          },
          {
            escritorioId,
            vinculoId: vinculo1,
            dia: new Date('2026-03-03T00:00:00Z'),
            entrada: 540,
            saida: 1020,
            origem: 'AJUSTADA',
            criadoPorId: adminId,
          },
        ],
      });
      const ferias = (vinculoId: string, inicio: string, fim: string) =>
        tx.ausencia.create({
          data: {
            escritorioId,
            vinculoId,
            tipo: 'FERIAS',
            inicio: new Date(`${inicio}T00:00:00Z`),
            fim: new Date(`${fim}T00:00:00Z`),
            situacao: 'REGISTRADA',
            abonoDias: 0,
            criadoPorId: adminId,
          },
        });
      feriasVinculo1 = (await ferias(vinculo1, '2026-03-10', '2026-03-14')).id;
      feriasVinculo2 = (await ferias(vinculo2, '2026-03-20', '2026-03-25')).id;
    },
    { usuarioId: adminId },
  );

  admin = await entrar(emailAdmin);
  adminOutro = await entrar(emailOutro);
  await enviar('put', `/folha/mestres/${vinculo1}`, admin, {
    cbo: '415105',
    salario: { valorCentavos: 500_000, desde: '2025-01-02' },
  }).expect(200);
  await enviar('put', `/folha/mestres/${vinculo2}`, admin, {
    cbo: '415105',
    salario: { valorCentavos: 500_000, desde: '2025-01-02' },
  }).expect(200);
  const criada = await enviar('post', caminho, admin, {
    empresaClienteId: empresaId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  competenciaId = (criada.body as { id: string }).id;
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('consolida e calcula: o snapshot guarda so o dia com hora extra; uma linha por vinculo', async () => {
  await enviar('post', `${caminho}/${competenciaId}/consolidar`, admin).expect(
    201,
  );
  const consolidado = await comoOwner(
    (tx) =>
      tx.consolidacaoVinculo.findFirstOrThrow({
        where: { competenciaId, vinculoId: vinculo1 },
        select: { dados: true },
      }),
    escritorioId,
  );
  expect((consolidado.dados as { diasComHe: string[] }).diasComHe).toEqual([
    '2026-03-02',
  ]);
  await enviar('post', `${caminho}/${competenciaId}/calcular`, admin).expect(
    201,
  );
  const lista = await ler(`${caminho}/${competenciaId}/linhas`, admin).expect(
    200,
  );
  const linhas = (lista.body as { linhas: LinhaLista[] }).linhas;
  expect(linhas).toHaveLength(2);
  linhaVinculo1 = linhas.find((l) => l.vinculoId === vinculo1)!.id;
  linhaVinculo2 = linhas.find((l) => l.vinculoId === vinculo2)!.id;
});

it('holerite do vinculo 1: HE50 aponta o dia; ferias apontam so a ausencia dele', async () => {
  const res = await holeriteDa(linhaVinculo1, admin).expect(200);
  const verbas = (res.body as Holerite).verbas;
  expect(verbas.find((v) => v.codigo === 'HE50')?.origens).toEqual([
    { tipo: 'PONTO_DIA', vinculoId: vinculo1, dia: '2026-03-02' },
  ]);
  expect(verbas.find((v) => v.codigo === 'SAL_BASE')?.origens).toEqual([]);
  const comAusencia = verbas.filter((v) =>
    v.origens.some((o) => o.tipo === 'AUSENCIA'),
  );
  expect(comAusencia.length).toBeGreaterThan(0);
  for (const verba of comAusencia) {
    expect(verba.origens).toEqual([
      { tipo: 'AUSENCIA', vinculoId: vinculo1, id: feriasVinculo1 },
    ]);
  }
  for (const verba of verbas) {
    for (const origem of verba.origens) {
      expect(origem.vinculoId).toBe(vinculo1);
      expect(origem.id ?? feriasVinculo1).not.toBe(feriasVinculo2);
    }
  }
});

it('holerite do vinculo 2: so a ferias dele; nenhuma origem de HE', async () => {
  const res = await holeriteDa(linhaVinculo2, admin).expect(200);
  const origens = (res.body as Holerite).verbas.flatMap((v) => v.origens);
  expect(origens.length).toBeGreaterThan(0);
  expect(origens).toEqual(
    origens.map(() => ({
      tipo: 'AUSENCIA',
      vinculoId: vinculo2,
      id: feriasVinculo2,
    })),
  );
});

it('GET linhas traz as mesmas origens do holerite; verba sem origem vem vazia', async () => {
  const lista = await ler(`${caminho}/${competenciaId}/linhas`, admin).expect(
    200,
  );
  const linhas = (lista.body as { linhas: LinhaLista[] }).linhas;
  const linha = linhas.find((l) => l.id === linhaVinculo1)!;
  const holerite = (await holeriteDa(linhaVinculo1, admin).expect(200))
    .body as Holerite;
  const noHolerite = (codigo: string) =>
    holerite.verbas.find((v) => v.codigo === codigo)?.origens;
  const naLista = (codigo: string) =>
    linha.verbas.find((v) => v.codigo === codigo)?.origens;
  expect(naLista('HE50')).toEqual(noHolerite('HE50'));
  expect(naLista('HE50')).toEqual([
    { tipo: 'PONTO_DIA', vinculoId: vinculo1, dia: '2026-03-02' },
  ]);
  expect(naLista('FERIAS')).toEqual(noHolerite('FERIAS'));
  expect(naLista('SALARIO_BASE')).toEqual([]);
  expect(noHolerite('SAL_BASE')).toEqual([]);
});

it('linha gravada antes da migration (origens NULL) devolve origens vazias, sem erro', async () => {
  await comoOwner(
    (tx) =>
      tx.folhaVerba.updateMany({
        where: { linha: { id: linhaVinculo1 } },
        data: { origens: Prisma.DbNull },
      }),
    escritorioId,
  );
  const res = await holeriteDa(linhaVinculo1, admin).expect(200);
  for (const verba of (res.body as Holerite).verbas) {
    expect(verba.origens).toEqual([]);
  }
});

it('outro escritorio nao ve o holerite (404)', async () => {
  await holeriteDa(linhaVinculo1, adminOutro).expect(404);
});
