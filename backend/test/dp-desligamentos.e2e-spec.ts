import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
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

// HTTP real do desligamento assistido (DP fase 4, bloco H): painel materializa processo e
// checklist sob demanda, reancora quando o fato muda, maquina de estados e pagamento.
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `adm-dsl-${sufixo}@escritorio.com`;
const emailAna = `ana-dsl-${sufixo}@escritorio.com`;
const emailAdmG = `adm-dslg-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());

const somar = (iso: string, dias: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const proximoMes = (iso: string): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 1);
  return d.toISOString().slice(0, 7);
};
const hoje = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);

let D: string; // DP + PESSOAS + PONTO
let E: string; // escritorio alheio (empresa de outro escritorio)
let G: string; // sem DP
let admDId: string;
let anaDId: string;
let empresaD: string;
let empresaE: string;
let empresaT: string; // para o teste de truncamento
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (metodo: 'put', s: Sessao, caminho: string, corpo: unknown) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

const painel = (s: Sessao, empresa = empresaD) =>
  ler(s, `/dp/desligamentos?empresaId=${empresa}`);
const detalhe = (s: Sessao, vinculoId: string) =>
  ler(s, `/dp/desligamentos/${vinculoId}`);
const put = (
  s: Sessao,
  vinculoId: string,
  sufixoRota: string,
  corpo: unknown,
) => enviar('put', s, `/dp/desligamentos/${vinculoId}/${sufixoRota}`, corpo);

async function criarVinculo(
  empresaId: string,
  dataDesligamento: string | null,
): Promise<string> {
  const pessoaId = randomUUID();
  const vinculoId = randomUUID();
  await tenant.run(
    D,
    async (tx) => {
      await tx.pessoa.create({
        data: {
          id: pessoaId,
          escritorioId: D,
          nome: `Trabalhador ${vinculoId.slice(0, 6)}`,
        },
      });
      await tx.vinculo.create({
        data: {
          id: vinculoId,
          escritorioId: D,
          empresaClienteId: empresaId,
          pessoaId,
          cargo: 'Operador',
          dataAdmissao: new Date('2024-02-01T00:00:00Z'),
          dataDesligamento:
            dataDesligamento === null
              ? null
              : new Date(`${dataDesligamento}T00:00:00Z`),
          criadoPorId: admDId,
        },
      });
    },
    { usuarioId: admDId },
  );
  return vinculoId;
}

// Contagem de linhas da trilha do desligamento (acao + alvo exatos).
async function trilha(acao: string, alvo: string): Promise<number> {
  return tenant.run(D, (tx) =>
    tx.auditoria.count({ where: { escritorioId: D, acao, alvo } }),
  );
}

async function contarProcessos(vinculoId: string): Promise<number> {
  return tenant.run(D, (tx) =>
    tx.desligamentoProcesso.count({ where: { escritorioId: D, vinculoId } }),
  );
}

async function contarChecklists(vinculoId: string): Promise<number> {
  return tenant.run(D, (tx) =>
    tx.checklist.count({
      where: { escritorioId: D, vinculoId, evento: 'DESLIGAMENTO' },
    }),
  );
}

// pg_locks e visivel a qualquer papel: lock nao concedido = backend na fila de espera.
async function esperarBackendNaFilaDeLock(): Promise<void> {
  for (let tentativa = 0; tentativa < 50; tentativa += 1) {
    const [{ n }] = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_locks
        WHERE NOT granted AND locktype IN ('transactionid', 'tuple')`,
    );
    if (n > 0) return;
    await new Promise((resolver) => setTimeout(resolver, 100));
  }
  throw new Error('nenhum backend entrou na fila de lock');
}

