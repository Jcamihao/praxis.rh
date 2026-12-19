import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ModulosService } from '../src/modulos/modulos.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { aadDaPessoa } from '../src/pessoas/campos';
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

// Descontos em folha (UNIFORME, PLANO_SAUDE, OUTROS) de ponta a ponta, como ANALISTA e ADMIN, sobre
// Postgres real: ciclo propor, aprovar, calcular, holerite, cancelar, fechar; teto de 30% do bruto;
// papeis; competencia FECHADA; isolamento entre escritorios.
type Sessao = { cookie: string; csrf: string };
const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha';
const DATA_AUTORIZACAO = '2026-03-01';
const REF = 'pasta do colaborador, folha 3';
const DESCRICAO_OUTROS = 'Caneca da equipe';

let app: NestExpressApplication;
let escritorioA: string;
let escritorioB: string;
let admin: Sessao;
let analista: Sessao;
let adminB: Sessao;
let vinculoId: string;
let empresaClienteId: string;
let competenciaId: string;
let descontoUniformeId: string;
let descontoOutrosId: string;
let descontoPropostoId: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(url: string, sessao: Sessao, corpo: object = {}) {
  return request(app.getHttpServer())
    .post(url)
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

async function ligarModulos(escritorioId: string, usuarioId: string) {
  await tenant.run(
    escritorioId,
    async (tx) => {
      for (const modulo of ['PESSOAS', 'PONTO', 'FOLHA'] as const) {
        await modulos.ligar(tx, { escritorioId, usuarioId }, modulo);
      }
    },
    { usuarioId },
  );
}

beforeAll(async () => {
  escritorioA = await criarEscritorio('Descontos A');
  escritorioB = await criarEscritorio('Descontos B');
  const adminEmail = `desc-admin-${randomUUID()}@teste.com`;
  const analistaEmail = `desc-analista-${randomUUID()}@teste.com`;
  const adminBEmail = `desc-admin-b-${randomUUID()}@teste.com`;
  const usuarioAdmin = await criarUsuario(escritorioA, {
    nome: 'Admin Descontos',
    email: adminEmail,
    papel: 'ADMIN',
  });
  await criarUsuario(escritorioA, {
    nome: 'Analista Descontos',
    email: analistaEmail,
    papel: 'ANALISTA',
  });
  const usuarioAdminB = await criarUsuario(escritorioB, {
    nome: 'Admin B',
    email: adminBEmail,
    papel: 'ADMIN',
  });
  await ligarModulos(escritorioA, usuarioAdmin.id);
  await ligarModulos(escritorioB, usuarioAdminB.id);
  app = await criarApp();

  const pessoa = await app
    .get(PessoasService, { strict: false })
    .criar(escritorioA, usuarioAdmin.id, 'Trabalhador Descontos');
  await tenant.run(
    escritorioA,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: escritorioA,
          nome: 'Empresa Descontos',
          cnpj: '11222333000183',
        },
      });
      empresaClienteId = empresa.id;
      await tx.pessoa.update({
        where: { id: pessoa.id },
        data: {
          cpf: app
            .get(CriptografiaService, { strict: false })
            .cifrar(
              escritorioA,
              '52998224725',
              aadDaPessoa('cpf', pessoa.id, escritorioA),
            ),
        },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId: escritorioA,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: usuarioAdmin.id,
        },
      });
      vinculoId = vinculo.id;
      await tx.jornadaVinculo.create({
        data: {
          escritorioId: escritorioA,
          vinculoId: vinculo.id,
          entradaPrevistaMin: 540,
          jornadaDiariaMin: 480,
          diasUteis: 62,
        },
      });
    },
    { usuarioId: usuarioAdmin.id },
  );
  admin = await entrar(adminEmail);
  analista = await entrar(analistaEmail);
  adminB = await entrar(adminBEmail);

  await request(app.getHttpServer())
    .put(`${caminho}/mestres/${vinculoId}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2025-01-02' },
    })
    .expect(200);
  const aberta = await enviar(`${caminho}/competencias`, admin, {
    empresaClienteId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  competenciaId = (aberta.body as { id: string }).id;
  await enviar(
    `${caminho}/competencias/${competenciaId}/consolidar`,
    admin,
  ).expect(201);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([escritorioA, escritorioB]);
  await prisma.$disconnect();
});

const corpoUniforme = () => ({
  competenciaId,
  vinculoId,
  tipo: 'UNIFORME',
  valorCentavos: 2_000,
  autorizacaoEm: DATA_AUTORIZACAO,
  autorizacaoRef: REF,
});

describe('proposta', () => {
  it('ANALISTA propoe UNIFORME: 201, PROPOSTO, sem descricao nem referencia na resposta', async () => {
    const res = await enviar(
      `${caminho}/descontos`,
      analista,
      corpoUniforme(),
    ).expect(201);
    descontoUniformeId = (res.body as { id: string }).id;
    expect(res.body).toMatchObject({
      tipo: 'UNIFORME',
      valorCentavos: 2_000,
      situacao: 'PROPOSTO',
    });
    expect(JSON.stringify(res.body)).not.toContain(REF);
  });

  it('OUTROS sem descricao: 400', async () => {
    await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      tipo: 'OUTROS',
    }).expect(400);
  });

  it('autorizacao futura: 400', async () => {
    await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      autorizacaoEm: '2999-01-01',
    }).expect(400);
  });

  it('valor zero ou fracionado: 400', async () => {
    await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      valorCentavos: 0,
    }).expect(400);
    await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      valorCentavos: 10.5,
    }).expect(400);
  });

  it('OUTROS com descricao, valor acima do teto de 30% (200000 sobre bruto 500000)', async () => {
    const res = await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      tipo: 'OUTROS',
      valorCentavos: 200_000,
      descricao: DESCRICAO_OUTROS,
    }).expect(201);
    descontoOutrosId = (res.body as { id: string }).id;
  });

  it('listagem decifra descricao e referencia para ADMIN', async () => {
    const res = await ler(
      `${caminho}/descontos?competenciaId=${competenciaId}`,
      admin,
    ).expect(200);
    const lista = res.body as {
      id: string;
      descricao: string | null;
      autorizacaoRef: string;
    }[];
    const outros = lista.find((d) => d.id === descontoOutrosId);
    expect(outros).toMatchObject({
      descricao: DESCRICAO_OUTROS,
      autorizacaoRef: REF,
    });
  });
});

describe('dado sensivel no banco e na auditoria', () => {
  it('descricao e referencia cifradas no banco (SELECT cru); valor em claro', async () => {
    const linhas = await tenant.run(
      escritorioA,
      (tx) =>
        tx.$queryRaw<
          {
            descricao: string | null;
            autorizacaoRef: string;
            valorCentavos: number;
          }[]
        >`SELECT "descricao", "autorizacaoRef", "valorCentavos" FROM "DescontoFolha" WHERE "id" = ${descontoOutrosId}`,
    );
    expect(linhas).toHaveLength(1);
    const cru = JSON.stringify(linhas[0]);
    expect(cru).not.toContain(DESCRICAO_OUTROS);
    expect(cru).not.toContain(REF);
    expect(linhas[0].descricao).not.toBe(DESCRICAO_OUTROS);
    expect(linhas[0].autorizacaoRef).not.toBe(REF);
  });

  it('auditoria da proposta guarda so acao e alvo, sem valor, descricao nem referencia', async () => {
    const trilha = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.findMany({
        where: { alvo: `DescontoFolha:${descontoOutrosId}` },
      }),
    );
    expect(trilha.map((t) => t.acao)).toEqual(['PROPOS_DESCONTO_FOLHA']);
    const cru = JSON.stringify(trilha);
    expect(cru).not.toContain(DESCRICAO_OUTROS);
    expect(cru).not.toContain(REF);
    expect(cru).not.toContain('200000');
  });
});

describe('aprovacao e papeis', () => {
  it('ANALISTA nao aprova: 403', async () => {
    await enviar(
      `${caminho}/descontos/${descontoUniformeId}/aprovar`,
      analista,
    ).expect(403);
  });

  it('ADMIN aprova; aprovar de novo: 409', async () => {
    const res = await enviar(
      `${caminho}/descontos/${descontoUniformeId}/aprovar`,
      admin,
    ).expect(201);
    expect(res.body).toMatchObject({
      id: descontoUniformeId,
      situacao: 'APROVADO',
    });
    await enviar(
      `${caminho}/descontos/${descontoUniformeId}/aprovar`,
      admin,
    ).expect(409);
  });

  it('duas aprovacoes simultaneas do mesmo desconto: uma 201 e uma 409', async () => {
    const proposta = await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      tipo: 'PLANO_SAUDE',
      valorCentavos: 1_000,
    }).expect(201);
    const id = (proposta.body as { id: string }).id;
    const respostas = await Promise.all([
      enviar(`${caminho}/descontos/${id}/aprovar`, admin),
      enviar(`${caminho}/descontos/${id}/aprovar`, admin),
    ]);
    expect(respostas.map((r) => r.status).sort()).toEqual([201, 409]);
    await enviar(`${caminho}/descontos/${id}/cancelar`, admin).expect(201);
  });

  it('ADMIN aprova o OUTROS', async () => {
    await enviar(
      `${caminho}/descontos/${descontoOutrosId}/aprovar`,
      admin,
    ).expect(201);
  });

  it('ANALISTA nao cancela: 403', async () => {
    await enviar(
      `${caminho}/descontos/${descontoOutrosId}/cancelar`,
      analista,
    ).expect(403);
  });
});

describe('calculo com teto, holerite e fechamento', () => {
  it('calcula: UNIFORME inteiro, OUTROS ate o teto (150000), aviso, liquido certo', async () => {
    await enviar(
      `${caminho}/competencias/${competenciaId}/calcular`,
      admin,
    ).expect(201);
    const lista = await ler(
      `${caminho}/competencias/${competenciaId}/linhas`,
      admin,
    ).expect(200);
    const linha = (
      lista.body as {
        linhas: {
          verbas: { codigo: string; valor: number }[];
          avisos: string[];
          liquido: number;
        }[];
      }
    ).linhas[0];
    const valor = (codigo: string) =>
      linha.verbas.find((v) => v.codigo === codigo)?.valor;
    expect(valor('DESCONTO_UNIFORME')).toBe(2_000);
    expect(valor('DESCONTO_OUTROS')).toBe(148_000);
    expect(linha.avisos).toContain(
      'descontos acima do limite do bruto: excedente nao aplicado',
    );
    // 500000 bruto - INSS 50151 - descontos 150000
    expect(linha.liquido).toBe(500_000 - 50_151 - 150_000);
  });

  it('holerite da linha traz a linha de desconto com o rotulo', async () => {
    const linhaId = await tenant.run(escritorioA, async (tx) => {
      const linha = await tx.folhaLinha.findFirstOrThrow({
        where: { competenciaId },
      });
      return linha.id;
    });
    const res = await ler(
      `${caminho}/linhas/${linhaId}/holerite`,
      admin,
    ).expect(200);
    expect(JSON.stringify(res.body)).toContain('DESC_UNIF');
  });

  it('cancelar aprovado depois do calculo: fechar barra com 409 ate recalcular', async () => {
    await enviar(
      `${caminho}/descontos/${descontoUniformeId}/cancelar`,
      admin,
    ).expect(201);
    const fechar = await enviar(
      `${caminho}/competencias/${competenciaId}/fechar`,
      admin,
    ).expect(409);
    expect((fechar.body as { message: string }).message).toBe(
      'descontos alterados. recalcule a competencia',
    );
    await enviar(
      `${caminho}/competencias/${competenciaId}/calcular`,
      admin,
    ).expect(201);
  });

  it('cancelar de novo: 409', async () => {
    await enviar(
      `${caminho}/descontos/${descontoUniformeId}/cancelar`,
      admin,
    ).expect(409);
  });

  it('proposto nao entra no calculo nem trava o fechamento', async () => {
    const res = await enviar(`${caminho}/descontos`, admin, {
      ...corpoUniforme(),
      tipo: 'PLANO_SAUDE',
    }).expect(201);
    descontoPropostoId = (res.body as { id: string }).id;
    await enviar(
      `${caminho}/competencias/${competenciaId}/calcular`,
      admin,
    ).expect(201);
    const lista = await ler(
      `${caminho}/competencias/${competenciaId}/linhas`,
      admin,
    ).expect(200);
    const codigos = (
      lista.body as { linhas: { verbas: { codigo: string }[] }[] }
    ).linhas[0].verbas.map((v) => v.codigo);
    expect(codigos).not.toContain('DESCONTO_PLANO_SAUDE');
    expect(codigos).not.toContain('DESCONTO_UNIFORME');
  });

  it('fecha a competencia recalculada', async () => {
    await enviar(
      `${caminho}/competencias/${competenciaId}/fechar`,
      admin,
    ).expect(201);
  });

  it('exportacao canonica da competencia fechada traz o desconto como DEDUCAO sem base', async () => {
    const res = await enviar(`${caminho}/exportacao`, admin, {
      empresaClienteId,
      competencia: '2026-03',
    }).expect(200);
    const json = (res.body as { json: string }).json;
    expect(json).toContain('DESCONTO_OUTROS');
    const csv = (res.body as { csv: string }).csv;
    const linhaCsv = csv
      .split('\r\n')
      .find((l) => l.includes('DESCONTO_OUTROS'));
    expect(linhaCsv).toContain('DEDUCAO');
    expect(linhaCsv).toContain('DEDUCAO,150000,');
  });

  it('em FECHADA: propor, aprovar e cancelar: 409', async () => {
    await enviar(`${caminho}/descontos`, admin, corpoUniforme()).expect(409);
    await enviar(
      `${caminho}/descontos/${descontoPropostoId}/aprovar`,
      admin,
    ).expect(409);
    await enviar(
      `${caminho}/descontos/${descontoOutrosId}/cancelar`,
      admin,
    ).expect(409);
  });
});

describe('isolamento entre escritorios', () => {
  it('outro escritorio nao lista, nao aprova e nao cancela: 404', async () => {
    await ler(
      `${caminho}/descontos?competenciaId=${competenciaId}`,
      adminB,
    ).expect(404);
    await enviar(
      `${caminho}/descontos/${descontoOutrosId}/aprovar`,
      adminB,
    ).expect(404);
    await enviar(
      `${caminho}/descontos/${descontoOutrosId}/cancelar`,
      adminB,
    ).expect(404);
  });
});
