import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { RELOGIO as RELOGIO_FERIAS } from '../src/ferias/relogio';
import { ModulosService } from '../src/modulos/modulos.service';
import { RELOGIO as RELOGIO_PESSOAS } from '../src/pessoas/relogio';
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

// Ferias coletivas com Postgres real (papel app, com RLS). Relogio fixo: hoje = 2026-12-21 (SP).
const HOJE = new Date('2026-12-21T15:00:00Z');
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailDe = (nome: string) => `fc-${nome}-${sufixo}@teste.invalid`;

let app: NestExpressApplication;
let ESC: string;
let ESC2: string;
let ESC_SEM_FERIAS: string;
let admin: string;
let analista: string;
let admin2: string;
let adminSemFerias: string;
let sessaoAdmin: Sessao;
let sessaoAnalista: Sessao;
let sessaoAdmin2: Sessao;
let sessaoSemFerias: Sessao;

type Sessao = { cookie: string; csrf: string };

// Corpo das respostas: tipado aqui (o supertest devolve any).
type Corpo = {
  id?: string;
  situacao?: string;
  avisoMinisterioEm?: string | null;
  prazoAviso?: string;
  pendencias?: unknown[];
  contagens?: {
    integrais: number;
    proporcionais: number;
    inelegiveis: number;
    comConflito: number;
  };
  vinculoIdsComConflito?: string[];
  criadas?: number;
  proporcionais?: number;
  comConflito?: number;
  inelegiveis?: number;
  ausenciasCanceladas?: number;
  ausenciasRegistradas?: number;
  periodos?: { previsto: number }[];
  itens?: { id: string }[];
  message?: string;
};
type Resposta = {
  status: number;
  headers: Record<string, string>;
  body: Corpo;
};

async function tipar(
  req: PromiseLike<{
    status: number;
    headers: Record<string, string>;
    body: unknown;
  }>,
): Promise<Resposta> {
  const r = await req;
  return {
    status: r.status,
    headers: r.headers,
    body: r.body ?? {},
  };
}

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function http(sessao: Sessao) {
  return {
    get: (url: string) =>
      tipar(request(app.getHttpServer()).get(url).set('Cookie', sessao.cookie)),
    post: (url: string, corpo: object = {}) =>
      tipar(
        request(app.getHttpServer())
          .post(url)
          .set('Cookie', sessao.cookie)
          .set('Origin', ORIGEM_TESTE)
          .set('x-csrf-token', sessao.csrf)
          .send(corpo),
      ),
  };
}

let proximoCnpj = 10000000000000;
async function novaEmpresa(escritorioId: string, usuarioId: string) {
  const id = randomUUID();
  const cnpj = String(proximoCnpj++);
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.empresaCliente.create({
        data: { id, escritorioId, nome: 'Empresa Ferias', cnpj },
      }),
    { usuarioId },
  );
  return id;
}

async function novoVinculo(
  escritorioId: string,
  usuarioId: string,
  empresaId: string,
  admissao: string,
  desligamento?: string,
) {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'Pessoa Ferias' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId: empresaId,
          cargo: 'Analista',
          dataAdmissao: dia(admissao),
          dataDesligamento: desligamento ? dia(desligamento) : null,
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

async function ausenciaRegistrada(
  escritorioId: string,
  usuarioId: string,
  vinculoId: string,
  inicio: string,
  fim: string,
) {
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.ausencia.create({
        data: {
          id: randomUUID(),
          escritorioId,
          vinculoId,
          tipo: 'ATESTADO',
          inicio: dia(inicio),
          fim: dia(fim),
          situacao: 'REGISTRADA',
          criadoPorId: usuarioId,
        },
      }),
    { usuarioId },
  );
}

// A rota individual nao registra ausencia coletiva (409): o teste promove a REGISTRADA direto no banco.
async function registrarPorFora(
  escritorioId: string,
  usuarioId: string,
  ausenciaId: string,
) {
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.ausencia.update({
        where: { id: ausenciaId },
        data: { situacao: 'REGISTRADA' },
      }),
    { usuarioId },
  );
}

