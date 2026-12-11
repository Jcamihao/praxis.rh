import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ModulosService } from '../src/modulos/modulos.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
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
type Linha = {
  vinculoId: string;
  avisos: string[];
  calculadaEm: string;
  liquido: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
  verbas: {
    codigo: string;
    evento: string;
    valor: number;
    base: number | null;
  }[];
};
type Arquivos = { json: string; csv: string };
type Canonico = {
  versao: number;
  empresa: { id: string; nome: string; cnpj: string };
  competencia: string;
  fechadaEm: string;
  linhas: {
    vinculoId: string;
    pessoaId: string;
    avisos: string[];
    calculadaEm: string;
    verbas: {
      codigo: string;
      evento: string;
      valor: number;
      tratamento: Record<string, boolean>;
      baseCalculo: number | null;
    }[];
    bases: { inss: number; irrf: number; fgts: number };
    liquido: number;
  }[];
  totais: { proventos: number; deducoes: number; liquido: number };
};

const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha/competencias';
const EXPORTA = '/folha/exportacao';
const BOM = String.fromCharCode(0xfeff);
const CABECALHO = 'empresa,competencia,vinculo,codigo,evento,valor,base';
const NOME_1 = 'Maria Folha Sigilosa';
const NOME_2 = 'Joao Folha Sigiloso';
const CPF_1 = '52998224725';
const EMAIL_1 = 'maria.sigilosa@teste.com';

let app: NestExpressApplication;
let escritorios: string[];
let escritorioA: string;
let escritorioB: string;
let escritorioC: string;
let adminA: Sessao;
let analistaA: Sessao;
let analistaLimite: Sessao;
let adminB: Sessao;
let adminC: Sessao;
let empresaId: string;
let empresaVaziaId: string;
let vinculo1Id: string;
let vinculo2Id: string;
let pessoa1Id: string;
let competenciaId: string;
let competenciaCalculadaId: string;
let competenciaVaziaId: string;
let competenciaReabrirId: string;
let arquivosIniciais: Arquivos;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(metodo: 'post', url: string, sessao: Sessao, corpo = {}) {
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

function exportar(
  sessao: Sessao,
  empresaClienteId: string,
  competencia: string,
) {
  return enviar('post', EXPORTA, sessao, { empresaClienteId, competencia });
}

async function criarVinculo(
  escritorio: string,
  usuarioId: string,
  empresa: string,
  nome: string,
  cpf: string | null,
  email: string | null,
): Promise<{ vinculoId: string; pessoaId: string }> {
  return tenant.run(
    escritorio,
    async (tx) => {
      const pessoaId = (
        await app
          .get(PessoasService, { strict: false })
          .criar(escritorio, usuarioId, nome)
      ).id;
      const pessoa = await tx.pessoa.update({
        where: { id: pessoaId },
        data: { cpf, email },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId: escritorio,
          empresaClienteId: empresa,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
      await tx.jornadaVinculo.create({
        data: {
          escritorioId: escritorio,
          vinculoId: vinculo.id,
          entradaPrevistaMin: 540,
          jornadaDiariaMin: 480,
          diasUteis: 62,
        },
      });
      return { vinculoId: vinculo.id, pessoaId: pessoa.id };
    },
    { usuarioId },
  );
}

async function criarEmpresa(
  escritorio: string,
  usuarioId: string,
  nome: string,
  cnpj: string,
): Promise<string> {
  return tenant.run(
    escritorio,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId: escritorio, nome, cnpj },
      });
      return empresa.id;
    },
    { usuarioId },
  );
}

async function criarCompetencia(
  sessao: Sessao,
  empresa: string,
  mes: number,
): Promise<string> {
  const res = await enviar('post', caminho, sessao, {
    empresaClienteId: empresa,
    ano: 2026,
    mes,
  }).expect(201);
  return (res.body as { id: string }).id;
}

async function fecharCompetencia(sessao: Sessao, id: string): Promise<void> {
  await enviar('post', `${caminho}/${id}/consolidar`, sessao).expect(201);
  await enviar('post', `${caminho}/${id}/calcular`, sessao).expect(201);
  await enviar('post', `${caminho}/${id}/fechar`, sessao).expect(201);
}