// Backends na fila de lock que ja seguram RowExclusiveLock em DesligamentoProcesso (INSERT/UPDATE).
async function esperandoJaGravouProcesso(): Promise<number> {
  const [{ n }] = await comoOwner(
    (tx) =>
      tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM pg_locks gravou
      WHERE gravou.relation = '"DesligamentoProcesso"'::regclass
        AND gravou.mode = 'RowExclusiveLock' AND gravou.granted
        AND gravou.pid IN (SELECT pid FROM pg_locks WHERE NOT granted)`,
  );
  return n;
}

let adm: Sessao;
let ana: Sessao;
let admG: Sessao;
let v1: string; // desligamento futuro com aviso previo
let fato1: string;
let v2: string; // desligamento passado, usado no fluxo de pagamento e conclusao
let fato2: string;
let vSemDesligamento: string;

beforeAll(async () => {
  app = await criarApp();
  D = await criarEscritorio(`DSL-${sufixo}`);
  E = await criarEscritorio(`DSLE-${sufixo}`);
  G = await criarEscritorio(`DSLG-${sufixo}`);
  admDId = (
    await criarUsuario(D, { nome: 'Adm D', email: emailAdm, papel: 'ADMIN' })
  ).id;
  anaDId = (
    await criarUsuario(D, { nome: 'Ana D', email: emailAna, papel: 'ANALISTA' })
  ).id;
  const admGId = (
    await criarUsuario(G, { nome: 'Adm G', email: emailAdmG, papel: 'ADMIN' })
  ).id;
  for (const [esc, usu, mods] of [
    [D, admDId, ['PESSOAS', 'PONTO', 'DP']],
    [D, anaDId, ['PESSOAS', 'DP']],
    [G, admGId, ['PESSOAS']],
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
  empresaD = randomUUID();
  empresaE = randomUUID();
  empresaT = randomUUID();
  await tenant.run(
    D,
    async (tx) => {
      await tx.empresaCliente.create({
        data: {
          id: empresaD,
          escritorioId: D,
          nome: 'ED',
          cnpj: '22222333000182',
        },
      });
      await tx.empresaCliente.create({
        data: {
          id: empresaT,
          escritorioId: D,
          nome: 'ET',
          cnpj: '33333444000109',
        },
      });
    },
    { usuarioId: admDId },
  );
  await tenant.run(E, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaE,
        escritorioId: E,
        nome: 'EE',
        cnpj: '44444555000156',
      },
    }),
  );
  adm = await sessaoDe(emailAdm);
  ana = await sessaoDe(emailAna);
  admG = await sessaoDe(emailAdmG);
  fato1 = somar(hoje, 20);
  fato2 = somar(hoje, -2);
  v1 = await criarVinculo(empresaD, fato1);
  v2 = await criarVinculo(empresaD, fato2);
  vSemDesligamento = await criarVinculo(empresaD, null);
  await tenant.run(
    D,
    (tx) =>
      tx.avisoPrevio.create({
        data: {
          escritorioId: D,
          vinculoId: v1,
          tipo: 'INDENIZADO',
          inicio: new Date(`${fato1}T00:00:00Z`),
          fim: new Date(`${somar(fato1, 29)}T00:00:00Z`),
          reducao: 'NENHUMA',
          criadoPorId: admDId,
        },
      }),
    { usuarioId: admDId },
  );
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([D, E, G]);
  await prisma.$disconnect();
});

describe('painel e materializacao', () => {
  it('exige modulo DP', async () => {
    const r = await painel(admG).expect(403);
    expect(corpoDe(r).message).toBe('Modulo nao contratado');
  });

  it('empresa de outro escritorio da 404', async () => {
    await painel(adm, empresaE).expect(404);
  });

  it('painel materializa processo ABERTO e checklist DESLIGAMENTO com prazo e aviso', async () => {
    const corpo = corpoDe(await painel(adm).expect(200));
    const itens = corpo.itens as Record<string, unknown>[];
    expect(itens.map((i) => i.vinculoId)).not.toContain(vSemDesligamento);
    expect(itens.find((i) => i.vinculoId === v1)).toMatchObject({
      estado: 'ABERTO',
      dataFato: fato1,
      prazoPagamento: somar(fato1, 10),
      vencido: false,
      semMotivo: true,
      aviso: { tipo: 'INDENIZADO', inicio: fato1, fim: somar(fato1, 29) },
    });
    const checklists = corpoDe(
      await ler(adm, '/dp/checklists?evento=DESLIGAMENTO').expect(200),
    ).itens as {
      vinculoId: string;
      passos: { codigo: string; alvoEm: string }[];
    }[];
    const doVinculo = checklists.find((c) => c.vinculoId === v1);
    expect(doVinculo?.passos).toHaveLength(4);
    const s2299 = doVinculo?.passos.find((p) => p.codigo === 'ESOCIAL_S2299');
    expect(s2299?.alvoEm.startsWith(proximoMes(fato1))).toBe(true);
  });

  it('sync e idempotente: dois GETs nao duplicam e cada um audita uma leitura', async () => {
    const antes = await trilha('LEU', 'DesligamentoProcesso');
    await painel(adm).expect(200);
    await painel(adm).expect(200);
    expect(await trilha('LEU', 'DesligamentoProcesso')).toBe(antes + 2);
    expect(await contarProcessos(v1)).toBe(1);
    expect(await contarChecklists(v1)).toBe(1);
  });

  it('vinculo de outro escritorio da 404 em todas as rotas, inclusive o dossie', async () => {
    const usuarioE = (
      await criarUsuario(E, {
        nome: 'Adm E',
        email: `adm-dsle-${sufixo}@escritorio.com`,
        papel: 'ADMIN',
      })
    ).id;
    const pessoaE = randomUUID();
    const vinculoE = randomUUID();
    await tenant.run(
      E,
      async (tx) => {
        await tx.pessoa.create({
          data: { id: pessoaE, escritorioId: E, nome: 'Alheio' },
        });
        await tx.vinculo.create({
          data: {
            id: vinculoE,
            escritorioId: E,
            empresaClienteId: empresaE,
            pessoaId: pessoaE,
            cargo: 'Operador',
            dataAdmissao: new Date('2024-02-01T00:00:00Z'),
            dataDesligamento: new Date(`${somar(hoje, -3)}T00:00:00Z`),
            criadoPorId: usuarioE,
          },
        });
      },
      { usuarioId: usuarioE },
    );
    await detalhe(adm, vinculoE).expect(404);
    await ler(adm, `/dp/desligamentos/${vinculoE}/dossie`).expect(404);
    await put(adm, vinculoE, 'motivo', { motivo: 'JUSTA_CAUSA' }).expect(404);
    await put(adm, vinculoE, 'pagamento', { pagoEm: hoje }).expect(404);
    await put(adm, vinculoE, 'estado', { estado: 'CONCLUIDO' }).expect(404);
    const inexistente = await detalhe(adm, randomUUID()).expect(404);
    const alheio = await detalhe(adm, vinculoE).expect(404);
    expect(alheio.body).toEqual(inexistente.body);
    expect(await contarProcessos(vinculoE)).toBe(0);
  });

  it('vinculo sem desligamento da 404 nas rotas do processo', async () => {
    await detalhe(adm, vSemDesligamento).expect(404);
    await put(adm, vSemDesligamento, 'motivo', {
      motivo: 'JUSTA_CAUSA',
    }).expect(404);
  });

  it('GET concorrente do mesmo vinculo recem-desligado: 200 nos dois e 1 processo e 1 checklist', async () => {
    const vC = await criarVinculo(empresaD, somar(hoje, -3));
    const [a, b] = await Promise.all([painel(adm), painel(adm)]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await contarProcessos(vC)).toBe(1);
    expect(await contarChecklists(vC)).toBe(1);
  });

  it('rajada de 6 GETs concorrentes do mesmo vinculo: todos 200 e um processo so', async () => {
    const vR = await criarVinculo(empresaD, somar(hoje, -4));
    const respostas = await Promise.all(
      Array.from({ length: 6 }, () => painel(adm)),
    );
    expect(respostas.map((r) => r.status)).toEqual([
      200, 200, 200, 200, 200, 200,
    ]);
    expect(await contarProcessos(vR)).toBe(1);
    expect(await contarChecklists(vR)).toBe(1);
  });

  it('GET espera o lock da linha do vinculo (FOR NO KEY UPDATE) antes de ler ou gravar qualquer coisa', async () => {
    const vL = await criarVinculo(empresaD, somar(hoje, -5));
    let soltar!: () => void;
    let travou!: () => void;
    const emEspera = new Promise<void>((resolver) => (soltar = resolver));
    const travado = new Promise<void>((resolver) => (travou = resolver));
    // Outra transacao (dono do banco) segura a linha do vinculo; o GET precisa esperar.
    const dono = comoOwner(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Vinculo"
        WHERE "id" = ${vL} AND "escritorioId" = ${D} FOR NO KEY UPDATE`;
      travou();
      await emEspera;
    }, D);
    await travado;
    let respondeu = false;
    const resposta = detalhe(adm, vL).then((r) => {
      respondeu = true;
      return r;
    });
    await esperarBackendNaFilaDeLock();
    await new Promise((resolver) => setTimeout(resolver, 400));
    expect(respondeu).toBe(false);
    // Quem espera o lock ainda nao gravou nada (sem RowExclusiveLock em DesligamentoProcesso):
    // a trava e a primeira coisa que o garantirProcesso faz.
    expect(await esperandoJaGravouProcesso()).toBe(0);
    soltar();
    await dono;
    expect((await resposta).status).toBe(200);
    expect(await contarProcessos(vL)).toBe(1);
    expect(await contarChecklists(vL)).toBe(1);
  }, 30000);

  it('painel trunca em 200 e marca truncado', async () => {
    const pessoas = Array.from({ length: 201 }, () => randomUUID());
    const vinculos = pessoas.map((pessoaId) => ({
      id: randomUUID(),
      pessoaId,
    }));
    await tenant.run(
      D,
      async (tx) => {
        await tx.pessoa.createMany({
          data: pessoas.map((id) => ({
            id,
            escritorioId: D,
            nome: `Lote ${id.slice(0, 6)}`,
          })),
        });
        await tx.vinculo.createMany({
          data: vinculos.map((v) => ({
            id: v.id,
            escritorioId: D,
            empresaClienteId: empresaT,
            pessoaId: v.pessoaId,
            cargo: 'Operador',
            dataAdmissao: new Date('2024-02-01T00:00:00Z'),
            dataDesligamento: new Date(`${somar(hoje, -1)}T00:00:00Z`),
            criadoPorId: admDId,
          })),
        });
      },
      { usuarioId: admDId },
    );
    const corpo = corpoDe(await painel(adm, empresaT).expect(200));
    expect(corpo.truncado).toBe(true);
    expect((corpo.itens as unknown[]).length).toBe(200);
  }, 60000);
});