async function afastamentoAberto(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  vinculoId: string,
  inicio: string,
) {
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.afastamento.create({
        data: {
          id: randomUUID(),
          escritorioId,
          empresaClienteId,
          vinculoId,
          especieCifrada: 'semente-sem-cifra',
          inicio: dia(inicio),
          fim: null,
          criadoPorId: usuarioId,
        },
      }),
    { usuarioId },
  );
}

function ausenciasDaCampanha(
  escritorioId: string,
  usuarioId: string,
  id: string,
) {
  return tenant.run(
    escritorioId,
    (tx) =>
      tx.ausencia.findMany({
        where: { feriasColetivasId: id },
        select: {
          id: true,
          vinculoId: true,
          origem: true,
          situacao: true,
          tipo: true,
        },
        orderBy: { id: 'asc' },
      }),
    { usuarioId },
  );
}

beforeAll(async () => {
  ESC = await criarEscritorio(`FC-${sufixo}-A`);
  ESC2 = await criarEscritorio(`FC-${sufixo}-B`);
  ESC_SEM_FERIAS = await criarEscritorio(`FC-${sufixo}-C`);
  admin = (
    await criarUsuario(ESC, {
      nome: 'Adm',
      email: emailDe('adm'),
      papel: 'ADMIN',
    })
  ).id;
  analista = (
    await criarUsuario(ESC, {
      nome: 'Ana',
      email: emailDe('ana'),
      papel: 'ANALISTA',
    })
  ).id;
  admin2 = (
    await criarUsuario(ESC2, {
      nome: 'Adm2',
      email: emailDe('adm2'),
      papel: 'ADMIN',
    })
  ).id;
  adminSemFerias = (
    await criarUsuario(ESC_SEM_FERIAS, {
      nome: 'Adm3',
      email: emailDe('adm3'),
      papel: 'ADMIN',
    })
  ).id;
  await tenant.run(
    ESC,
    async (tx) => {
      await modulos.ligar(
        tx,
        { escritorioId: ESC, usuarioId: admin },
        'PESSOAS',
      );
      await modulos.ligar(
        tx,
        { escritorioId: ESC, usuarioId: admin },
        'FERIAS',
      );
    },
    { usuarioId: admin },
  );
  await tenant.run(
    ESC2,
    async (tx) => {
      await modulos.ligar(
        tx,
        { escritorioId: ESC2, usuarioId: admin2 },
        'PESSOAS',
      );
      await modulos.ligar(
        tx,
        { escritorioId: ESC2, usuarioId: admin2 },
        'FERIAS',
      );
    },
    { usuarioId: admin2 },
  );
  await tenant.run(
    ESC_SEM_FERIAS,
    (tx) =>
      modulos.ligar(
        tx,
        { escritorioId: ESC_SEM_FERIAS, usuarioId: adminSemFerias },
        'PESSOAS',
      ),
    { usuarioId: adminSemFerias },
  );
  const mod = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RELOGIO_FERIAS)
    .useValue(() => HOJE)
    .overrideProvider(RELOGIO_PESSOAS)
    .useValue(() => HOJE)
    .compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
  sessaoAdmin = await sessaoDe(emailDe('adm'));
  sessaoAnalista = await sessaoDe(emailDe('ana'));
  sessaoAdmin2 = await sessaoDe(emailDe('adm2'));
  sessaoSemFerias = await sessaoDe(emailDe('adm3'));
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([ESC, ESC2, ESC_SEM_FERIAS]);
  await prisma.$disconnect();
});

