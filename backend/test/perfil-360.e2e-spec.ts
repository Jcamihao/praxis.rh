import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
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

// HTTP real do Perfil 360 (GET /pessoas/:id/panorama): detalhe do cadastro + blocos por
// vinculo. Ferias e afastamentos do Desligado (P3) e os gating de modulo sao as partes que
// so a rota inteira responde. Os cenarios de ferias (REGISTRADA cobrindo hoje, pedidos
// PEDIDA) e o afastamento do desligado entram direto no banco, no recurso das suites de
// pendencia: as regras de criacao do proprio modulo atrapalhariam o estado que queremos fixar.
type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;

const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `p360-adm-${sufixo}@escritorio.com`;
const emailAdmB = `p360-admb-${sufixo}@escritorio.com`;
const emailAdmOff = `p360-admoff-${sufixo}@escritorio.com`;
const CNPJ_A = '11222333000181';
const CNPJ_A2 = '11222333000343';
const CNPJ_A3 = '11222333000424';
const CNPJ_B = '11222333000262';

let A: string; // PESSOAS+PONTO+FERIAS+DP
let B: string; // so PESSOAS: panorama 200 com tudo null
let C: string; // sem modulo nenhum: 403
let admA: string;
let empresaA: string;
let empresaB: string;
let pessoaId: string;
let v1: string; // ativo: ferias em curso + 2 pedidos + ponto marcado
let v2: string; // ativo: afastamento aberto
let v3: string; // desligado: afastamento aberto (P3)
let app: NestExpressApplication;

const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'put' | 'patch',
  s: Sessao,
  caminho: string,
  corpoEnviado: unknown,
) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpoEnviado as object);

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