describe('motivo, pagamento e estado', () => {
  it('motivo: 400 fora do enum, grava e limpa com trilha', async () => {
    await detalhe(adm, v1).expect(200);
    await put(adm, v1, 'motivo', { motivo: 'INVENTADO' }).expect(400);
    const gravado = corpoDe(
      await put(adm, v1, 'motivo', { motivo: 'SEM_JUSTA_CAUSA' }).expect(200),
    );
    expect(gravado.motivo).toBe('SEM_JUSTA_CAUSA');
    expect(
      await trilha('ALTEROU', `DesligamentoProcesso:${v1}`),
    ).toBeGreaterThan(0);
    const limpo = corpoDe(
      await put(adm, v1, 'motivo', { motivo: null }).expect(200),
    );
    expect(limpo.semMotivo).toBe(true);
  });

  it('pagamento: 400 em formato e antes do fato; 409 ao limpar em CONCLUIDO', async () => {
    await put(adm, v1, 'pagamento', { pagoEm: 'ontem' }).expect(400);
    const antes = corpoDe(
      await put(adm, v1, 'pagamento', { pagoEm: hoje }).expect(400),
    );
    expect(antes.message).toBe('pagoEm anterior ao desligamento');
    await put(adm, v1, 'pagamento', { pagoEm: fato1 }).expect(200);
    await put(adm, v1, 'estado', { estado: 'CONCLUIDO' }).expect(200);
    await put(adm, v1, 'pagamento', { pagoEm: null }).expect(409);
    await put(adm, v1, 'estado', { estado: 'ABERTO' }).expect(200);
    await put(adm, v1, 'pagamento', { pagoEm: null }).expect(200);
  });

  it('concluir exige pagamento; reabrir e so ADMIN; idempotencia nao audita de novo', async () => {
    const sem = corpoDe(
      await put(adm, v2, 'estado', { estado: 'CONCLUIDO' }).expect(409),
    );
    expect(sem.message).toBe('pagamento nao registrado');
    await put(adm, v2, 'pagamento', { pagoEm: hoje }).expect(200);
    const concluido = corpoDe(
      await put(adm, v2, 'estado', { estado: 'CONCLUIDO' }).expect(200),
    );
    expect(concluido).toMatchObject({ estado: 'CONCLUIDO' });
    expect(typeof concluido.concluidoPorId).toBe('string');
    expect(typeof concluido.concluidoEm).toBe('string');
    const reabrirAna = corpoDe(
      await put(ana, v2, 'estado', { estado: 'ABERTO' }).expect(403),
    );
    expect(reabrirAna.message).toBe('apenas ADMIN reabre');
    await put(adm, v2, 'estado', { estado: 'ABERTO' }).expect(200);
    const alteracoes = await trilha('ALTEROU', `DesligamentoProcesso:${v2}`);
    await put(adm, v2, 'estado', { estado: 'ABERTO' }).expect(200);
    expect(await trilha('ALTEROU', `DesligamentoProcesso:${v2}`)).toBe(
      alteracoes,
    );
  });

  it('detalhe: orientacoes por motivo e sem FOLHA a rescisao fica null', async () => {
    await put(adm, v2, 'motivo', { motivo: 'JUSTA_CAUSA' }).expect(200);
    const corpo = corpoDe(await detalhe(adm, v2).expect(200));
    expect(corpo.rescisao).toBeNull();
    expect((corpo.orientacoes as { fgts: string[] }).fgts).toContain(
      'sem saque do FGTS',
    );
    expect(corpo.semMotivo).toBe(false);
  });

  it('fato remarcado reseta o processo e nasce checklist novo para a data nova', async () => {
    const novaFato = somar(hoje, 25);
    await comoOwner(
      (tx) =>
        tx.vinculo.update({
          where: { id: v1 },
          data: { dataDesligamento: new Date(`${novaFato}T00:00:00Z`) },
        }),
      D,
    );
    const linha = (
      corpoDe(await painel(adm).expect(200)).itens as Record<string, unknown>[]
    ).find((i) => i.vinculoId === v1);
    expect(linha).toMatchObject({
      dataFato: novaFato,
      estado: 'ABERTO',
      motivo: null,
      pagoEm: null,
      prazoPagamento: somar(novaFato, 10),
    });
    expect(await contarChecklists(v1)).toBe(2);
  });

  it('detalhe com FOLHA ativa mostra so id, tipo e criadoEm da rescisao, nunca o resultado', async () => {
    await tenant.run(
      D,
      (tx) =>
        modulos.ligar(tx, { escritorioId: D, usuarioId: admDId }, 'FOLHA'),
      { usuarioId: admDId },
    );
    await tenant.run(
      D,
      (tx) =>
        tx.rescisaoCalculo.create({
          data: {
            escritorioId: D,
            empresaClienteId: empresaD,
            vinculoId: v2,
            tipo: 'SEM_JUSTA_CAUSA',
            dataDesligamento: new Date(`${fato2}T00:00:00Z`),
            resultado: { bruto: 'SEGREDO-RESC-9X' },
            criadoPorId: admDId,
          },
        }),
      { usuarioId: admDId },
    );
    const r = await detalhe(adm, v2).expect(200);
    expect(corpoDe(r).rescisao).toMatchObject({ tipo: 'SEM_JUSTA_CAUSA' });
    expect(r.text).not.toContain('SEGREDO-RESC-9X');
  });
});