describe('fluxo completo: criar, avisar, aplicar, registrar, cancelar', () => {
  let empresa: string;
  let empresaOutra: string;
  let campanha: string;
  let vInt: string;
  let vProp: string;
  let vConf: string;
  let vOutra: string;

  beforeAll(async () => {
    empresa = await novaEmpresa(ESC, admin);
    empresaOutra = await novaEmpresa(ESC, admin);
    vInt = await novoVinculo(ESC, admin, empresa, '2025-01-01');
    vProp = await novoVinculo(ESC, admin, empresa, '2027-01-15');
    await novoVinculo(ESC, admin, empresa, '2025-01-01', '2027-03-15');
    await novoVinculo(ESC, admin, empresa, '2027-03-12');
    vConf = await novoVinculo(ESC, admin, empresa, '2025-01-01');
    vOutra = await novoVinculo(ESC, admin, empresaOutra, '2025-01-01');
    await ausenciaRegistrada(ESC, admin, vConf, '2027-03-12', '2027-03-13');
  });

  it('cria a campanha PLANEJADA (201)', async () => {
    const res = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-03-10',
      fim: '2027-03-20',
    });
    expect(res.status).toBe(201);
    expect(res.body.situacao).toBe('PLANEJADA');
    expect(res.headers['cache-control']).toBe('no-store');
    campanha = res.body.id as string;
  });

  it('pre-visualizacao conta integral, proporcional, inelegivel e conflito, sem nomes', async () => {
    const res = await http(sessaoAdmin).get(`/ferias-coletivas/${campanha}`);
    expect(res.status).toBe(200);
    expect(res.body.contagens).toEqual({
      integrais: 1,
      proporcionais: 1,
      inelegiveis: 2,
      comConflito: 1,
    });
    expect(res.body.vinculoIdsComConflito).toEqual([vConf]);
    expect(res.body.prazoAviso).toBe('2027-02-23');
    expect(res.body.pendencias).toHaveLength(3);
    expect(JSON.stringify(res.body)).not.toContain('Pessoa Ferias');
  });

  it('avisos: data futura = 400; data valida = 200', async () => {
    const futura = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/avisos`,
      {
        destinatario: 'MINISTERIO',
        em: '2026-12-22',
      },
    );
    expect(futura.status).toBe(400);
    const ok = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/avisos`,
      {
        destinatario: 'MINISTERIO',
        em: '2026-12-20',
      },
    );
    expect(ok.status).toBe(200);
    expect(ok.body.avisoMinisterioEm).toBe('2026-12-20');
  });

  it('aplica: uma PREVISTA COLETIVA para cada elegivel sem conflito; vinculo de outra empresa fica de fora', async () => {
    const res = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/aplicar`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: campanha,
      situacao: 'APLICADA',
      criadas: 2,
      proporcionais: 1,
      comConflito: 1,
      inelegiveis: 2,
    });
    const geradas = await ausenciasDaCampanha(ESC, admin, campanha);
    expect(geradas.map((a) => a.vinculoId).sort()).toEqual(
      [vInt, vProp].sort(),
    );
    expect(
      geradas.every(
        (a) =>
          a.origem === 'COLETIVA' &&
          a.situacao === 'PREVISTA' &&
          a.tipo === 'FERIAS',
      ),
    ).toBe(true);
    expect(geradas.some((a) => a.vinculoId === vOutra)).toBe(false);
  });

  it('aplicar de novo devolve o mesmo recibo e nao recria', async () => {
    const res = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/aplicar`,
    );
    expect(res.status).toBe(200);
    expect(res.body.criadas).toBe(2);
    expect(await ausenciasDaCampanha(ESC, admin, campanha)).toHaveLength(2);
  });

  it('saldo: a integral debita 11 dias; a proporcional nao quebra nem debita', async () => {
    const integral = await http(sessaoAdmin).get(
      `/vinculos/${vInt}/saldo-ferias`,
    );
    expect(integral.status).toBe(200);
    const previsto = (integral.body.periodos ?? []).reduce(
      (soma, p) => soma + p.previsto,
      0,
    );
    expect(previsto).toBe(11);
    const proporcional = await http(sessaoAdmin).get(
      `/vinculos/${vProp}/saldo-ferias`,
    );
    expect(proporcional.status).toBe(200);
    expect(proporcional.body.periodos).toEqual([]);
  });

  it('lista a campanha da empresa no ano (200)', async () => {
    const res = await http(sessaoAnalista).get(
      `/ferias-coletivas?empresaClienteId=${empresa}&ano=2027`,
    );
    expect(res.status).toBe(200);
    expect(res.body.itens?.map((c) => c.id)).toEqual([campanha]);
  });

  it('cancelar: cancela so as PREVISTA e deixa a REGISTRADA intacta', async () => {
    const [primeira] = await ausenciasDaCampanha(ESC, admin, campanha);
    await registrarPorFora(ESC, admin, primeira.id);
    const res = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/cancelar`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      situacao: 'CANCELADA',
      ausenciasCanceladas: 1,
      ausenciasRegistradas: 1,
    });
    const depois = await ausenciasDaCampanha(ESC, admin, campanha);
    const situacoes = depois.map((a) => a.situacao).sort();
    expect(situacoes).toEqual(['CANCELADA', 'REGISTRADA']);
  });

  it('cancelar de novo e idempotente; aplicar campanha cancelada = 409', async () => {
    const de_novo = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/cancelar`,
    );
    expect(de_novo.status).toBe(200);
    expect(de_novo.body.ausenciasCanceladas).toBe(0);
    const aplicar = await http(sessaoAdmin).post(
      `/ferias-coletivas/${campanha}/aplicar`,
    );
    expect(aplicar.status).toBe(409);
  });
});

