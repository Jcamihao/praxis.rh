import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { inicioDaJanelaDeDozeMeses } from '../src/folha/regras/indicadores';
import { ModulosService } from '../src/modulos/modulos.service';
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

// HTTP real: GET /inicio com o campo custo. ADMIN com FOLHA ligada ve os agregados da competencia mais
// recente apurada; ANALISTA e escritorio sem FOLHA recebem custo null. Cada leitura de custo grava LEU.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const EMAIL_ADM_A = `ic-adm-a-${sufixo}@escritorio.com`;
const EMAIL_ANA_A = `ic-ana-a-${sufixo}@escritorio.com`;
const EMAIL_ADM_B = `ic-adm-b-${sufixo}@escritorio.com`;
const EMAIL_ADM_C = `ic-adm-c-${sufixo}@escritorio.com`;
const HOJE = hojeEmSaoPaulo(new Date());
const DIA_MS = 24 * 60 * 60 * 1000;
const DESLIGOU_DENTRO = new Date(Date.parse(HOJE) - 30 * DIA_MS);
const DESLIGOU_NA_BORDA = new Date(inicioDaJanelaDeDozeMeses(HOJE));

let app: NestExpressApplication;
let A: string;
let B: string;
let admA: string;
let admB: string;
let pessoaA: string;
let pessoaB: string;

type Sessao = { cookie: string; csrf: string };
type CorpoInicio = { custo: unknown };

const corpoDe = (r: { body: unknown }) => r.body as CorpoInicio;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const lerInicio = (s: Sessao) =>
  request(app.getHttpServer()).get('/inicio').set('Cookie', s.cookie);

async function contarLeiturasDeCusto(escritorioId: string): Promise<number> {
  return tenant.run(escritorioId, (tx) =>
    tx.auditoria.count({
      where: { escritorioId, acao: 'LEU', alvo: 'CompetenciaFolha' },
    }),
  );
}

// Pessoa pela API: o nome e cifrado; linha crua no banco quebraria a leitura do Inicio.
async function criarPessoa(s: Sessao, nome: string): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/pessoas')
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send({ nome })
    .expect(201);
  return (res.body as { id: string }).id;
}

async function ligar(escritorioId: string, usuarioId: string) {
  for (const nome of ['PESSOAS', 'PONTO', 'FOLHA'] as const) {
    await tenant.run(
      escritorioId,
      (tx) => modulos.ligar(tx, { escritorioId, usuarioId }, nome),
      { usuarioId },
    );
  }
}

type Competencia = {
  mes: number;
  estado: 'ABERTA' | 'CALCULADA' | 'FECHADA';
  he?: number;
  consolidar?: { faltas: number; diasUteis: number };
};

// Empresa com competencias e vinculos. Cada competencia recebe uma verba HE50 (se "he") e a consolidacao (se "consolidar").
async function criarEmpresa(
  escritorioId: string,
  usuarioId: string,
  pessoaId: string,
  competencias: Competencia[],
  vinculos: { dataAdmissao: Date; dataDesligamento?: Date }[] = [],
): Promise<{ vinculoIds: string[] }> {
  return tenant.run(escritorioId, async (tx) => {
    const empresa = await tx.empresaCliente.create({
      data: {
        escritorioId,
        nome: 'Empresa ' + randomUUID().slice(0, 8),
        cnpj: randomUUID().replace(/\D/g, '').padEnd(14, '1').slice(0, 14),
      },
    });
    const vinculoIds: string[] = [];
    for (const v of vinculos) {
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          pessoaId,
          empresaClienteId: empresa.id,
          cargo: 'Analista',
          dataAdmissao: v.dataAdmissao,
          dataDesligamento: v.dataDesligamento ?? null,
          criadoPorId: usuarioId,
        },
      });
      vinculoIds.push(vinculo.id);
    }
    for (const c of competencias) {
      const competencia = await tx.competenciaFolha.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          ano: 2026,
          mes: c.mes,
          estado: c.estado,
        },
      });
      if (c.consolidar) {
        await tx.consolidacaoVinculo.create({
          data: {
            escritorioId,
            empresaClienteId: empresa.id,
            competenciaId: competencia.id,
            vinculoId: vinculoIds[0],
            dados: {
              vinculoId: vinculoIds[0],
              faltasInjustificadas: c.consolidar.faltas,
              diasUteisMes: c.consolidar.diasUteis,
            },
          },
        });
      }
      if (c.he !== undefined) {
        await tx.folhaLinha.create({
          data: {
            escritorioId,
            empresaClienteId: empresa.id,
            competenciaId: competencia.id,
            vinculoId: vinculoIds[0],
            liquido: 100000,
            baseInss: 100000,
            baseIrrf: 100000,
            baseFgts: 100000,
            avisos: [],
            calculadaEm: new Date(),
            verbas: {
              create: [
                {
                  codigo: 'HE50',
                  evento: 'PROVENTO',
                  valor: c.he,
                  tratamento: {},
                },
              ],
            },
          },
        });
      }
    }
    return { vinculoIds };
  });
}