async function linhasDaApi(sessao: Sessao, id: string): Promise<Linha[]> {
  const res = await ler(`${caminho}/${id}/linhas`, sessao).expect(200);
  return (res.body as { linhas: Linha[] }).linhas;
}

function lerCanonico(texto: string): Canonico {
  return JSON.parse(texto) as Canonico;
}

function csvLinhas(csv: string): string[][] {
  return csv
    .slice(BOM.length)
    .split('\r\n')
    .filter((l) => l.length > 0)
    .map((l) => l.split(','));
}

beforeAll(async () => {
  app = await criarApp();
  const sufixo = randomUUID().slice(0, 8);
  escritorioA = await criarEscritorio('Exportacao Folha A');
  escritorioB = await criarEscritorio('Exportacao Folha B');
  escritorioC = await criarEscritorio('Exportacao Folha C');
  escritorios = [escritorioA, escritorioB, escritorioC];
  const usuarioAdminA = await criarUsuario(escritorioA, {
    nome: 'Admin A',
    email: `expf-admin-${sufixo}@teste.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(escritorioA, {
    nome: 'Analista A',
    email: `expf-ana-${sufixo}@teste.com`,
    papel: 'ANALISTA',
  });
  await criarUsuario(escritorioA, {
    nome: 'Analista Limite',
    email: `expf-lim-${sufixo}@teste.com`,
    papel: 'ANALISTA',
  });
  const usuarioAdminB = await criarUsuario(escritorioB, {
    nome: 'Admin B',
    email: `expf-adminb-${sufixo}@teste.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(escritorioC, {
    nome: 'Admin C',
    email: `expf-adminc-${sufixo}@teste.com`,
    papel: 'ADMIN',
  });
  const atorA = { escritorioId: escritorioA, usuarioId: usuarioAdminA.id };
  for (const ator of [
    atorA,
    { escritorioId: escritorioB, usuarioId: usuarioAdminB.id },
  ]) {
    await tenant.run(
      ator.escritorioId,
      async (tx) => {
        for (const modulo of ['PESSOAS', 'PONTO', 'FOLHA'] as const) {
          await modulos.ligar(tx, ator, modulo);
        }
      },
      { usuarioId: ator.usuarioId },
    );
  }
  empresaId = await criarEmpresa(
    escritorioA,
    atorA.usuarioId,
    'Empresa Exportacao Folha',
    '11222333000181',
  );
  empresaVaziaId = await criarEmpresa(
    escritorioA,
    atorA.usuarioId,
    'Empresa Sem Vinculos',
    '11222333000262',
  );
  const v1 = await criarVinculo(
    escritorioA,
    atorA.usuarioId,
    empresaId,
    NOME_1,
    CPF_1,
    EMAIL_1,
  );
  const v2 = await criarVinculo(
    escritorioA,
    atorA.usuarioId,
    empresaId,
    NOME_2,
    null,
    null,
  );
  vinculo1Id = v1.vinculoId;
  vinculo2Id = v2.vinculoId;
  pessoa1Id = v1.pessoaId;
  adminA = await entrar(`expf-admin-${sufixo}@teste.com`);
  analistaA = await entrar(`expf-ana-${sufixo}@teste.com`);
  analistaLimite = await entrar(`expf-lim-${sufixo}@teste.com`);
  adminB = await entrar(`expf-adminb-${sufixo}@teste.com`);
  adminC = await entrar(`expf-adminc-${sufixo}@teste.com`);

  for (const [vinculoId, salario] of [
    [vinculo1Id, 500_000],
    [vinculo2Id, 300_000],
  ] as const) {
    await request(app.getHttpServer())
      .put(`/folha/mestres/${vinculoId}`)
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', adminA.cookie)
      .set('x-csrf-token', adminA.csrf)
      .send({
        cbo: '415105',
        salario: { valorCentavos: salario, desde: '2025-01-02' },
      })
      .expect(200);
  }

  competenciaId = await criarCompetencia(adminA, empresaId, 3);
  competenciaCalculadaId = await criarCompetencia(adminA, empresaId, 4);
  competenciaVaziaId = await criarCompetencia(adminA, empresaVaziaId, 3);
  competenciaReabrirId = await criarCompetencia(adminA, empresaId, 5);
  await fecharCompetencia(adminA, competenciaId);
  await fecharCompetencia(adminA, competenciaVaziaId);
  await enviar(
    'post',
    `${caminho}/${competenciaCalculadaId}/consolidar`,
    adminA,
  ).expect(201);
  await enviar(
    'post',
    `${caminho}/${competenciaCalculadaId}/calcular`,
    adminA,
  ).expect(201);
  arquivosIniciais = (
    await exportar(analistaA, empresaId, '2026-03').expect(200)
  ).body as Arquivos;
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('exportacao canonica da folha: estado e formato', () => {
  it('competencia CALCULADA: 422 competencia nao fechada', async () => {
    const res = await exportar(analistaA, empresaId, '2026-04').expect(422);
    expect((res.body as { message?: string }).message).toBe(
      'competencia nao fechada',
    );
    expect(res.body).not.toHaveProperty('json');
  });

  it('competencia FECHADA: 200 com json e csv como strings, sem cache', async () => {
    const res = await exportar(analistaA, empresaId, '2026-03').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.body as Arquivos;
    expect(typeof body.json).toBe('string');
    expect(typeof body.csv).toBe('string');
    expect(lerCanonico(body.json).competencia).toBe('2026-03');
    expect(body.csv.startsWith(BOM + CABECALHO + '\r\n')).toBe(true);
  });

  it('empresa sem linhas fechadas: 200 com linhas vazias e csv so com cabecalho', async () => {
    const res = await exportar(analistaA, empresaVaziaId, '2026-03').expect(
      200,
    );
    const body = res.body as Arquivos;
    expect(lerCanonico(body.json).linhas).toEqual([]);
    expect(body.csv).toBe(BOM + CABECALHO + '\r\n');
  });

  it('competencia inexistente para a empresa: 404 competencia nao encontrada', async () => {
    const res = await exportar(analistaA, empresaId, '2025-12').expect(404);
    expect((res.body as { message?: string }).message).toBe(
      'competencia nao encontrada',
    );
  });

  it('corpo invalido: competencia 2026-13 e campo extra dao 400', async () => {
    await exportar(analistaA, empresaId, '2026-13').expect(400);
    await enviar('post', EXPORTA, analistaA, {
      empresaClienteId: empresaId,
      competencia: '2026-03',
      extra: 1,
    }).expect(400);
  });
});

describe('valores batem com GET linhas e entre JSON e CSV', () => {
  it('cada linha do JSON bate com GET linhas: liquido, bases, avisos e calculadaEm', async () => {
    const json = lerCanonico(arquivosIniciais.json);
    const api = await linhasDaApi(analistaA, competenciaId);
    expect(json.linhas).toHaveLength(api.length);
    for (const linhaApi of api) {
      const linhaJson = json.linhas.find(
        (l) => l.vinculoId === linhaApi.vinculoId,
      );
      expect(linhaJson).toBeDefined();
      expect(linhaJson!.liquido).toBe(linhaApi.liquido);
      expect(linhaJson!.bases).toEqual({
        inss: linhaApi.baseInss,
        irrf: linhaApi.baseIrrf,
        fgts: linhaApi.baseFgts,
      });
      expect(linhaJson!.avisos).toEqual(linhaApi.avisos);
      expect(linhaJson!.calculadaEm).toBe(linhaApi.calculadaEm);
    }
  });

  it('verbas na MESMA ORDEM do GET linhas, verba a verba, com valor e baseCalculo', async () => {
    const json = lerCanonico(arquivosIniciais.json);
    const api = await linhasDaApi(analistaA, competenciaId);
    for (const linhaApi of api) {
      const linhaJson = json.linhas.find(
        (l) => l.vinculoId === linhaApi.vinculoId,
      )!;
      expect(
        linhaJson.verbas.map((v) => ({
          codigo: v.codigo,
          evento: v.evento,
          valor: v.valor,
          baseCalculo: v.baseCalculo,
        })),
      ).toEqual(
        linhaApi.verbas.map((v) => ({
          codigo: v.codigo,
          evento: v.evento,
          valor: v.valor,
          baseCalculo: v.base,
        })),
      );
    }
  });

  it('o CSV tem uma linha por verba e a soma por evento bate com os totais do JSON', () => {
    const json = lerCanonico(arquivosIniciais.json);
    const linhas = csvLinhas(arquivosIniciais.csv).slice(1);
    const verbasJson = json.linhas.reduce((n, l) => n + l.verbas.length, 0);
    expect(linhas).toHaveLength(verbasJson);
    const soma = (evento: string) =>
      linhas
        .filter((c) => c[4] === evento)
        .reduce((t, c) => t + Number(c[5]), 0);
    expect(soma('PROVENTO')).toBe(json.totais.proventos);
    expect(soma('DEDUCAO')).toBe(json.totais.deducoes);
    expect(json.totais.liquido).toBe(
      json.linhas.reduce((t, l) => t + l.liquido, 0),
    );
  });

  it('o CSV traz a base da verba conforme o tratamento gravado', () => {
    const linhas = csvLinhas(arquivosIniciais.csv).slice(1);
    const salario = linhas.find(
      (c) => c[2] === vinculo1Id && c[3] === 'SALARIO_BASE',
    );
    expect(salario?.[6]).toBe('inss');
    const inss = linhas.find((c) => c[2] === vinculo1Id && c[3] === 'INSS');
    expect(inss?.[6]).toBe('');
  });

  it('o arquivo nao traz nome, CPF nem e-mail da pessoa (so ids)', () => {
    for (const texto of [arquivosIniciais.json, arquivosIniciais.csv]) {
      expect(texto).not.toContain(NOME_1);
      expect(texto).not.toContain(NOME_2);
      expect(texto).not.toContain(CPF_1);
      expect(texto).not.toContain(EMAIL_1);
    }
    const json = lerCanonico(arquivosIniciais.json);
    expect(json.linhas.map((l) => l.pessoaId)).toContain(pessoa1Id);
  });

  it('determinismo: duas chamadas dao o mesmo texto; fechadaEm e o gravado no banco', async () => {
    const segunda = (
      await exportar(analistaA, empresaId, '2026-03').expect(200)
    ).body as Arquivos;
    expect(segunda).toEqual(arquivosIniciais);
    const gravada = await tenant.run(escritorioA, (tx) =>
      tx.competenciaFolha.findUnique({
        where: { id: competenciaId },
        select: { fechadaEm: true },
      }),
    );
    expect(lerCanonico(segunda.json).fechadaEm).toBe(
      gravada?.fechadaEm?.toISOString(),
    );
  });
});

describe('papeis, isolamento e modulo', () => {
  it('ADMIN exporta (200)', async () => {
    await exportar(adminA, empresaId, '2026-03').expect(200);
  });

  it('escritorio B nao exporta a empresa do A: 404 e nenhuma auditoria do A', async () => {
    const antes = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.count({
        where: { alvo: `CompetenciaFolha:${competenciaId}`, acao: 'EXPOROU' },
      }),
    );
    const res = await exportar(adminB, empresaId, '2026-03').expect(404);
    expect((res.body as { message?: string }).message).toBe(
      'empresa nao encontrada',
    );
    const depois = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.count({
        where: { alvo: `CompetenciaFolha:${competenciaId}`, acao: 'EXPOROU' },
      }),
    );
    expect(depois).toBe(antes);
  });

  it('escritorio sem modulo FOLHA: 403', async () => {
    await exportar(adminC, empresaId, '2026-03').expect(403);
  });

  it('auditoria EXPOROU gravada com alvo CompetenciaFolha:<id>, sem valor de campo', async () => {
    const linhas = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.findMany({
        where: { alvo: `CompetenciaFolha:${competenciaId}`, acao: 'EXPOROU' },
      }),
    );
    expect(linhas.length).toBeGreaterThanOrEqual(2);
    for (const linha of linhas) {
      expect(linha.alvo).toBe(`CompetenciaFolha:${competenciaId}`);
      const texto = JSON.stringify(linha);
      expect(texto).not.toContain(NOME_1);
      expect(texto).not.toContain(CPF_1);
      expect(texto).not.toContain('500000');
    }
  });
});

describe('limite de exportacoes por usuario', () => {
  it('31a exportacao da folha do mesmo usuario: 429 com Retry-After e mensagem fixa', async () => {
    for (let i = 0; i < 30; i++) {
      await exportar(analistaLimite, empresaId, '2026-03').expect(200);
    }
    const res = await exportar(analistaLimite, empresaId, '2026-03').expect(
      429,
    );
    expect(res.headers['retry-after']).toMatch(/^\d+$/);
    expect(res.body).toEqual({
      statusCode: 429,
      message: 'Muitas tentativas. Tente mais tarde.',
    });
  });

  it('o usuario do mesmo escritorio que nao estourou continua exportando', async () => {
    await exportar(analistaA, empresaId, '2026-03').expect(200);
  });
});

describe('falha da auditoria dentro da transacao', () => {
  it('auditoria EXPOROU falha: 5xx, nenhum arquivo no corpo, nenhum EXPOROU gravado', async () => {
    const alvo = `CompetenciaFolha:${competenciaId}`;
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION falha_auditoria_folha_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."alvo" = '${alvo}' AND NEW."acao" = 'EXPOROU' THEN RAISE EXCEPTION 'falha injetada'; END IF; RETURN NEW; END $$`,
      );
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER falha_auditoria_folha_teste BEFORE INSERT ON "Auditoria" FOR EACH ROW EXECUTE FUNCTION falha_auditoria_folha_teste()',
      );
    });
    const antes = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.count({ where: { alvo, acao: 'EXPOROU' } }),
    );
    let res: request.Response;
    try {
      res = await exportar(adminA, empresaId, '2026-03');
    } finally {
      await comoOwner(async (tx) => {
        await tx.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS falha_auditoria_folha_teste ON "Auditoria"',
        );
        await tx.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS falha_auditoria_folha_teste()',
        );
      });
    }
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(res.body).not.toHaveProperty('json');
    expect(res.body).not.toHaveProperty('csv');
    expect(res.text).not.toContain(NOME_1);
    const depois = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.count({ where: { alvo, acao: 'EXPOROU' } }),
    );
    expect(depois).toBe(antes);
  });
});

describe('reabrir, recalcular e fechar de novo', () => {
  it('o arquivo novo reflete o recalculo da competencia reaberta', async () => {
    await fecharCompetencia(adminA, competenciaReabrirId);
    const antes = (await exportar(analistaA, empresaId, '2026-05').expect(200))
      .body as Arquivos;
    expect(
      lerCanonico(antes.json).linhas.every((l: { verbas: unknown[] }) =>
        l.verbas.every(
          (v) => (v as { codigo: string }).codigo !== 'ADIANTAMENTO',
        ),
      ),
    ).toBe(true);

    await enviar('post', `${caminho}/${competenciaReabrirId}/reabrir`, adminA, {
      motivo: 'adiantamento lancado no teste e2e',
    }).expect(201);
    await enviar(
      'post',
      `${caminho}/${competenciaReabrirId}/adiantamentos`,
      adminA,
      {
        vinculoId: vinculo1Id,
        valorCentavos: 100_000,
      },
    ).expect(201);
    await enviar(
      'post',
      `${caminho}/${competenciaReabrirId}/calcular`,
      adminA,
    ).expect(201);
    await enviar(
      'post',
      `${caminho}/${competenciaReabrirId}/fechar`,
      adminA,
    ).expect(201);

    const depois = (await exportar(analistaA, empresaId, '2026-05').expect(200))
      .body as Arquivos;
    const json = lerCanonico(depois.json);
    const linha = json.linhas.find((l) => l.vinculoId === vinculo1Id);
    expect(linha?.verbas.find((v) => v.codigo === 'ADIANTAMENTO')?.valor).toBe(
      100_000,
    );
    expect(depois.csv).toContain(`${vinculo1Id},ADIANTAMENTO,DEDUCAO,100000,`);
    expect(depois.json).not.toBe(antes.json);
  });
});
