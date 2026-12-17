import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo, somarDias } from '../src/comum/datas';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// HTTP real da conferencia antes do fechamento (DP fase 3, bloco G). O relogio e o de
// verdade: a competencia testada e a do dia (ou a anterior quando hoje-12 cai fora dela,
// p.ex. nos 12 primeiros dias do mes) para o desligamento atrasado entrar na janela.
const sufixo = randomUUID().slice(0, 8);
const emailAdmH = `adm-hc-${sufixo}@escritorio.com`;
const emailAdmF = `adm-fc-${sufixo}@escritorio.com`;
const emailAdmS = `adm-sc-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());

const HOJE = hojeEmSaoPaulo();
// O scorecard e sempre lido na competencia corrente. O desligamento atrasado (12 dias) e
// pego pela janela propria de 30 dias atras de hoje (art. 477), nao pela competencia.
const COMPETENCIA = HOJE.slice(0, 7);
const DESLIGAMENTO_ATRASADO = somarDias(HOJE, -12);

let H: string; // DP + PESSOAS, sem FOLHA
let F: string; // DP + PESSOAS + FOLHA
let S: string; // sem DP (403)
let empresaH: string; // empresa com problemas (ativo sem ASO + desligamento atrasado)
let empresaLimpa: string; // sem vinculo algum: fechamento administrativo no prazo
let empresaF: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

const enviar = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send({});

const scorecard = (s: Sessao, empresaId: string, competencia = COMPETENCIA) =>
  ler(s, `/dp/conferencia/${empresaId}/${competencia}`);

const registrar = (s: Sessao, empresaId: string, competencia = COMPETENCIA) =>
  enviar(s, `/dp/conferencia/${empresaId}/${competencia}/registro`);

const indicadores = (s: Sessao, empresaId: string, query = '') =>
  ler(s, `/dp/conferencia/${empresaId}/indicadores${query}`);

async function criarVinculo(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  nome: string,
  dataDesligamento: string | null,
): Promise<string> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          dataDesligamento: dataDesligamento
            ? new Date(`${dataDesligamento}T00:00:00Z`)
            : null,
          criadoPorId: usuarioId,
        },
      });
      return vinculo.id;
    },
    { usuarioId },
  );
}

async function trilha(): Promise<{ acao: string; alvo: string }[]> {
  return tenant.run(H, (tx) =>
    tx.auditoria.findMany({
      where: { escritorioId: H, alvo: { startsWith: 'IndicadorMes:' } },
      select: { acao: true, alvo: true },
    }),
  );
}

const contagemRegistros = (empresaClienteId: string, escritorioId = H) =>
  tenant.run(escritorioId, (tx) =>
    tx.indicadorMes.count({ where: { escritorioId, empresaClienteId } }),
  );

let admH: Sessao;
let admF: Sessao;

beforeAll(async () => {
  app = await criarApp();
  H = await criarEscritorio(`HC-${sufixo}`);
  F = await criarEscritorio(`FC-${sufixo}`);
  S = await criarEscritorio(`SC-${sufixo}`);
  const admHId = (
    await criarUsuario(H, { nome: 'Adm H', email: emailAdmH, papel: 'ADMIN' })
  ).id;
  const admFId = (
    await criarUsuario(F, { nome: 'Adm F', email: emailAdmF, papel: 'ADMIN' })
  ).id;
  const admSId = (
    await criarUsuario(S, { nome: 'Adm S', email: emailAdmS, papel: 'ADMIN' })
  ).id;
  for (const [esc, usu, mods] of [
    [H, admHId, ['PESSOAS', 'DP']],
    [F, admFId, ['PESSOAS', 'FOLHA', 'DP']],
    [S, admSId, ['PESSOAS']],
  ] as const) {
    await tenant.run(
      esc,
      async (tx) => {
        for (const m of mods) {
          await modulos.ligar(tx, { escritorioId: esc, usuarioId: usu }, m);
        }
      },
      { usuarioId: usu },
    );
  }
  const criarEmpresa = async (
    escritorioId: string,
    usuarioId: string,
    nome: string,
    cnpj: string,
  ) =>
    tenant.run(
      escritorioId,
      (tx) =>
        tx.empresaCliente.create({
          data: { id: randomUUID(), escritorioId, nome, cnpj },
        }),
      { usuarioId },
    );
  empresaH = (
    await criarEmpresa(H, admHId, 'Empresa Conferencia', '11222333000400')
  ).id;
  empresaLimpa = (
    await criarEmpresa(H, admHId, 'Empresa Limpa', '11222333000419')
  ).id;
  empresaF = (await criarEmpresa(F, admFId, 'Empresa Folha', '11222333000427'))
    .id;
  // Ativo sem ASO (AVISO) e desligado ha 12 dias (BLOQUEIO, CLT art. 477).
  await criarVinculo(H, admHId, empresaH, 'Ativo Sem ASO', null);
  await criarVinculo(
    H,
    admHId,
    empresaH,
    'Desligado Atrasado',
    DESLIGAMENTO_ATRASADO,
  );
  admH = await sessaoDe(emailAdmH);
  admF = await sessaoDe(emailAdmF);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([H, F, S]);
  await prisma.$disconnect();
});

describe('gate e validacoes', () => {
  it('exige modulo DP', async () => {
    const sS = await sessaoDe(emailAdmS);
    const r = await ler(
      sS,
      `/dp/conferencia/${empresaH}/${COMPETENCIA}`,
    ).expect(403);
    expect(corpoDe(r).message).toBe('Modulo nao contratado');
  });

  it('competencia invalida: 400; empresa alheia ou inexistente: 404', async () => {
    await scorecard(admH, empresaH, '2026-13').expect(400);
    await scorecard(admH, empresaH, '202612').expect(400);
    await scorecard(admF, empresaH).expect(404);
    await scorecard(admH, randomUUID()).expect(404);
  });
});

describe('scorecard ao vivo', () => {
  it('classifica sem ASO (AVISO) e rescisao atrasada (BLOQUEIO)', async () => {
    const corpo = corpoDe(await scorecard(admH, empresaH).expect(200));
    expect(corpo).toMatchObject({
      empresaClienteId: empresaH,
      competencia: COMPETENCIA,
    });
    expect(corpo.resumo).toMatchObject({ bloqueios: 1, avisos: 1, total: 2 });
    const checagens = corpo.checagens as Record<string, unknown>[];
    expect(checagens[0]).toMatchObject({
      codigo: 'DESLIGAMENTO_PAGAMENTO_ATRASADO',
      severidade: 'BLOQUEIO',
    });
    expect(checagens[1]).toMatchObject({
      codigo: 'SEM_ASO_VALIDO',
      severidade: 'AVISO',
    });
  });

  it('leitura nao grava indicador', async () => {
    expect(await contagemRegistros(empresaH)).toBe(0);
  });

  it('empresa sem vinculo fica limpa (scorecard por empresa)', async () => {
    const corpo = corpoDe(await scorecard(admH, empresaLimpa).expect(200));
    expect(corpo.resumo).toEqual({ total: 0, bloqueios: 0, avisos: 0 });
    expect(corpo.checagens).toEqual([]);
  });

  it('com FOLHA: ativo sem mestre e BLOQUEIO', async () => {
    const admFId = (await tenant.run(F, (tx) =>
      tx.usuario.findFirst({ where: { escritorioId: F, email: emailAdmF } }),
    ))!.id;
    await criarVinculo(F, admFId, empresaF, 'Ativo Sem Mestre', null);
    const corpo = corpoDe(await scorecard(admF, empresaF).expect(200));
    const checagens = corpo.checagens as Record<string, unknown>[];
    expect(checagens.map((c) => c.codigo)).toContain('SEM_MESTRE_FOLHA');
    expect(
      (corpo.resumo as Record<string, unknown>).bloqueios,
    ).toBeGreaterThanOrEqual(1);
  });
});

describe('registro do retrato', () => {
  it('POST grava IndicadorMes, audita e congela o retrato', async () => {
    // "Pendencias abertas ao fechar": so as da empresa ainda abertas contam.
    const criarPendencia = (
      estado: string,
      empresaClienteId: string,
    ): Promise<unknown> =>
      tenant.run(H, (tx) =>
        tx.pendenciaRegra.create({
          data: {
            escritorioId: H,
            empresaClienteId,
            origem: 'CHECKLIST_PASSO_VENCIDO',
            chave: `CONF:${sufixo}:${randomUUID().slice(0, 8)}`,
            titulo: 'Pendencia de teste da conferencia',
            venceEm: new Date(`${HOJE}T00:00:00Z`),
            estado,
            resolvidoEm:
              estado === 'RESOLVIDA' ? new Date(`${HOJE}T12:00:00Z`) : null,
          },
        }),
      );
    await criarPendencia('SUGERIDA', empresaH);
    await criarPendencia('RESOLVIDA', empresaH);
    await criarPendencia('SUGERIDA', empresaLimpa);
    const antes = await trilha();
    const corpo = corpoDe(await registrar(admH, empresaH).expect(201));
    expect(corpo).toMatchObject({
      competencia: COMPETENCIA,
      fechadaNoPrazo: false,
      bloqueios: 1,
      avisos: 1,
      eventosForaPrazo: 1,
      reprocessadas: 0,
      pendenciasAbertas: 1,
    });
    expect(corpo.registradoPorId).toBeTruthy();
    expect(corpo.itens).toEqual([
      {
        codigo: 'DESLIGAMENTO_PAGAMENTO_ATRASADO',
        severidade: 'BLOQUEIO',
        qtd: 1,
      },
      { codigo: 'SEM_ASO_VALIDO', severidade: 'AVISO', qtd: 1 },
    ]);
    expect(await contagemRegistros(empresaH)).toBe(1);
    const depois = await trilha();
    expect(depois.length).toBe(antes.length + 1);
    expect(depois.at(-1)).toMatchObject({
      acao: 'REGISTROU',
      alvo: `IndicadorMes:${empresaH}:${COMPETENCIA}`,
    });
  });

  it('registrar de novo sobrescreve a fotografia (1 linha, auditoria nova)', async () => {
    const antes = await trilha();
    const corpo = corpoDe(await registrar(admH, empresaH).expect(201));
    expect(corpo.bloqueios).toBe(1);
    expect(await contagemRegistros(empresaH)).toBe(1);
    expect((await trilha()).length).toBe(antes.length + 1);
  });

  it('sem FOLHA, empresa limpa fecha no prazo (fechamento administrativo)', async () => {
    const corpo = corpoDe(await registrar(admH, empresaLimpa).expect(201));
    expect(corpo).toMatchObject({
      fechadaNoPrazo: true,
      bloqueios: 0,
      avisos: 0,
    });
  });

  it('com FOLHA sem competencia FECHADA nao conta como fechada no prazo', async () => {
    const corpo = corpoDe(await registrar(admF, empresaF).expect(201));
    expect(corpo.fechadaNoPrazo).toBe(false);
    expect(corpo.bloqueios as number).toBeGreaterThanOrEqual(1);
  });

  it('empresa alheia e competencia invalida no registro: 404/400', async () => {
    await registrar(admF, empresaH).expect(404);
    await registrar(admH, empresaH, '2026-13').expect(400);
  });
});

describe('serie de indicadores', () => {
  it('GET indicadores traz a serie em ordem decrescente', async () => {
    const corpo = corpoDe(await indicadores(admH, empresaH).expect(200));
    expect(corpo.empresaClienteId).toBe(empresaH);
    const itens = corpo.itens as Record<string, unknown>[];
    expect(itens).toHaveLength(1);
    expect(itens[0]).toMatchObject({
      competencia: COMPETENCIA,
      fechadaNoPrazo: false,
    });
  });

  it('a rota /indicadores nao e engolida pela rota de competencia', async () => {
    // "indicadores" nao e competencia valida: se a ordem das rotas quebrar, vira 400.
    await indicadores(admH, empresaLimpa).expect(200);
  });

  it('meses fora da faixa: 400; meses valido limita a serie', async () => {
    await indicadores(admH, empresaH, '?meses=0').expect(400);
    await indicadores(admH, empresaH, '?meses=37').expect(400);
    await indicadores(admH, empresaH, '?meses=abc').expect(400);
    const corpo = corpoDe(
      await indicadores(admH, empresaH, '?meses=6').expect(200),
    );
    expect((corpo.itens as unknown[]).length).toBeLessThanOrEqual(6);
  });

  it('serie de empresa alheia: 404', async () => {
    await indicadores(admF, empresaH).expect(404);
  });
});
