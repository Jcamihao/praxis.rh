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

// HTTP real do POST /folha/mestres (16b): mestre nasce da admissao com prefill cifrado do
// candidato, faltando orienta o contador, e a origem FOLHA_MESTRE_INCOMPLETO vive no motor 18.
// Papel fora de ADMIN/ANALISTA e 403 nao e testavel aqui: o enum Papel do schema so tem os dois
// papeis que a rota aceita (quem nao e ADMIN/ANALISTA nao existe no sistema).
type Sessao = { cookie: string; csrf: string };
type Pendencia = {
  id: string;
  origem: string;
  titulo: string;
  venceEm: string;
  estado: string;
  vinculoId: string | null;
};
type Lista = { itens: Pendencia[]; total: number; ilegiveis: number };
type Corpo = Record<string, unknown>;

const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ma16b-ana-${sufixo}@escritorio.com`;
const emailAdm = `ma16b-adm-${sufixo}@escritorio.com`;
const emailAdmB = `ma16b-admb-${sufixo}@escritorio.com`;
const emailAdmC = `ma16b-admc-${sufixo}@escritorio.com`;
const CNPJ_A = '11222333000181';
const CNPJ_B = '11222333000262';
const CPF_DEPENDENTE_COM_MASCARA = '529.982.247-25';

let A: string;
let B: string;
let C: string;
let admA: string;
let admB: string;
let empresaA: string;
let empresaB: string;
let convencaoA: string;
let vinculoFeliz: string; // candidato com admissao COMPLETA + dados de folha
let vinculoLiso: string; // sem admissao: mestre sai so com o cbo
let vinculoComSalario: string; // mestre com vigencia aberta: fora da pendencia
let vinculoSemMestre: string; // sem mestre nenhum
let vinculoB: string;
let app: NestExpressApplication;

const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'put',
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

const publico = (caminho: string, token: string, corpoEnviado: unknown) =>
  request(app.getHttpServer())
    .put(caminho)
    .set('x-link-token', token)
    .send(corpoEnviado as object);

function diaMais(n: number): string {
  const d = new Date(`${hojeEmSaoPaulo()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Vinculo cru no banco (dono do contexto): pessoa propria, admitido ha 30 dias.
async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  nome: string,
): Promise<{ id: string; pessoaId: string }> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId,
          cargo: 'Auxiliar',
          dataAdmissao: new Date(`${diaMais(-30)}T00:00:00Z`),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return { id, pessoaId };
}

async function sugeridas(s: Sessao): Promise<Pendencia[]> {
  const res = await ler(s, '/lembretes/sugeridos').expect(200);
  return (corpo(res) as unknown as Lista).itens;
}

function comOrigem(itens: Pendencia[], origem: string): Pendencia[] {
  return itens.filter((i) => i.origem === origem);
}

