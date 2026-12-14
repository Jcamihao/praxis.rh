import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  cookiesSessao,
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// HTTP real + banco real: aviso previo como objeto (item 8a dos conectores).
type Sessao = { cookie: string; csrf: string };
type AvisoResp = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: string;
  fim: string;
  reducao: string;
};

const sufixo = randomUUID().slice(0, 8);
const modulos = new ModulosService(new AuditoriaService());
const ADMISSAO = '2024-01-10';
const DESLIGAMENTO = '2026-06-30';
// 2 anos completos de casa: limite de 36 dias corridos.
const AVISO_OK = {
  tipo: 'TRABALHADO',
  inicio: '2026-06-01',
  fim: '2026-07-06',
  reducao: 'SETE_DIAS_CORRIDOS',
};

let A: string;
let B: string;
let app: NestExpressApplication;
let usuarioA: string;
let empresaA: string;
let admA: Sessao;
let anaA: Sessao;
let admB: Sessao;

const corpo = <T>(r: { body: unknown }): T => r.body as T;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const patch = (s: Sessao, id: string, dados: object) =>
  request(app.getHttpServer())
    .patch(`/vinculos/${id}`)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(dados);

const lerAviso = (s: Sessao, id: string) =>
  request(app.getHttpServer())
    .get(`/vinculos/${id}/aviso-previo`)
    .set('Cookie', s.cookie);

async function criarVinculo(): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(A, async (tx) => {
    await tx.pessoa.create({
      data: { id: pessoaId, escritorioId: A, nome: 'Pessoa Aviso' },
    });
    await tx.vinculo.create({
      data: {
        id,
        escritorioId: A,
        pessoaId,
        empresaClienteId: empresaA,
        cargo: 'Analista',
        dataAdmissao: new Date(`${ADMISSAO}T00:00:00Z`),
        criadoPorId: usuarioA,
      },
    });
  });
  return id;
}