describe('idempotencia e corrida do aplicar', () => {
  it('dois aplicar simultaneos: 200 nos dois, so um conjunto de ausencias', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    await novoVinculo(ESC, admin, empresa, '2025-01-01');
    await novoVinculo(ESC, admin, empresa, '2025-01-01');
    const criada = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-09-01',
      fim: '2027-09-10',
    });
    const id = criada.body.id as string;
    const [a, b] = await Promise.all([
      http(sessaoAdmin).post(`/ferias-coletivas/${id}/aplicar`),
      http(sessaoAdmin).post(`/ferias-coletivas/${id}/aplicar`),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.criadas).toBe(2);
    expect(b.body.criadas).toBe(2);
    expect(await ausenciasDaCampanha(ESC, admin, id)).toHaveLength(2);
  });
});

const TEXTO_COLETIVA = 'Ausência de férias coletivas: altere pela campanha.';

describe('rota individual nao mexe em ausencia coletiva', () => {
  it('PATCH, registrar e cancelar = 409 com texto fixo; nada muda', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    await novoVinculo(ESC, admin, empresa, '2025-01-01');
    const criada = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-05-03',
      fim: '2027-05-14',
    });
    const id = criada.body.id as string;
    await http(sessaoAdmin).post(`/ferias-coletivas/${id}/aplicar`);
    const [ausencia] = await ausenciasDaCampanha(ESC, admin, id);
    const patch = await tipar(
      request(app.getHttpServer())
        .patch(`/ausencias/${ausencia.id}`)
        .set('Cookie', sessaoAdmin.cookie)
        .set('Origin', ORIGEM_TESTE)
        .set('x-csrf-token', sessaoAdmin.csrf)
        .send({ fim: '2027-05-20' }),
    );
    const registrar = await http(sessaoAdmin).post(
      `/ausencias/${ausencia.id}/registrar`,
    );
    const cancelar = await http(sessaoAdmin).post(
      `/ausencias/${ausencia.id}/cancelar`,
    );
    for (const r of [patch, registrar, cancelar]) {
      expect(r.status).toBe(409);
      expect(r.body.message).toBe(TEXTO_COLETIVA);
    }
    const [depois] = await ausenciasDaCampanha(ESC, admin, id);
    expect(depois.situacao).toBe('PREVISTA');
  });
});

describe('unicidade por vinculo e campanha (indice parcial)', () => {
  it('o banco recusa a segunda ausencia ativa da mesma campanha para o vinculo; cancelada nao conta', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    const vinculo = await novoVinculo(ESC, admin, empresa, '2025-01-01');
    const criada = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-07-05',
      fim: '2027-07-16',
    });
    const id = criada.body.id as string;
    await http(sessaoAdmin).post(`/ferias-coletivas/${id}/aplicar`);
    const duplicar = (situacao: string) =>
      tenant.run(
        ESC,
        (tx) =>
          tx.ausencia.create({
            data: {
              id: randomUUID(),
              escritorioId: ESC,
              vinculoId: vinculo,
              tipo: 'FERIAS',
              inicio: dia('2027-07-05'),
              fim: dia('2027-07-16'),
              situacao,
              canceladoEm: situacao === 'CANCELADA' ? HOJE : null,
              origem: 'COLETIVA',
              feriasColetivasId: id,
              criadoPorId: admin,
            },
          }),
        { usuarioId: admin },
      );
    await expect(duplicar('PREVISTA')).rejects.toThrow();
    await expect(duplicar('CANCELADA')).resolves.toBeDefined();
  });
});