beforeAll(async () => {
  app = await criarApp();
  A = await criarEscritorio(`IC-A-${sufixo}`);
  B = await criarEscritorio(`IC-B-${sufixo}`);
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: EMAIL_ADM_A, papel: 'ADMIN' })
  ).id;
  await criarUsuario(A, {
    nome: 'Ana A',
    email: EMAIL_ANA_A,
    papel: 'ANALISTA',
  });
  admB = (
    await criarUsuario(B, { nome: 'Adm B', email: EMAIL_ADM_B, papel: 'ADMIN' })
  ).id;
  await ligar(A, admA);
  await ligar(B, admB);
  pessoaA = await criarPessoa(await entrar(EMAIL_ADM_A), 'Pessoa A ' + sufixo);
  pessoaB = await criarPessoa(await entrar(EMAIL_ADM_B), 'Pessoa B ' + sufixo);
  // Empresa 1: 2026/11 FECHADA e a mais recente apurada (HE 1200); 2026/10 FECHADA (HE 5000) e 2026/12 ABERTA (HE 7777) nao contam.
  // Vinculos: v1 ativo; v2 desligou ha 30 dias (dentro da janela); v3 desligou exatamente no dia de corte (nao conta).
  await criarEmpresa(
    A,
    admA,
    pessoaA,
    [
      {
        mes: 11,
        estado: 'FECHADA',
        he: 1200,
        consolidar: { faltas: 2, diasUteis: 20 },
      },
      { mes: 10, estado: 'FECHADA', he: 5000 },
      { mes: 12, estado: 'ABERTA', he: 7777 },
    ],
    [
      { dataAdmissao: new Date('2020-01-01T00:00:00Z') },
      {
        dataAdmissao: new Date('2020-01-01T00:00:00Z'),
        dataDesligamento: DESLIGOU_DENTRO,
      },
      {
        dataAdmissao: new Date('2020-01-01T00:00:00Z'),
        dataDesligamento: DESLIGOU_NA_BORDA,
      },
    ],
  );
  // Empresa 2: so competencia CALCULADA de 2026/10, fora da competencia mais recente (parcial).
  await criarEmpresa(
    A,
    admA,
    pessoaA,
    [{ mes: 10, estado: 'CALCULADA', he: 300 }],
    [{ dataAdmissao: new Date('2020-01-01T00:00:00Z') }],
  );
  await criarEmpresa(
    B,
    admB,
    pessoaB,
    [
      {
        mes: 12,
        estado: 'FECHADA',
        he: 9999,
        consolidar: { faltas: 1, diasUteis: 20 },
      },
    ],
    [{ dataAdmissao: new Date('2020-01-01T00:00:00Z') }],
  );
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('GET /inicio: custo do escritorio', () => {
  it('ADMIN: competencia mais recente apurada, so empresas nela, estado e ordem respeitados', async () => {
    const r = await lerInicio(await entrar(EMAIL_ADM_A)).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(corpoDe(r).custo).toEqual({
      competencia: { ano: 2026, mes: 11 },
      empresasNaCompetencia: 1,
      empresasComFolha: 2,
      heCentavos: 1200,
      absenteismoBps: 1000,
      rotatividade12mBps: 6667,
    });
  });

  it('ADMIN: cada leitura grava exatamente uma auditoria LEU de CompetenciaFolha', async () => {
    const antes = await contarLeiturasDeCusto(A);
    await lerInicio(await entrar(EMAIL_ADM_A)).expect(200);
    expect((await contarLeiturasDeCusto(A)) - antes).toBe(1);
  });

  it('ANALISTA: custo null e nenhuma auditoria de custo', async () => {
    const antes = await contarLeiturasDeCusto(A);
    const r = await lerInicio(await entrar(EMAIL_ANA_A)).expect(200);
    expect(corpoDe(r).custo).toBeNull();
    expect((await contarLeiturasDeCusto(A)) - antes).toBe(0);
  });

  it('escritorio sem FOLHA ligada: custo null', async () => {
    const sem = await criarEscritorio(`IC-C-${sufixo}`);
    const admC = await criarUsuario(sem, {
      nome: 'Adm C',
      email: EMAIL_ADM_C,
      papel: 'ADMIN',
    });
    await tenant.run(
      sem,
      (tx) =>
        modulos.ligar(tx, { escritorioId: sem, usuarioId: admC.id }, 'PESSOAS'),
      { usuarioId: admC.id },
    );
    try {
      const r = await lerInicio(await entrar(EMAIL_ADM_C)).expect(200);
      expect(corpoDe(r).custo).toBeNull();
    } finally {
      await apagarEscritorios([sem]);
    }
  });

  it('so chaves agregadas no custo e nenhum dado de folha por pessoa no corpo', async () => {
    const r = await lerInicio(await entrar(EMAIL_ADM_A)).expect(200);
    expect(Object.keys(corpoDe(r).custo as object).sort()).toEqual([
      'absenteismoBps',
      'competencia',
      'empresasComFolha',
      'empresasNaCompetencia',
      'heCentavos',
      'rotatividade12mBps',
    ]);
    expect(JSON.stringify(r.body)).not.toMatch(/liquido|baseInss|HE50/);
  });
});