describe('fonte DESLIGAMENTO_PRAZO no motor 18', () => {
  const lista = async (caminho: string) =>
    corpoDe(await ler(adm, caminho).expect(200)).itens as Record<
      string,
      unknown
    >[];
  const daFonte = (itens: Record<string, unknown>[], vinculoId: string) =>
    itens.filter(
      (i) => i.origem === 'DESLIGAMENTO_PRAZO' && i.vinculoId === vinculoId,
    );

  it('desligamento que nunca abriu no painel gera SUGERIDA e nao materializa processo', async () => {
    const vSem = await criarVinculo(empresaD, somar(hoje, -8));
    const minhas = daFonte(await lista('/lembretes/sugeridos'), vSem);
    expect(minhas).toHaveLength(1);
    expect(minhas[0]).toMatchObject({
      estado: 'SUGERIDA',
      venceEm: somar(hoje, 2),
    });
    expect(await contarProcessos(vSem)).toBe(0);
    const chaves = await tenant.run(D, (tx) =>
      tx.pendenciaRegra.findMany({
        where: {
          escritorioId: D,
          origem: 'DESLIGAMENTO_PRAZO',
          vinculoId: vSem,
        },
        select: { chave: true },
      }),
    );
    expect(chaves.map((c) => c.chave)).toEqual([
      `DESLIG:${vSem}:${somar(hoje, 2)}`,
    ]);
  });

  it('pagamento registrado resolve a pendencia na proxima listagem', async () => {
    const vPago = await criarVinculo(empresaD, somar(hoje, -8));
    await lista('/lembretes/sugeridos');
    await put(adm, vPago, 'pagamento', { pagoEm: hoje }).expect(200);
    const resolvidas = daFonte(
      await lista('/lembretes/sugeridos?estado=RESOLVIDA'),
      vPago,
    );
    expect(resolvidas).toHaveLength(1);
    expect(daFonte(await lista('/lembretes/sugeridos'), vPago)).toHaveLength(0);
  });

  it('vinculo reaberto nao gera pendencia e a que existia resolve', async () => {
    const vReaberto = await criarVinculo(empresaD, null);
    expect(daFonte(await lista('/lembretes/sugeridos'), vReaberto)).toEqual([]);
    const vDepois = await criarVinculo(empresaD, somar(hoje, -8));
    expect(daFonte(await lista('/lembretes/sugeridos'), vDepois)).toHaveLength(
      1,
    );
    await tenant.run(
      D,
      (tx) =>
        tx.vinculo.update({
          where: { id: vDepois },
          data: { dataDesligamento: null },
        }),
      D,
    );
    expect(daFonte(await lista('/lembretes/sugeridos'), vDepois)).toEqual([]);
    expect(
      daFonte(await lista('/lembretes/sugeridos?estado=RESOLVIDA'), vDepois),
    ).toHaveLength(1);
  });

  it('fato remarcado depois do pagamento registrado volta a gerar pendencia (processo ainda ancorado na data velha)', async () => {
    const vRemarcado = await criarVinculo(empresaD, somar(hoje, -8));
    await put(adm, vRemarcado, 'pagamento', { pagoEm: hoje }).expect(200);
    expect(daFonte(await lista('/lembretes/sugeridos'), vRemarcado)).toEqual(
      [],
    );
    await tenant.run(
      D,
      (tx) =>
        tx.vinculo.update({
          where: { id: vRemarcado },
          data: {
            dataDesligamento: new Date(`${somar(hoje, -6)}T00:00:00Z`),
          },
        }),
      { usuarioId: admDId },
    );
    const minhas = daFonte(await lista('/lembretes/sugeridos'), vRemarcado);
    expect(minhas).toHaveLength(1);
    expect(minhas[0]).toMatchObject({ venceEm: somar(hoje, 4) });
  });

  it('201 vinculos ja pagos mais antigos nao escondem a pendencia de um vinculo mais novo (filtro no banco)', async () => {
    const pagos = Array.from({ length: 201 }, () => ({
      id: randomUUID(),
      pessoaId: randomUUID(),
    }));
    const fatoPago = somar(hoje, -9);
    await tenant.run(
      D,
      async (tx) => {
        await tx.pessoa.createMany({
          data: pagos.map((p) => ({
            id: p.pessoaId,
            escritorioId: D,
            nome: `Pago ${p.id.slice(0, 6)}`,
          })),
        });
        await tx.vinculo.createMany({
          data: pagos.map((p) => ({
            id: p.id,
            escritorioId: D,
            empresaClienteId: empresaT,
            pessoaId: p.pessoaId,
            cargo: 'Operador',
            dataAdmissao: new Date('2024-02-01T00:00:00Z'),
            dataDesligamento: new Date(`${fatoPago}T00:00:00Z`),
            criadoPorId: admDId,
          })),
        });
        await tx.desligamentoProcesso.createMany({
          data: pagos.map((p) => ({
            escritorioId: D,
            vinculoId: p.id,
            dataFato: new Date(`${fatoPago}T00:00:00Z`),
            pagoEm: new Date(`${hoje}T00:00:00Z`),
          })),
        });
      },
      { usuarioId: admDId },
    );
    const vPendente = await criarVinculo(empresaD, somar(hoje, -5));
    expect(
      daFonte(await lista('/lembretes/sugeridos'), vPendente),
    ).toHaveLength(1);
  }, 60000);

  it('desligamento fora da janela de 30 dias nao gera pendencia', async () => {
    const vAntigo = await criarVinculo(empresaD, somar(hoje, -31));
    expect(daFonte(await lista('/lembretes/sugeridos'), vAntigo)).toEqual([]);
  });

  it('201 vinculos ativos (sem desligamento) nao tornam a coleta incompleta: o pagamento ainda resolve a pendencia', async () => {
    const ativos = Array.from({ length: 201 }, () => ({
      id: randomUUID(),
      pessoaId: randomUUID(),
    }));
    await tenant.run(
      D,
      async (tx) => {
        await tx.pessoa.createMany({
          data: ativos.map((p) => ({
            id: p.pessoaId,
            escritorioId: D,
            nome: `Ativo ${p.id.slice(0, 6)}`,
          })),
        });
        await tx.vinculo.createMany({
          data: ativos.map((p) => ({
            id: p.id,
            escritorioId: D,
            empresaClienteId: empresaT,
            pessoaId: p.pessoaId,
            cargo: 'Operador',
            dataAdmissao: new Date('2024-02-01T00:00:00Z'),
            criadoPorId: admDId,
          })),
        });
      },
      { usuarioId: admDId },
    );
    const vP = await criarVinculo(empresaD, somar(hoje, -8));
    // A lista devolve ate 100 itens e outras fontes reagem aos 201 ativos: confere no banco.
    const estadoDaPendencia = async () => {
      await lista('/lembretes/sugeridos');
      const linhas = await tenant.run(D, (tx) =>
        tx.pendenciaRegra.findMany({
          where: {
            escritorioId: D,
            origem: 'DESLIGAMENTO_PRAZO',
            vinculoId: vP,
          },
          select: { estado: true },
        }),
      );
      return linhas.map((l) => l.estado);
    };
    expect(await estadoDaPendencia()).toEqual(['SUGERIDA']);
    await put(adm, vP, 'pagamento', { pagoEm: hoje }).expect(200);
    expect(await estadoDaPendencia()).toEqual(['RESOLVIDA']);
  }, 60000);
});