describe('bloqueio do DP no aplicar', () => {
  it('afastamento em aberto: vinculo vai para comConflito e nao recebe ferias; sem nome na resposta', async () => {
    const empresa = await novaEmpresa(ESC2, admin2);
    await tenant.run(
      ESC2,
      (tx) =>
        modulos.ligar(tx, { escritorioId: ESC2, usuarioId: admin2 }, 'DP'),
      { usuarioId: admin2 },
    );
    const livre = await novoVinculo(ESC2, admin2, empresa, '2025-01-01');
    const afastado = await novoVinculo(ESC2, admin2, empresa, '2025-01-01');
    await afastamentoAberto(ESC2, admin2, empresa, afastado, '2027-01-10');
    const criada = await http(sessaoAdmin2).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-06-01',
      fim: '2027-06-12',
    });
    const id = criada.body.id as string;
    const previa = await http(sessaoAdmin2).get(`/ferias-coletivas/${id}`);
    expect(previa.body.contagens).toMatchObject({
      integrais: 1,
      comConflito: 1,
    });
    const res = await http(sessaoAdmin2).post(
      `/ferias-coletivas/${id}/aplicar`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ criadas: 1, comConflito: 1 });
    expect(JSON.stringify(res.body)).not.toContain('Pessoa Ferias');
    const geradas = await ausenciasDaCampanha(ESC2, admin2, id);
    expect(geradas.map((a) => a.vinculoId)).toEqual([livre]);
  });
});

describe('concorrencia (5 rodadas por cenario)', () => {
  const RODADAS = 5;

  it('aplicar x cancelar: nunca PREVISTA de campanha CANCELADA, nunca duplicada', async () => {
    for (let r = 0; r < RODADAS; r++) {
      const empresa = await novaEmpresa(ESC, admin);
      await novoVinculo(ESC, admin, empresa, '2025-01-01');
      await novoVinculo(ESC, admin, empresa, '2025-01-01');
      const criada = await http(sessaoAdmin).post('/ferias-coletivas', {
        empresaClienteId: empresa,
        inicio: '2027-08-02',
        fim: '2027-08-13',
      });
      const id = criada.body.id as string;
      const [a, c] = await Promise.all([
        http(sessaoAdmin).post(`/ferias-coletivas/${id}/aplicar`),
        http(sessaoAdmin).post(`/ferias-coletivas/${id}/cancelar`),
      ]);
      expect([200, 409]).toContain(a.status);
      expect(c.status).toBe(200);
      const campanha = await http(sessaoAdmin).get(`/ferias-coletivas/${id}`);
      expect(campanha.body.situacao).toBe('CANCELADA');
      const linhas = await ausenciasDaCampanha(ESC, admin, id);
      expect(linhas.filter((l) => l.situacao === 'PREVISTA')).toHaveLength(0);
      const porVinculo = new Set(
        linhas
          .filter((l) => l.situacao !== 'CANCELADA')
          .map((l) => l.vinculoId),
      );
      expect(porVinculo.size).toBe(
        linhas.filter((l) => l.situacao !== 'CANCELADA').length,
      );
    }
  });

  it('aplicar x ausencia individual no mesmo vinculo: nunca ocupa o periodo duas vezes', async () => {
    for (let r = 0; r < RODADAS; r++) {
      const empresa = await novaEmpresa(ESC, admin);
      const vinculo = await novoVinculo(ESC, admin, empresa, '2025-01-01');
      const criada = await http(sessaoAdmin).post('/ferias-coletivas', {
        empresaClienteId: empresa,
        inicio: '2027-10-04',
        fim: '2027-10-15',
      });
      const id = criada.body.id as string;
      await Promise.all([
        http(sessaoAdmin).post(`/ferias-coletivas/${id}/aplicar`),
        http(sessaoAdmin).post('/ausencias', {
          vinculoId: vinculo,
          tipo: 'FERIAS',
          inicio: '2027-10-08',
          fim: '2027-10-20',
        }),
      ]);
      const ocupando = await tenant.run(
        ESC,
        (tx) =>
          tx.ausencia.findMany({
            where: {
              vinculoId: vinculo,
              situacao: { in: ['PREVISTA', 'REGISTRADA'] },
            },
            select: { id: true },
          }),
        { usuarioId: admin },
      );
      expect(ocupando).toHaveLength(1);
    }
  });
});