beforeAll(async () => {
  A = await criarEscritorio(`16B-A-${sufixo}`);
  B = await criarEscritorio(`16B-B-${sufixo}`);
  C = await criarEscritorio(`16B-C-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdm, papel: 'ADMIN' })
  ).id;
  admB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  const admC = (
    await criarUsuario(C, { nome: 'Adm C', email: emailAdmC, papel: 'ADMIN' })
  ).id;
  // A e B tem FOLHA (isolamento tem que dar 404, nao 403); C so PESSOAS (POST do mestre 403).
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'ADMISSAO', 'FOLHA']],
    [B, admB, ['PESSOAS', 'ADMISSAO', 'FOLHA']],
    [C, admC, ['PESSOAS']],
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
  const ana = await sessaoDe(emailAna);
  const sAdm = await sessaoDe(emailAdm);
  empresaA = corpo(
    await enviar('post', sAdm, '/empresas', {
      nome: 'Empresa 16B A',
      cnpj: CNPJ_A,
    }).expect(201),
  ).id as string;
  const sAdmB = await sessaoDe(emailAdmB);
  empresaB = corpo(
    await enviar('post', sAdmB, '/empresas', {
      nome: 'Empresa 16B B',
      cnpj: CNPJ_B,
    }).expect(201),
  ).id as string;

  // Convencao da empresa A, apontada como padrao do perfil contabil (item 17): o mestre gerado
  // herda a ponte quando a admissao existe.
  convencaoA = randomUUID();
  await tenant.run(
    A,
    (tx) =>
      tx.convencaoFolha.create({
        data: {
          id: convencaoA,
          escritorioId: A,
          empresaClienteId: empresaA,
          nome: 'Convencao 16B',
          de: new Date(`${diaMais(-400)}T00:00:00Z`),
          parametros: {},
        },
      }),
    { usuarioId: admA },
  );
  await enviar('put', sAdm, `/empresas/${empresaA}/perfil-contabil`, {
    convencaoPadraoId: convencaoA,
  }).expect(200);

  // Caminho real 16a: pessoa -> admissao -> dados de folha pelo link -> COMPLETA no banco ->
  // vinculo da admissao. O POST do mestre le exatamente isso.
  const pessoaId = corpo(
    await enviar('post', ana, '/pessoas', { nome: 'Jose da Admissao' }).expect(
      201,
    ),
  ).id as string;
  const admissao = corpo(
    await enviar('post', ana, '/admissoes', {
      empresaClienteId: empresaA,
      pessoaId,
      cargo: 'Auxiliar administrativo',
      dataInicio: diaMais(-30),
    }).expect(201),
  );
  await publico('/publico/admissao/dados-folha', admissao.token as string, {
    banco: { banco: '341', agencia: '1234', conta: '123456', tipo: 'CORRENTE' },
    dependentes: [
      {
        nome: 'Ana Souza',
        cpf: CPF_DEPENDENTE_COM_MASCARA,
        nascimento: '2015-03-10',
        parentesco: 'FILHO',
      },
    ],
  }).expect(200);
  // Completada pelo fluxo de documentos seria longo aqui; o estado COMPLETA e o que o gerador
  // exige, entao ele e gravado direto (mesmo recurso das suites dp-pendencias).
  await tenant.run(
    A,
    (tx) =>
      tx.admissao.update({
        where: { id: admissao.id as string },
        data: {
          status: 'COMPLETA',
          completaEm: new Date(`${diaMais(-3)}T12:00:00Z`),
        },
      }),
    { usuarioId: admA },
  );
  vinculoFeliz = randomUUID();
  await tenant.run(
    A,
    (tx) =>
      tx.vinculo.create({
        data: {
          id: vinculoFeliz,
          escritorioId: A,
          pessoaId,
          empresaClienteId: empresaA,
          cargo: 'Auxiliar administrativo',
          dataAdmissao: new Date(`${diaMais(-30)}T00:00:00Z`),
          admissaoId: admissao.id as string,
          criadoPorId: admA,
        },
      }),
    { usuarioId: admA },
  );

  vinculoLiso = (await vinculoDe(A, admA, empresaA, 'Sem Admissao 16B')).id;
  vinculoComSalario = (await vinculoDe(A, admA, empresaA, 'Com Salario 16B'))
    .id;
  vinculoSemMestre = (
    await vinculoDe(A, admA, empresaA, `Sem Mestre ${sufixo}`)
  ).id;
  vinculoB = (await vinculoDe(B, admB, empresaB, 'Trabalhador B 16B')).id;
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('POST /folha/mestres: mestre gerado da admissao (HTTP)', () => {
  let ana: Sessao;
  let admB2: Sessao;
  let admC2: Sessao;
  let mestreId: string;

  beforeAll(async () => {
    ana = await sessaoDe(emailAna);
    admB2 = await sessaoDe(emailAdmB);
    admC2 = await sessaoDe(emailAdmC);
  });

  it('gera com o prefill da admissao: 201 com faltando, no-store e GET devolve o prefill', async () => {
    const r = await enviar('post', ana, '/folha/mestres', {
      vinculoId: vinculoFeliz,
      cbo: '415105',
    }).expect(201);
    const dito = corpo(r);
    mestreId = dito.id as string;
    expect(dito.vinculoId).toBe(vinculoFeliz);
    expect(dito.cbo).toBe('415105');
    expect(dito.dadosBancarios).toEqual({
      banco: '341',
      agencia: '1234',
      conta: '123456',
    });
    expect(dito.convencaoFolhaId).toBe(convencaoA);
    expect(dito.salarios).toEqual([]);
    // dependente do candidato entra com flags falsas e desde da admissao (D2); cpf sem mascara:
    expect(dito.dependentes).toEqual([
      {
        id: expect.any(String) as string,
        nome: 'Ana Souza',
        cpf: '52998224725',
        paraIrrf: false,
        paraSalarioFamilia: false,
        desde: diaMais(-30),
        ate: null,
      },
    ]);
    // faltando em ordem fixa: salario sempre (nao e dado do candidato); banco veio; dependente
    // entrou com flags falsas e espera confirmacao no PUT.
    expect(dito.faltando).toEqual(['salario', 'dependentes']);
    expect(r.headers['cache-control']).toBe('no-store');

    const get = await ler(ana, `/folha/mestres/${vinculoFeliz}`).expect(200);
    expect(corpo(get).dadosBancarios).toEqual(dito.dadosBancarios);
    expect(corpo(get).dependentes).toEqual(dito.dependentes);
    expect(corpo(get).convencaoFolhaId).toBe(convencaoA);

    // o banco so ve cifra: nem o numero da conta nem o nome do dependente puros.
    await tenant.run(A, async (tx) => {
      const mestre = await tx.mestreFolha.findUniqueOrThrow({
        where: { id: mestreId },
        include: { dependentes: true },
      });
      expect(mestre.dadosBancarios).toMatch(/^v1\./);
      expect(mestre.dadosBancarios).not.toContain('123456');
      expect(mestre.dependentes).toHaveLength(1);
      expect(mestre.dependentes[0].nomeCifrado).not.toContain('Ana Souza');
      expect(mestre.dependentes[0].cpfCifrado).not.toContain('52998224725');
    });
    const cricoes = await tenant.run(A, (tx) =>
      tx.auditoria.count({
        where: {
          escritorioId: A,
          alvo: `MestreFolha:${mestreId}`,
          acao: 'CRIOU',
        },
      }),
    );
    expect(cricoes).toBe(1);
  });

  it('POST repetido e 409 mestre ja existe; cbo malformado e 400', async () => {
    const r = await enviar('post', ana, '/folha/mestres', {
      vinculoId: vinculoFeliz,
      cbo: '415105',
    }).expect(409);
    expect(corpo(r).message).toBe('mestre ja existe');
    await enviar('post', ana, '/folha/mestres', {
      vinculoId: vinculoFeliz,
      cbo: '4151',
    }).expect(400);
  });

  it('vinculo inexistente e 404; vinculo do escritorio A invisivel para B (404, nao 403)', async () => {
    const r = await enviar('post', ana, '/folha/mestres', {
      vinculoId: randomUUID(),
      cbo: '415105',
    }).expect(404);
    expect(corpo(r).message).toBe('vinculo nao encontrado');
    await enviar('post', admB2, '/folha/mestres', {
      vinculoId: vinculoFeliz,
      cbo: '415105',
    }).expect(404);
  });

  it('vinculo sem admissao: cria mesmo assim so com o cbo, faltando completo', async () => {
    const dito = corpo(
      await enviar('post', ana, '/folha/mestres', {
        vinculoId: vinculoLiso,
        cbo: '415105',
      }).expect(201),
    );
    // nao ha prefill sem admissao da pessoa na empresa: nem banco, nem a convenio padrao da
    // empresa (o prefill e da admissao, nao da empresa), nem dependente.
    expect(dito.dadosBancarios).toBeNull();
    expect(dito.convencaoFolhaId).toBeNull();
    expect(dito.dependentes).toEqual([]);
    expect(dito.faltando).toEqual(['salario', 'banco']);
  });

  it('sem o modulo FOLHA ligado (escritorio C): POST 403', async () => {
    await enviar('post', admC2, '/folha/mestres', {
      vinculoId: randomUUID(),
      cbo: '415105',
    }).expect(403);
  });

  it('corrida real do FOR NO KEY UPDATE: 4 POST simultaneos, um 201 e tres 409 sem linha duplicada', async () => {
    // Fixture e o 16a real de novo (pessoa -> admissao -> dados-folha -> COMPLETA -> vinculo),
    // com dependente: a corrida do create-only e justamente nao deixar nascer dois mestres
    // nem dois dependentes da mesma admissao quando os POSTs se atropelam.
    const pessoaId = corpo(
      await enviar('post', ana, '/pessoas', {
        nome: 'Corredor da Admissao',
      }).expect(201),
    ).id as string;
    const admissao = corpo(
      await enviar('post', ana, '/admissoes', {
        empresaClienteId: empresaA,
        pessoaId,
        cargo: 'Auxiliar administrativo',
        dataInicio: diaMais(-30),
      }).expect(201),
    );
    await publico('/publico/admissao/dados-folha', admissao.token as string, {
      banco: {
        banco: '341',
        agencia: '1234',
        conta: '123456',
        tipo: 'CORRENTE',
      },
      dependentes: [
        {
          nome: 'Rita Souza',
          cpf: '111.444.777-35',
          nascimento: '2016-01-20',
          parentesco: 'FILHO',
        },
      ],
    }).expect(200);
    await tenant.run(
      A,
      (tx) =>
        tx.admissao.update({
          where: { id: admissao.id as string },
          data: {
            status: 'COMPLETA',
            completaEm: new Date(`${diaMais(-2)}T12:00:00Z`),
          },
        }),
      { usuarioId: admA },
    );
    const vinculoCorrida = randomUUID();
    await tenant.run(
      A,
      (tx) =>
        tx.vinculo.create({
          data: {
            id: vinculoCorrida,
            escritorioId: A,
            pessoaId,
            empresaClienteId: empresaA,
            cargo: 'Auxiliar administrativo',
            dataAdmissao: new Date(`${diaMais(-30)}T00:00:00Z`),
            admissaoId: admissao.id as string,
            criadoPorId: admA,
          },
        }),
      { usuarioId: admA },
    );
    const respostas = await Promise.all(
      Array.from({ length: 4 }, () =>
        enviar('post', ana, '/folha/mestres', {
          vinculoId: vinculoCorrida,
          cbo: '415105',
        }),
      ),
    );
    expect(respostas.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409, 409,
    ]);
    expect(corpo(respostas.find((r) => r.status === 201)!).id).toEqual(
      expect.any(String),
    );
    for (const r of respostas.filter((x) => x.status === 409)) {
      expect(corpo(r).message).toBe('mestre ja existe');
    }
    const contagem = await tenant.run(
      A,
      (tx) =>
        tx.mestreFolha
          .findMany({ where: { escritorioId: A, vinculoId: vinculoCorrida } })
          .then(async (mestres) => ({
            mestres: mestres.length,
            dependentes:
              mestres.length === 1
                ? await tx.dependenteFolha.count({
                    where: { escritorioId: A, mestreId: mestres[0].id },
                  })
                : -1,
          })),
      { usuarioId: admA },
    );
    expect(contagem).toEqual({ mestres: 1, dependentes: 1 });
  });
});

describe('pendencia FOLHA_MESTRE_INCOMPLETO no motor 18', () => {
  let admA2: Sessao;

  beforeAll(async () => {
    admA2 = await sessaoDe(emailAdm);
    // o mestre do 'Com Salario' ganha vigencia aberta: ele nao pode aparecer na coleta.
    await enviar('post', admA2, '/folha/mestres', {
      vinculoId: vinculoComSalario,
      cbo: '415105',
    }).expect(201);
    await enviar('put', admA2, `/folha/mestres/${vinculoComSalario}`, {
      cbo: '415105',
      salario: { valorCentavos: 450000, desde: diaMais(-10) },
    }).expect(200);
  });

  const minhas = (itens: Pendencia[]) =>
    comOrigem(itens, 'FOLHA_MESTRE_INCOMPLETO').filter((i) =>
      [vinculoFeliz, vinculoLiso, vinculoComSalario, vinculoSemMestre].includes(
        i.vinculoId as string,
      ),
    );

  it('vinculo sem mestre e mestre sem salario aberto sugerem; com salario nao', async () => {
    const itens = minhas(await sugeridas(admA2));
    expect(itens.map((i) => i.vinculoId).sort()).toEqual(
      [vinculoFeliz, vinculoLiso, vinculoSemMestre].sort(),
    );
    const semMestre = itens.find((i) => i.vinculoId === vinculoSemMestre)!;
    expect(semMestre.estado).toBe('SUGERIDA');
    expect(semMestre.titulo).toBe(
      `Mestre de folha incompleto - Sem Mestre ${sufixo}`,
    );
    // admissao ha 30 dias: prazo (admissao + 5) no passado => clamp no hoje (D3).
    expect(semMestre.venceEm).toBe(hojeEmSaoPaulo());
  });

  it('outro escritorio so ve os proprios vinculos', async () => {
    const admB3 = await sessaoDe(emailAdmB);
    const itens = comOrigem(await sugeridas(admB3), 'FOLHA_MESTRE_INCOMPLETO');
    expect(itens.map((i) => i.vinculoId)).toEqual([vinculoB]);
  });

  it('PUT com salario aberto resolve a pendencia na proxima listagem', async () => {
    const antes = minhas(await sugeridas(admA2));
    expect(antes.some((i) => i.vinculoId === vinculoFeliz)).toBe(true);
    await enviar('put', admA2, `/folha/mestres/${vinculoFeliz}`, {
      cbo: '415105',
      salario: { valorCentavos: 500000, desde: diaMais(-5) },
    }).expect(200);
    const depois = minhas(await sugeridas(admA2));
    expect(depois.some((i) => i.vinculoId === vinculoFeliz)).toBe(false);
    const resolvidas = await ler(
      admA2,
      '/lembretes/sugeridos?estado=RESOLVIDA',
    ).expect(200);
    expect(
      (corpo(resolvidas) as unknown as Lista).itens.some(
        (i) =>
          i.origem === 'FOLHA_MESTRE_INCOMPLETO' &&
          i.vinculoId === vinculoFeliz,
      ),
    ).toBe(true);
  });
});