describe('dossie de referencia do desligamento', () => {
  let vDossie: string;
  let asoOriginal: string;
  const segredos = [
    'ESPECIE-SECRETA-9X',
    'OBS-SECRETA-9X',
    'OBS-ASO-SECRETA-9X',
    'RESULTADO-SECRETO-9X',
    'EMISSOR-SECRETO-9X',
    'VALOR-SECRETO-9X',
  ];

  beforeAll(async () => {
    vDossie = await criarVinculo(empresaD, somar(hoje, -3));
    asoOriginal = randomUUID();
    const realizada = new Date(`${somar(hoje, -5)}T00:00:00Z`);
    await tenant.run(
      D,
      async (tx) => {
        await tx.aso.create({
          data: {
            id: asoOriginal,
            escritorioId: D,
            empresaClienteId: empresaD,
            vinculoId: vDossie,
            tipo: 'DEMISSIONAL',
            realizadaEm: realizada,
            resultadoCifrada: 'RESULTADO-SECRETO-9X',
            emissorCifrada: 'EMISSOR-SECRETO-9X',
            observacaoCifrada: 'OBS-ASO-SECRETA-9X',
            criadoPorId: admDId,
          },
        });
        await tx.aso.create({
          data: {
            escritorioId: D,
            empresaClienteId: empresaD,
            vinculoId: vDossie,
            tipo: 'DEMISSIONAL',
            realizadaEm: realizada,
            resultadoCifrada: 'RESULTADO-2-9X',
            emissorCifrada: 'EMISSOR-2-9X',
            corrigindoId: asoOriginal,
            criadoPorId: admDId,
          },
        });
        await tx.afastamento.create({
          data: {
            escritorioId: D,
            empresaClienteId: empresaD,
            vinculoId: vDossie,
            especieCifrada: 'ESPECIE-SECRETA-9X',
            inicio: new Date(`${somar(hoje, -60)}T00:00:00Z`),
            criadoPorId: admDId,
          },
        });
        await tx.ausencia.create({
          data: {
            escritorioId: D,
            vinculoId: vDossie,
            tipo: 'ATESTADO',
            inicio: new Date(`${somar(hoje, -40)}T00:00:00Z`),
            fim: new Date(`${somar(hoje, -38)}T00:00:00Z`),
            situacao: 'REGISTRADA',
            origem: 'DIRETA',
            observacao: 'OBS-SECRETA-9X',
            criadoPorId: admDId,
          },
        });
        const competencia = await tx.competenciaFolha.create({
          data: {
            escritorioId: D,
            empresaClienteId: empresaD,
            ano: 2026,
            mes: 11,
          },
        });
        await tx.consolidacaoVinculo.create({
          data: {
            escritorioId: D,
            empresaClienteId: empresaD,
            competenciaId: competencia.id,
            vinculoId: vDossie,
            dados: { vinculoId: vDossie, salario: 'VALOR-SECRETO-9X' },
            corrigidoEm: new Date(),
          },
        });
      },
      { usuarioId: admDId },
    );
  });

  it('CSV com secoes, ASO corrigenda apontando o original e nenhum conteudo sensivel', async () => {
    const r = await ler(adm, `/dp/desligamentos/${vDossie}/dossie`).expect(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    expect(r.headers['content-disposition']).toContain(`dossie-${vDossie}.csv`);
    expect(r.text).toContain('secao,data,titulo,detalhe');
    expect(r.text).toContain(
      `ASOS,${somar(hoje, -5)},DEMISSIONAL,correcao de ${asoOriginal}`,
    );
    expect(r.text).toMatch(/AFASTAMENTOS,\d{4}-\d{2}-\d{2},afastamento,aberto/);
    expect(r.text).toContain('PONTO,2026-11,');
    expect(r.text).toContain('FATO,');
    for (const segredo of segredos) expect(r.text).not.toContain(segredo);
    expect(r.text).not.toContain('R$');
  });

  it('cabecalhos do dossie: attachment seguro, no-store e nosniff', async () => {
    const r = await ler(adm, `/dp/desligamentos/${vDossie}/dossie`).expect(200);
    expect(r.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(r.headers['content-disposition']).toBe(
      `attachment; filename="dossie-${vDossie}.csv"`,
    );
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });

  it('texto livre que comeca com formula sai neutralizado no CSV', async () => {
    const vFormula = await criarVinculo(empresaD, somar(hoje, -3));
    await tenant.run(
      D,
      (tx) =>
        tx.vinculo.update({
          where: { id: vFormula },
          data: { cargo: '=HYPERLINK("http://x")' },
        }),
      { usuarioId: admDId },
    );
    const r = await ler(adm, `/dp/desligamentos/${vFormula}/dossie`).expect(
      200,
    );
    expect(r.text).toContain(',"\'=HYPERLINK(""http://x"")"');
    expect(r.text).not.toContain(',=HYPERLINK');
  });

  it('cada dossie audita EXPOROU do desligamento e LEU de ASO', async () => {
    const alvoDossie = `DesligamentoProcesso:${vDossie}`;
    const expAntes = await trilha('EXPOROU', alvoDossie);
    const leuAntes = await trilha('LEU', 'Aso');
    await ler(adm, `/dp/desligamentos/${vDossie}/dossie`).expect(200);
    expect(await trilha('EXPOROU', alvoDossie)).toBe(expAntes + 1);
    expect(await trilha('LEU', 'Aso')).toBe(leuAntes + 1);
  });

  it('teto de 30 dossies por hora por usuario: a 31a sai 429', async () => {
    for (let i = 0; i < 30; i++) {
      await ler(ana, `/dp/desligamentos/${vDossie}/dossie`).expect(200);
    }
    const recusa = await ler(ana, `/dp/desligamentos/${vDossie}/dossie`).expect(
      429,
    );
    expect(recusa.headers['retry-after']).toBeDefined();
  });
});