describe('isolamento de escritorio', () => {
  let empresaDoEsc: string;
  let campanhaDoEsc: string;

  beforeAll(async () => {
    empresaDoEsc = await novaEmpresa(ESC, admin);
    const criada = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresaDoEsc,
      inicio: '2027-11-01',
      fim: '2027-11-15',
    });
    campanhaDoEsc = criada.body.id as string;
  });

  it('outro escritorio nao cria, le, avisa nem aplica (404 generico)', async () => {
    const criar = await http(sessaoAdmin2).post('/ferias-coletivas', {
      empresaClienteId: empresaDoEsc,
      inicio: '2027-11-01',
      fim: '2027-11-15',
    });
    expect(criar.status).toBe(404);
    expect(
      (await http(sessaoAdmin2).get(`/ferias-coletivas/${campanhaDoEsc}`))
        .status,
    ).toBe(404);
    expect(
      (
        await http(sessaoAdmin2).post(
          `/ferias-coletivas/${campanhaDoEsc}/aplicar`,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await http(sessaoAdmin2).post(
          `/ferias-coletivas/${campanhaDoEsc}/avisos`,
          {
            destinatario: 'LOCAL',
            em: '2026-12-20',
          },
        )
      ).status,
    ).toBe(404);
    const lista = await http(sessaoAdmin2).get(
      `/ferias-coletivas?empresaClienteId=${empresaDoEsc}&ano=2027`,
    );
    expect(lista.status).toBe(404);
  });
});

describe('validacoes e limite de periodos', () => {
  it('periodo com 9 dias = 400', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    const res = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-11-01',
      fim: '2027-11-09',
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('periodo coletivo deve ter ao menos 10 dias');
  });

  it('data inexistente = 400 com texto fixo, sem ecoar o valor', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    const res = await http(sessaoAdmin).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-02-30',
      fim: '2027-03-10',
    });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('inicio invalido');
    expect(JSON.stringify(res.body)).not.toContain('2027-02-30');
  });

  it('terceiro periodo no mesmo ano = 400', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    const periodos = [
      ['2028-01-10', '2028-01-20'],
      ['2028-03-01', '2028-03-15'],
      ['2028-06-01', '2028-06-15'],
    ];
    const respostas: Resposta[] = [];
    for (const [inicio, fim] of periodos) {
      respostas.push(
        await http(sessaoAdmin).post('/ferias-coletivas', {
          empresaClienteId: empresa,
          inicio,
          fim,
        }),
      );
    }
    expect(respostas.map((r) => r.status)).toEqual([201, 201, 400]);
    expect(respostas[2].body.message).toBe(
      'limite de 2 periodos coletivos por ano civil atingido',
    );
  });
});

describe('modulo FERIAS e papeis', () => {
  it('escritorio sem o modulo FERIAS: escrita e barrada (403)', async () => {
    const empresa = await novaEmpresa(ESC_SEM_FERIAS, adminSemFerias);
    const res = await http(sessaoSemFerias).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-11-01',
      fim: '2027-11-15',
    });
    expect(res.status).toBe(403);
  });

  it('ANALISTA pode criar campanha (201)', async () => {
    const empresa = await novaEmpresa(ESC, admin);
    const res = await http(sessaoAnalista).post('/ferias-coletivas', {
      empresaClienteId: empresa,
      inicio: '2027-12-01',
      fim: '2027-12-15',
    });
    expect(res.status).toBe(201);
  });
});