function diaMais(n: number): string {
  const d = new Date(`${hojeEmSaoPaulo()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Os dois vinculos extras sao seedados ja na pessoa da Maria: o papel app so tem UPDATE
// em cargo/dataDesligamento/area/gestorVinculoId de Vinculo (a realocacao de pessoaId e
// travada no banco de proposito). Cada um numa empresa propria: 2 ativos da mesma pessoa
// na mesma empresa caem no indice unico parcial Vinculo_ativo_por_empresa_key.
async function vinculoDe(empresa: string): Promise<string> {
  const id = randomUUID();
  await tenant.run(
    A,
    async (tx) => {
      await tx.vinculo.create({
        data: {
          id,
          escritorioId: A,
          pessoaId,
          empresaClienteId: empresa,
          cargo: 'Auxiliar',
          dataAdmissao: new Date(`${diaMais(-400)}T00:00:00Z`),
          dataDesligamento: null,
          criadoPorId: admA,
        },
      });
    },
    { usuarioId: admA },
  );
  return id;
}

beforeAll(async () => {
  A = await criarEscritorio(`P360-A-${sufixo}`);
  B = await criarEscritorio(`P360-B-${sufixo}`);
  C = await criarEscritorio(`P360-C-${sufixo}`);
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdm, papel: 'ADMIN' })
  ).id;
  const admB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  const admOff = (
    await criarUsuario(C, {
      nome: 'Adm Off',
      email: emailAdmOff,
      papel: 'ADMIN',
    })
  ).id;
  // A e B precisam de ADMISSAO para o POST /empresas (e a empresa mae do vinculo). O C fica
  // sem modulo nenhum para o caso 403.
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS', 'DP']],
    [B, admB, ['PESSOAS', 'ADMISSAO']],
    [C, admOff, []],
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
  app = await criarApp();
  const sAdm = await sessaoDe(emailAdm);
  empresaA = corpo(
    await enviar('post', sAdm, '/empresas', {
      nome: 'Empresa P360 A',
      cnpj: CNPJ_A,
    }).expect(201),
  ).id as string;
  // segunda empresa no A: 2 vinculos ATIVOS da mesma pessoa na mesma empresa sao travados
  // por indice unico parcial (Vinculo_ativo_por_empresa_key).
  const empresaA2 = corpo(
    await enviar('post', sAdm, '/empresas', {
      nome: 'Empresa P360 A2',
      cnpj: CNPJ_A2,
    }).expect(201),
  ).id as string;
  // e uma terceira para o v3: ele precisa nascer ATIVO (o POST de afastamento e o unico
  // caminho que cifra especieCifrada) e so desligar depois, via PATCH.
  const empresaA3 = corpo(
    await enviar('post', sAdm, '/empresas', {
      nome: 'Empresa P360 A3',
      cnpj: CNPJ_A3,
    }).expect(201),
  ).id as string;
  const sAdmB = await sessaoDe(emailAdmB);
  empresaB = corpo(
    await enviar('post', sAdmB, '/empresas', {
      nome: 'Empresa P360 B',
      cnpj: CNPJ_B,
    }).expect(201),
  ).id as string;

  // A pessoa do teste: um cadastro real + vinculo tambem real (POST), nao seed.
  pessoaId = corpo(
    await enviar('post', sAdm, '/pessoas', {
      nome: `Maria Panorama ${sufixo}`,
    }).expect(201),
  ).id as string;
  v1 = corpo(
    await enviar('post', sAdm, `/pessoas/${pessoaId}/vinculos`, {
      empresaClienteId: empresaA,
      cargo: 'Atendente',
      dataAdmissao: diaMais(-400),
    }).expect(201),
  ).id as string;
  v2 = await vinculoDe(empresaA2);
  v3 = await vinculoDe(empresaA3);

  // v1: ponto marcado num dia que cai no mes de referencia (ontontem, menos quando hoje e
  // dia 1: ai o dia marcado e hoje, senao o mes do panorama nao veria nenhuma marcacao).
  const DIA_MARCADO =
    new Date(`${hojeEmSaoPaulo()}T00:00:00Z`).getUTCDate() === 1
      ? diaMais(0)
      : diaMais(-1);
  await enviar('put', sAdm, `/ponto/${v1}/jornada`, {
    entradaPrevista: '09:00',
    jornadaDiariaMin: 480,
    diasUteis: [1, 2, 3, 4, 5],
  }).expect(200);
  await enviar('put', sAdm, `/ponto/${v1}/${DIA_MARCADO}`, {
    entrada: '09:00',
    saida: '18:00',
  }).expect(200);

  // ferias REGISTRADA cobrindo hoje + dois pedidos PEDIDA no v1 (estado fixado no banco).
  await tenant.run(
    A,
    async (tx) => {
      await tx.ausencia.create({
        data: {
          id: randomUUID(),
          escritorioId: A,
          vinculoId: v1,
          tipo: 'FERIAS',
          situacao: 'REGISTRADA',
          origem: 'DIRETA',
          inicio: new Date(`${diaMais(-2)}T00:00:00Z`),
          fim: new Date(`${diaMais(2)}T00:00:00Z`),
          criadoPorId: admA,
        },
      });
      for (const [tipo, inicio] of [
        ['ATESTADO', 5],
        ['LICENCA', 10],
      ] as const) {
        await tx.ausencia.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            vinculoId: v1,
            tipo,
            situacao: 'PEDIDA',
            origem: 'PEDIDO',
            inicio: new Date(`${diaMais(inicio)}T00:00:00Z`),
            fim: new Date(`${diaMais(inicio + 1)}T00:00:00Z`),
            criadoPorId: admA,
          },
        });
      }
    },
    { usuarioId: admA },
  );

  // v2 e v3: afastamento aberto pelo caminho real (DP), que cifra a especie. O v3 so e
  // desligado DEPOIS (P3): o POST de afastamento e o PATCH de desligamento aceitam o que
  // o seed direto nao pode fingir — estado criado pelas regras do modulo.
  await enviar('post', sAdm, '/dp/afastamentos', {
    vinculoId: v2,
    especie: 'AUXILIO_DOENCA',
    inicio: diaMais(-5),
  }).expect(201);
  await enviar('post', sAdm, '/dp/afastamentos', {
    vinculoId: v3,
    especie: 'OUTRA',
    inicio: diaMais(-20),
  }).expect(201);
  await enviar('patch', sAdm, `/vinculos/${v3}`, {
    dataDesligamento: diaMais(-10),
  }).expect(200);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('GET /pessoas/:id/panorama: perfil 360 (HTTP)', () => {
  type Bloco = {
    vinculoId: string;
    ponto: Record<string, unknown> | null;
    ferias: {
      saldoDias: number;
      emFerias: boolean;
      pedidosPendentes: number;
    } | null;
    afastamentos: { abertos: { id: string }[] } | null;
  };

  let adm: Sessao;
  let panorama: Record<string, unknown>;
  let blocos: Bloco[];
  let ultimoHeader: string | undefined;

  beforeAll(async () => {
    adm = await sessaoDe(emailAdm);
    const res = await ler(adm, `/pessoas/${pessoaId}/panorama`).expect(200);
    panorama = corpo(res);
    blocos = (panorama.panorama as { porVinculo: Bloco[] }).porVinculo;
    ultimoHeader = res.headers['cache-control'];
  });

  it('carrega o detalhe inteiro + um bloco por vinculo, com os tres modulos vivos (P1)', () => {
    expect(panorama.id).toBe(pessoaId);
    expect(panorama.nome).toBe(`Maria Panorama ${sufixo}`);
    expect((panorama.vinculos as unknown[]).length).toBe(3);
    expect(panorama.panorama).toBeDefined();
    // ordem de vinculos do detalhe nao e contratada: comparo o conjunto.
    expect(blocos.map((b) => b.vinculoId).sort()).toEqual([v1, v2, v3].sort());
  });

  it('ponto em totais, nunca marcacoes cruas: referencia e os mesmos totais do GET do ponto (P2)', async () => {
    const bloco = blocos.find((b) => b.vinculoId === v1)!;
    expect(bloco.ponto).not.toBeNull();
    expect(bloco.ponto!.referencia).toBe(hojeEmSaoPaulo().slice(0, 7));
    // 09:00-18:00 sem intervalo lancado: o modulo soma as pontas (540), jornada 480 e so
    // o previsto — o excedente aparece no saldo, nao aqui.
    expect(bloco.ponto!.trabalhadoMin).toBe(540);
    expect(bloco.ponto).not.toHaveProperty('dias');
    // pino contra a fonte: os totais do bloco sao os do GET /ponto/:vinculoId, mes a mes.
    const mesReal = corpo(await ler(adm, `/ponto/${v1}`).expect(200));
    expect(bloco.ponto).toEqual({
      referencia: hojeEmSaoPaulo().slice(0, 7),
      trabalhadoMin: mesReal.trabalhadoMin,
      saldoMesMin: mesReal.saldoMesMin,
      saldoBancoMin: mesReal.saldoBancoMin,
      qtdPendencias: (mesReal.pendencias as unknown[]).length,
    });
    // v2 sem nenhuma marcacao: bloco existe e zero, nao null (PONTO ligado, vinculo ativo).
    const semPonto = blocos.find((b) => b.vinculoId === v2)!;
    expect(semPonto.ponto).toMatchObject({ trabalhadoMin: 0 });
  });

  it('ferias: em curso hoje, saldo identico ao do GET de saldo e os dois pedidos do v1', async () => {
    const bloco = blocos.find((b) => b.vinculoId === v1)!;
    expect(bloco.ferias).not.toBeNull();
    expect(bloco.ferias!.emFerias).toBe(true);
    expect(bloco.ferias!.pedidosPendentes).toBe(2);
    const saldo = corpo(
      await ler(adm, `/vinculos/${v1}/saldo-ferias`).expect(200),
    );
    const esperado = (saldo.periodos as { saldo: number }[]).reduce(
      (soma, p) => soma + p.saldo,
      0,
    );
    expect(bloco.ferias!.saldoDias).toBe(esperado);
    expect(esperado).toBeGreaterThan(0);
  });

  it('afastamento aberto pelo caminho real sai projetado no vinculo certo', () => {
    const bloco = blocos.find((b) => b.vinculoId === v2)!;
    expect(bloco.afastamentos).not.toBeNull();
    expect(bloco.afastamentos!.abertos).toHaveLength(1);
  });

  it('desligado: ponto e ferias null, afastamento aberto presente (P3)', () => {
    const bloco = blocos.find((b) => b.vinculoId === v3)!;
    expect(bloco.ponto).toBeNull();
    expect(bloco.ferias).toBeNull();
    expect(bloco.afastamentos!.abertos).toHaveLength(1);
  });

  it('?mes muda referencia E totais (igual ao GET do ponto); mes torto e 400', async () => {
    const mesAnt = diaMais(-40).slice(0, 7);
    const res = await ler(
      adm,
      `/pessoas/${pessoaId}/panorama?mes=${mesAnt}`,
    ).expect(200);
    const blocosMes = (corpo(res).panorama as { porVinculo: Bloco[] })
      .porVinculo;
    const blocoAnt = blocosMes.find((b) => b.vinculoId === v1)!.ponto!;
    expect(blocoAnt.referencia).toBe(mesAnt);
    // pino do mutante "ignora o mes nos totais": a marcacao esta no mes corrente, e o mes
    // pedido (-40 dias) nunca cai no corrente — trabalhado zero aqui e zero no GET do ponto.
    expect(blocoAnt.trabalhadoMin).toBe(0);
    const mesReal = corpo(
      await ler(adm, `/ponto/${v1}?mes=${mesAnt}`).expect(200),
    );
    expect(blocoAnt.trabalhadoMin).toBe(mesReal.trabalhadoMin);
    await ler(adm, `/pessoas/${pessoaId}/panorama?mes=2026-6`).expect(400);
    // mes 13 passa em regex frouxo mas nao existe: o DTO corta, com ou sem vinculo ativo.
    await ler(adm, `/pessoas/${pessoaId}/panorama?mes=2026-13`).expect(400);
  });

  it('resposta nao-cacheavel como todo dado pessoal', () => {
    expect(ultimoHeader).toBe('no-store');
  });

  it('so PESSOAS ligado, com vinculo ATIVO: 200 e todos os blocos null (gating, nao erro)', async () => {
    // vinculo ativo de verdade no B: sem o gating os blocos seriam calculados (e o C
    // provou o 403); aqui o panorama tem que devolver os tres blocos null por modulo.
    const sB = await sessaoDe(emailAdmB);
    const pessoaB = corpo(
      await enviar('post', sB, '/pessoas', { nome: 'Sem Modulos B' }).expect(
        201,
      ),
    ).id as string;
    const vinculoB = corpo(
      await enviar('post', sB, `/pessoas/${pessoaB}/vinculos`, {
        empresaClienteId: empresaB,
        cargo: 'Auxiliar',
        dataAdmissao: diaMais(-100),
      }).expect(201),
    ).id as string;
    const res = await ler(sB, `/pessoas/${pessoaB}/panorama`).expect(200);
    const dito = corpo(res);
    expect(dito.id).toBe(pessoaB);
    const porVinculo = (dito.panorama as { porVinculo: Bloco[] }).porVinculo;
    expect(porVinculo).toHaveLength(1);
    expect(porVinculo[0]).toMatchObject({
      vinculoId: vinculoB,
      ponto: null,
      ferias: null,
      afastamentos: null,
    });
  });

  it('modulo PESSOAS desligado e 403; pessoa de outro escritorio e 404 (nao 403); id torto e 400', async () => {
    const sOff = await sessaoDe(emailAdmOff);
    await ler(sOff, `/pessoas/${pessoaId}/panorama`).expect(403);
    const sB = await sessaoDe(emailAdmB);
    await ler(sB, `/pessoas/${pessoaId}/panorama`).expect(404);
    await ler(adm, `/pessoas/nao-uuid/panorama`).expect(400);
  });
});