async function avisosNoBanco(vinculoId: string) {
  return comoOwner(
    (tx) =>
      tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "AvisoPrevio" WHERE "vinculoId" = ${vinculoId}`,
    A,
  );
}

async function desligadoNoBanco(vinculoId: string): Promise<boolean> {
  const l = await tenant.run(A, (tx) =>
    tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId: A },
      select: { dataDesligamento: true },
    }),
  );
  return l?.dataDesligamento != null;
}

async function acoes(recurso: string, alvoContem: string[]): Promise<string[]> {
  const linhas = await tenant.run(A, (tx) =>
    tx.auditoria.findMany({ orderBy: { em: 'asc' } }),
  );
  return linhas
    .filter(
      (l) =>
        l.alvo.startsWith(recurso) &&
        alvoContem.some((id) => l.alvo.includes(id)),
    )
    .map((l) => l.acao);
}

beforeAll(async () => {
  const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
  const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
  const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
  A = await criarEscritorio('Aviso A');
  B = await criarEscritorio('Aviso B');
  usuarioA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdmA, papel: 'ADMIN' })
  ).id;
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA, papel: 'ANALISTA' });
  const usuarioB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    A,
    async (tx) => {
      await modulos.ligar(
        tx,
        { escritorioId: A, usuarioId: usuarioA },
        'PESSOAS',
      );
      empresaA = (
        await tx.empresaCliente.create({
          data: {
            escritorioId: A,
            nome: 'Empresa Aviso',
            cnpj: '11222333000247',
          },
        })
      ).id;
    },
    { usuarioId: usuarioA },
  );
  await tenant.run(
    B,
    (tx) =>
      modulos.ligar(tx, { escritorioId: B, usuarioId: usuarioB }, 'PESSOAS'),
    { usuarioId: usuarioB },
  );
  app = await criarApp();
  admA = await sessaoDe(emailAdmA);
  anaA = await sessaoDe(emailAnaA);
  admB = await sessaoDe(emailAdmB);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('aviso previo no desligamento', () => {
  it('desliga com aviso: grava na mesma transacao, devolve no PATCH, le por GET (ADMIN e ANALISTA) e audita CRIOU', async () => {
    const id = await criarVinculo();
    const res = await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(200);
    const dto = corpo<{ avisoPrevio: AvisoResp; dataDesligamento: string }>(
      res,
    );
    expect(dto.dataDesligamento).toBe(DESLIGAMENTO);
    expect(dto.avisoPrevio).toMatchObject({ vinculoId: id, ...AVISO_OK });
    for (const s of [admA, anaA]) {
      const lido = corpo<AvisoResp>(await lerAviso(s, id).expect(200));
      expect(lido).toMatchObject({ id: dto.avisoPrevio.id, ...AVISO_OK });
    }
    expect(await acoes('AvisoPrevio', [dto.avisoPrevio.id])).toEqual(['CRIOU']);
  });

  it('sem aviso o desligamento segue valido e GET do aviso da 404', async () => {
    const id = await criarVinculo();
    await patch(admA, id, { dataDesligamento: DESLIGAMENTO }).expect(200);
    expect(await desligadoNoBanco(id)).toBe(true);
    await lerAviso(admA, id).expect(404);
  });

  it('reducao omitida vira NENHUMA', async () => {
    const id = await criarVinculo();
    const semReducao = {
      tipo: AVISO_OK.tipo,
      inicio: AVISO_OK.inicio,
      fim: AVISO_OK.fim,
    };
    const res = await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: semReducao,
    }).expect(200);
    expect(corpo<{ avisoPrevio: AvisoResp }>(res).avisoPrevio.reducao).toBe(
      'NENHUMA',
    );
  });

  it('aviso acima do limite: 422 e NADA e gravado (vinculo continua ativo, sem aviso)', async () => {
    const id = await criarVinculo();
    const res = await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: { ...AVISO_OK, fim: '2026-07-07' },
    }).expect(422);
    expect(corpo<{ message: string }>(res).message).toBe(
      'aviso previo acima do limite legal',
    );
    expect(await desligadoNoBanco(id)).toBe(false);
    expect(await avisosNoBanco(id)).toHaveLength(0);
  });

  it.each([
    [
      'fim antes do inicio',
      { ...AVISO_OK, inicio: '2026-06-10', fim: '2026-06-09' },
    ],
    [
      'inicio antes da admissao',
      { ...AVISO_OK, inicio: '2024-01-09', fim: '2024-01-20' },
    ],
    ['reducao no indenizado', { ...AVISO_OK, tipo: 'INDENIZADO' }],
    ['tipo invalido', { ...AVISO_OK, tipo: 'OUTRO' }],
    ['data malformada', { ...AVISO_OK, inicio: '01/06/2026' }],
    ['dia civil inexistente', { ...AVISO_OK, inicio: '2026-02-30' }],
  ])('400: %s', async (_nome, aviso) => {
    const id = await criarVinculo();
    await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: aviso,
    }).expect(400);
    expect(await desligadoNoBanco(id)).toBe(false);
    expect(await avisosNoBanco(id)).toHaveLength(0);
  });

  it('aviso sem dataDesligamento (ou com null): 400', async () => {
    const id = await criarVinculo();
    await patch(admA, id, { cargo: 'Outro', avisoPrevio: AVISO_OK }).expect(
      400,
    );
    await patch(admA, id, {
      dataDesligamento: null,
      avisoPrevio: AVISO_OK,
    }).expect(400);
    expect(await avisosNoBanco(id)).toHaveLength(0);
  });

  it('novo aviso no mesmo vinculo substitui o anterior (1 linha) e audita ALTEROU', async () => {
    const id = await criarVinculo();
    await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(200);
    const res = await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: {
        tipo: 'INDENIZADO',
        inicio: '2026-06-30',
        fim: '2026-07-29',
        reducao: 'NENHUMA',
      },
    }).expect(200);
    const novo = corpo<{ avisoPrevio: AvisoResp }>(res).avisoPrevio;
    expect(await avisosNoBanco(id)).toHaveLength(1);
    expect(
      corpo<AvisoResp>(await lerAviso(admA, id).expect(200)),
    ).toMatchObject({
      id: novo.id,
      tipo: 'INDENIZADO',
    });
    expect(await acoes('AvisoPrevio', [novo.id])).toEqual(['ALTEROU']);
  });

  it('mudar so a data do desligamento (sem aviso no corpo) mantem o aviso', async () => {
    const id = await criarVinculo();
    await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(200);
    await patch(admA, id, { dataDesligamento: '2026-07-06' }).expect(200);
    await lerAviso(admA, id).expect(200);
  });

  it('reabrir o vinculo (dataDesligamento null) remove o aviso e audita EXCLUIU', async () => {
    const id = await criarVinculo();
    await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(200);
    await patch(admA, id, { dataDesligamento: null }).expect(200);
    await lerAviso(admA, id).expect(404);
    expect(await avisosNoBanco(id)).toHaveLength(0);
    expect(await acoes('AvisoPrevio', [id])).toEqual(['EXCLUIU']);
  });

  it('reabrir vinculo que nao tinha aviso nao audita EXCLUIU', async () => {
    const id = await criarVinculo();
    await patch(admA, id, { dataDesligamento: DESLIGAMENTO }).expect(200);
    await patch(admA, id, { dataDesligamento: null }).expect(200);
    expect(await acoes('AvisoPrevio', [id])).toEqual([]);
  });

  it('isolamento: outro escritorio nao le (404) nem grava (404) aviso do vinculo', async () => {
    const id = await criarVinculo();
    await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(200);
    await lerAviso(admB, id).expect(404);
    await patch(admB, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(404);
    expect(await avisosNoBanco(id)).toHaveLength(1);
    const deB = await tenant.run(B, (tx) => tx.avisoPrevio.count());
    expect(deB).toBe(0);
  });

  it('banco: CHECKs e unicidade valem mesmo fora do app; app nao faz UPDATE', async () => {
    const id = await criarVinculo();
    await patch(admA, id, {
      dataDesligamento: DESLIGAMENTO,
      avisoPrevio: AVISO_OK,
    }).expect(200);
    const insere = (
      tipo: string,
      reducao: string,
      inicio: string,
      fim: string,
    ) =>
      comoOwner(
        (tx) =>
          tx.$executeRawUnsafe(
            `INSERT INTO "AvisoPrevio" ("id","escritorioId","vinculoId","tipo","inicio","fim","reducao","criadoPorId") VALUES (gen_random_uuid()::text, $1, $2, $3, $4::date, $5::date, $6, $7)`,
            A,
            id,
            tipo,
            inicio,
            fim,
            reducao,
            usuarioA,
          ),
        A,
      );
    // ja existe um para o vinculo: unicidade
    await expect(
      insere('TRABALHADO', 'NENHUMA', '2026-06-01', '2026-06-10'),
    ).rejects.toThrow();
    const outro = await criarVinculo();
    const insereOutro = (
      tipo: string,
      reducao: string,
      inicio: string,
      fim: string,
    ) =>
      comoOwner(
        (tx) =>
          tx.$executeRawUnsafe(
            `INSERT INTO "AvisoPrevio" ("id","escritorioId","vinculoId","tipo","inicio","fim","reducao","criadoPorId") VALUES (gen_random_uuid()::text, $1, $2, $3, $4::date, $5::date, $6, $7)`,
            A,
            outro,
            tipo,
            inicio,
            fim,
            reducao,
            usuarioA,
          ),
        A,
      );
    await expect(
      insereOutro('QUALQUER', 'NENHUMA', '2026-06-01', '2026-06-10'),
    ).rejects.toThrow();
    await expect(
      insereOutro('TRABALHADO', 'XX', '2026-06-01', '2026-06-10'),
    ).rejects.toThrow();
    await expect(
      insereOutro('TRABALHADO', 'NENHUMA', '2026-06-10', '2026-06-01'),
    ).rejects.toThrow();
    await expect(
      insereOutro(
        'INDENIZADO',
        'SETE_DIAS_CORRIDOS',
        '2026-06-01',
        '2026-06-10',
      ),
    ).rejects.toThrow();
    await expect(
      tenant.run(A, (tx) =>
        tx.$executeRawUnsafe(
          `UPDATE "AvisoPrevio" SET "tipo" = 'INDENIZADO' WHERE "vinculoId" = $1`,
          id,
        ),
      ),
    ).rejects.toThrow();
  });
});
