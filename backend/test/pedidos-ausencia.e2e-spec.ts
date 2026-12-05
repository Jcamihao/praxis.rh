import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  cookiesSessao,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// HTTP real dos pedidos de ausencia, saldos, resumo e calendario por janela (modulo FERIAS).
// Datas FIXAS no futuro (2030) para o inicio nao ter passado; o desfazer usa um periodo passado de proposito.
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana-p-${sufixo}@escritorio.com`;
const emailAdm = `adm-p-${sufixo}@escritorio.com`;
const emailAdmB = `adm-pb-${sufixo}@escritorio.com`;
const emailAdmC = `adm-pc-${sufixo}@escritorio.com`;
const CNPJ = '11222333000181';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const modulos = new ModulosService(new AuditoriaService());

let A: string;
let B: string;
let C: string;
let admA: string;
let admB: string;
let admC: string;
let empresaA: string;
let empresaB: string;
let vinculoA: string;
let vinculoAdesl: string;
let vinculoB: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
type Pedido = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: string;
  fim: string;
  dias: number;
  situacao: string;
  origem: string;
  observacao: string | null;
  motivoRecusa?: string | null;
  decididoEm: string | null;
  criadoEm: string;
};
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'patch',
  s: Sessao,
  caminho: string,
  corpo?: unknown,
) => {
  const req = request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);
  return corpo === undefined ? req : req.send(corpo as object);
};

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

async function criarVinculo(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  dados: { dataAdmissao: string; dataDesligamento?: string },
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'Pessoa de teste' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId,
          cargo: 'Analista',
          dataAdmissao: new Date(`${dados.dataAdmissao}T00:00:00Z`),
          dataDesligamento: dados.dataDesligamento
            ? new Date(`${dados.dataDesligamento}T00:00:00Z`)
            : null,
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

// Cria um pedido e devolve o DTO (201).
const pedir = async (
  s: Sessao,
  corpo: Record<string, unknown>,
  esperado = 201,
): Promise<Pedido> =>
  (await enviar('post', s, '/ausencias/pedidos', corpo).expect(esperado))
    .body as Pedido;

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  B = await criarEscritorio(`PB-${sufixo}`);
  C = await criarEscritorio(`PC-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdm, papel: 'ADMIN' })
  ).id;
  admB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  admC = (
    await criarUsuario(C, { nome: 'Adm C', email: emailAdmC, papel: 'ADMIN' })
  ).id;
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'EB', cnpj: CNPJ },
    }),
  );
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'FERIAS']],
    [B, admB, ['PESSOAS', 'FERIAS']],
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
  vinculoA = await criarVinculo(A, admA, empresaA, {
    dataAdmissao: '2024-01-15',
  });
  vinculoAdesl = await criarVinculo(A, admA, empresaA, {
    dataAdmissao: '2024-01-15',
    dataDesligamento: '2025-06-30',
  });
  vinculoB = await criarVinculo(B, admB, empresaB, {
    dataAdmissao: '2024-01-15',
  });
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('autenticacao, CSRF e cabecalhos (pedidos)', () => {
  it('sem cookie: 401; POST sem CSRF: 403', async () => {
    await request(app.getHttpServer()).get('/ausencias/pedidos').expect(401);
    const s = await sessaoDe(emailAna);
    await request(app.getHttpServer())
      .post('/ausencias/pedidos')
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send({})
      .expect(403);
  });

  it('pedidos, resumo, saldos e calendario por janela: Cache-Control no-store', async () => {
    const s = await sessaoDe(emailAna);
    for (const caminho of [
      '/ausencias/pedidos',
      '/ausencias/resumo',
      '/ausencias/saldos',
      '/ausencias/calendario?de=2030-01-01&ate=2030-01-31',
    ]) {
      const r = await ler(s, caminho).expect(200);
      expect(r.headers['cache-control']).toBe('no-store');
    }
  });
});

describe('Cache-Control das escritas de pedido', () => {
  it('pedir, aprovar, desfazer e recusar respondem no-store', async () => {
    const s = await sessaoDe(emailAna);
    const r = await enviar('post', s, '/ausencias/pedidos', {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2035-01-08',
      fim: '2035-01-09',
    }).expect(201);
    expect(r.headers['cache-control']).toBe('no-store');
    const id = (r.body as Pedido).id;
    for (const [rota, corpo] of [
      ['aprovar', undefined],
      ['desfazer-decisao', undefined],
      ['recusar', { motivo: 'sem cobertura' }],
    ] as const) {
      const x = await enviar(
        'post',
        s,
        `/ausencias/${id}/${rota}`,
        corpo,
      ).expect(200);
      expect(x.headers['cache-control']).toBe('no-store');
    }
    await enviar('post', s, `/ausencias/${id}/cancelar`).expect(200);
  });
});

describe('modulo FERIAS nos pedidos', () => {
  it('escritorio sem FERIAS: 403 em pedidos, resumo e saldos', async () => {
    const s = await sessaoDe(emailAdmC);
    await ler(s, '/ausencias/pedidos').expect(403);
    await ler(s, '/ausencias/resumo').expect(403);
    await ler(s, '/ausencias/saldos').expect(403);
  });
});

describe('POST /ausencias/pedidos', () => {
  it('201: situacao PEDIDA, origem PEDIDO, decisao nula, observacao volta clara', async () => {
    const s = await sessaoDe(emailAna);
    const p = await pedir(s, {
      vinculoId: vinculoA,
      tipo: 'FERIAS',
      inicio: '2030-02-02',
      fim: '2030-02-16',
      observacao: 'ferias de fevereiro',
    });
    expect(p.situacao).toBe('PEDIDA');
    expect(p.origem).toBe('PEDIDO');
    expect(p.decididoEm).toBeNull();
    expect(p.dias).toBe(15);
    expect(p.observacao).toBe('ferias de fevereiro');
    expect(p.motivoRecusa).toBeNull();
  });

  it('observacao fica cifrada no banco e nao aparece na trilha', async () => {
    const s = await sessaoDe(emailAna);
    const p = await pedir(s, {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2025-03-03',
      fim: '2025-03-04',
      observacao: 'segredo-pedido-abc',
    });
    const linha = await tenant.run(A, (tx) =>
      tx.ausencia.findUnique({ where: { id: p.id } }),
    );
    expect(linha?.observacao).toMatch(/^v1\./);
    expect(linha?.observacao).not.toContain('segredo-pedido-abc');
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({ where: { alvo: `Ausencia:${p.id}` } }),
    );
    expect(JSON.stringify(trilha)).not.toContain('segredo-pedido-abc');
  });

  it('periodo ocupado por ausencia aprovada NAO bloqueia o pedido (sobreposicao so na aprovacao)', async () => {
    const s = await sessaoDe(emailAna);
    await enviar('post', s, '/ausencias', {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-03-10',
      fim: '2030-03-11',
    }).expect(201);
    await pedir(s, {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-03-10',
      fim: '2030-03-11',
    });
  });

  it('erros: observacao grande, campo a mais, vinculo desligado para ferias, vinculo alheio: 400/404 sem ecoar', async () => {
    const s = await sessaoDe(emailAna);
    const longa = 'z'.repeat(501);
    const r1 = await pedir(
      s,
      {
        vinculoId: vinculoA,
        tipo: 'ATESTADO',
        inicio: '2030-04-01',
        fim: '2030-04-02',
        observacao: longa,
      },
      400,
    );
    expect(JSON.stringify(r1)).not.toContain(longa);
    await enviar('post', s, '/ausencias/pedidos', {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-04-01',
      fim: '2030-04-02',
      extra: 1,
    }).expect(400);
    await pedir(
      s,
      {
        vinculoId: vinculoAdesl,
        tipo: 'FERIAS',
        inicio: '2030-05-02',
        fim: '2030-05-10',
      },
      400,
    );
    const sB = await sessaoDe(emailAdmB);
    await pedir(
      sB,
      {
        vinculoId: vinculoA,
        tipo: 'ATESTADO',
        inicio: '2030-04-01',
        fim: '2030-04-02',
      },
      404,
    );
  });
});

describe('aprovar, recusar e desfazer', () => {
  it('aprovar pedido de ferias: 200 PREVISTA com decididoEm; repetir = 200 igual; recusar depois = 409', async () => {
    const s = await sessaoDe(emailAdm);
    const p = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'FERIAS',
      inicio: '2031-02-02',
      fim: '2031-02-10',
    });
    const ok = (
      await enviar('post', s, `/ausencias/${p.id}/aprovar`).expect(200)
    ).body as Pedido;
    expect(ok.situacao).toBe('PREVISTA');
    expect(ok.decididoEm).not.toBeNull();
    const de_novo = (
      await enviar('post', s, `/ausencias/${p.id}/aprovar`).expect(200)
    ).body as Pedido;
    expect(de_novo.situacao).toBe('PREVISTA');
    await enviar('post', s, `/ausencias/${p.id}/recusar`, {}).expect(409);
  });

  it('aprovar pedido que cruza ausencia aprovada: 409 e continua PEDIDA', async () => {
    const s = await sessaoDe(emailAdm);
    const ana = await sessaoDe(emailAna);
    const p = await pedir(ana, {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-03-10',
      fim: '2030-03-11',
    });
    await enviar('post', s, `/ausencias/${p.id}/aprovar`).expect(409);
    const lista = (
      await ler(s, '/ausencias/pedidos?situacao=PEDIDA').expect(200)
    ).body as { itens: Pedido[] };
    expect(lista.itens.map((i) => i.id)).toContain(p.id);
  });

  it('recusar com motivo: motivo volta claro, fica cifrado no banco, nao vai para a trilha; repetir = 200', async () => {
    const s = await sessaoDe(emailAdm);
    const p = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-06-01',
      fim: '2030-06-02',
    });
    const r = (
      await enviar('post', s, `/ausencias/${p.id}/recusar`, {
        motivo: 'motivo-recusa-xyz',
      }).expect(200)
    ).body as Pedido;
    expect(r.situacao).toBe('RECUSADA');
    expect(r.motivoRecusa).toBe('motivo-recusa-xyz');
    const linha = await tenant.run(A, (tx) =>
      tx.ausencia.findUnique({ where: { id: p.id } }),
    );
    expect(linha?.motivoRecusa).toMatch(/^v1\./);
    expect(linha?.motivoRecusa).not.toContain('motivo-recusa-xyz');
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({ where: { alvo: `Ausencia:${p.id}` } }),
    );
    expect(JSON.stringify(trilha)).not.toContain('motivo-recusa-xyz');
    const de_novo = (
      await enviar('post', s, `/ausencias/${p.id}/recusar`, {}).expect(200)
    ).body as Pedido;
    expect(de_novo.situacao).toBe('RECUSADA');
    expect(de_novo.motivoRecusa).toBe('motivo-recusa-xyz');
  });

  it('motivo de 201 caracteres: 400 sem ecoar', async () => {
    const s = await sessaoDe(emailAdm);
    const p = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-07-01',
      fim: '2030-07-02',
    });
    const motivo = 'm'.repeat(201);
    const r = await enviar('post', s, `/ausencias/${p.id}/recusar`, {
      motivo,
    }).expect(400);
    expect(JSON.stringify(r.body)).not.toContain(motivo);
  });

  it('desfazer recusa com inicio no futuro: volta a PEDIDA sem decisao nem motivo', async () => {
    const s = await sessaoDe(emailAdm);
    const p = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-08-01',
      fim: '2030-08-02',
    });
    await enviar('post', s, `/ausencias/${p.id}/recusar`, {
      motivo: 'x-sem-valor',
    }).expect(200);
    const d = (
      await enviar('post', s, `/ausencias/${p.id}/desfazer-decisao`).expect(200)
    ).body as Pedido;
    expect(d.situacao).toBe('PEDIDA');
    expect(d.decididoEm).toBeNull();
    expect(d.motivoRecusa).toBeNull();
    const aprovado = (
      await enviar('post', s, `/ausencias/${p.id}/aprovar`).expect(200)
    ).body as Pedido;
    expect(aprovado.situacao).toBe('REGISTRADA');
  });

  it('desfazer aprovacao de periodo ja iniciado: 409; pedido de ausencia direta: 409 em aprovar', async () => {
    const s = await sessaoDe(emailAdm);
    const passado = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2025-05-01',
      fim: '2025-05-02',
    });
    await enviar('post', s, `/ausencias/${passado.id}/aprovar`).expect(200);
    await enviar('post', s, `/ausencias/${passado.id}/desfazer-decisao`).expect(
      409,
    );
    const direta = await enviar(
      'post',
      await sessaoDe(emailAna),
      '/ausencias',
      {
        vinculoId: vinculoA,
        tipo: 'FALTA',
        inicio: '2030-09-01',
        fim: '2030-09-01',
      },
    ).expect(201);
    const r = await enviar(
      'post',
      s,
      `/ausencias/${(direta.body as Pedido).id}/aprovar`,
    ).expect(409);
    expect(corpoDe(r).message).toBe('ausencia nao e pedido');
  });

  it('decidir pedido de outro escritorio: 404 para aprovar, recusar e desfazer', async () => {
    const p = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2030-10-01',
      fim: '2030-10-02',
    });
    const sB = await sessaoDe(emailAdmB);
    await enviar('post', sB, `/ausencias/${p.id}/aprovar`).expect(404);
    await enviar('post', sB, `/ausencias/${p.id}/recusar`, {}).expect(404);
    await enviar('post', sB, `/ausencias/${p.id}/desfazer-decisao`).expect(404);
  });
});

describe('GET /ausencias/pedidos (rotas fixas antes de :id)', () => {
  it('padrao PEDIDA; RECUSADA; TODAS inclui aceitos; situacao fora da lista: 400', async () => {
    const s = await sessaoDe(emailAdm);
    const pendentes = (await ler(s, '/ausencias/pedidos').expect(200)).body as {
      itens: Pedido[];
    };
    expect(pendentes.itens.every((i) => i.situacao === 'PEDIDA')).toBe(true);
    expect(pendentes.itens.every((i) => i.origem === 'PEDIDO')).toBe(true);
    const recusados = (
      await ler(s, '/ausencias/pedidos?situacao=RECUSADA').expect(200)
    ).body as { itens: Pedido[] };
    expect(recusados.itens.every((i) => i.situacao === 'RECUSADA')).toBe(true);
    const todos = (
      await ler(s, '/ausencias/pedidos?situacao=TODAS').expect(200)
    ).body as { itens: Pedido[] };
    expect(todos.itens.some((i) => i.situacao === 'PREVISTA')).toBe(true);
    await ler(s, '/ausencias/pedidos?situacao=PREVISTA').expect(400);
  });

  it('isolamento: B nao ve pedidos de A; filtro por empresa de outro escritorio vem vazio', async () => {
    const sB = await sessaoDe(emailAdmB);
    const r = (await ler(sB, '/ausencias/pedidos?situacao=TODAS').expect(200))
      .body as { itens: Pedido[] };
    const idsA = (
      await ler(
        await sessaoDe(emailAdm),
        '/ausencias/pedidos?situacao=TODAS',
      ).expect(200)
    ).body as { itens: Pedido[] };
    for (const item of idsA.itens)
      expect(r.itens.map((i) => i.id)).not.toContain(item.id);
    const porEmpresaAlheia = (
      await ler(
        sB,
        `/ausencias/pedidos?situacao=TODAS&empresaClienteId=${empresaA}`,
      ).expect(200)
    ).body as { itens: Pedido[] };
    expect(porEmpresaAlheia.itens).toEqual([]);
  });

  it('listar pedido com motivo ou observacao deixa rastro LEU', async () => {
    const s = await sessaoDe(emailAdm);
    await ler(s, '/ausencias/pedidos?situacao=RECUSADA').expect(200);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: A, acao: 'LEU', alvo: 'Ausencia' },
      }),
    );
    expect(trilha.length).toBeGreaterThan(0);
  });
});

describe('resumo e saldos', () => {
  it('resumo: 3 contadores; pedidos = pedidos PEDIDA do escritorio', async () => {
    const s = await sessaoDe(emailAdm);
    const r = (await ler(s, '/ausencias/resumo').expect(200)).body as Record<
      string,
      unknown
    >;
    expect(Object.keys(r).sort()).toEqual([
      'comAtestadoAgora',
      'emFeriasAgora',
      'pedidos',
    ]);
    const pendentes = (await ler(s, '/ausencias/pedidos').expect(200)).body as {
      itens: Pedido[];
    };
    expect(r.pedidos).toBe(pendentes.itens.length);
  });

  it('saldos: limite 1..50 e inteiro; vinculo desligado fora; saldo bate com saldo-ferias do vinculo', async () => {
    const s = await sessaoDe(emailAdm);
    for (const limite of ['0', '51', 'abc']) {
      await ler(s, `/ausencias/saldos?limite=${limite}`).expect(400);
    }
    const r = (await ler(s, '/ausencias/saldos?limite=50').expect(200))
      .body as { itens: { vinculoId: string; saldoDias: number }[] };
    expect(r.itens.map((i) => i.vinculoId)).not.toContain(vinculoAdesl);
    expect(r.itens.map((i) => i.vinculoId)).not.toContain(vinculoB);
    const saldoA = r.itens.find((i) => i.vinculoId === vinculoA);
    expect(saldoA).toBeDefined();
    const individual = (
      await ler(s, `/vinculos/${vinculoA}/saldo-ferias`).expect(200)
    ).body as { periodos: { saldo: number }[] };
    expect(saldoA?.saldoDias).toBe(
      individual.periodos.reduce((soma, p) => soma + p.saldo, 0),
    );
    const valores = r.itens.map((i) => i.saldoDias);
    expect(valores).toEqual([...valores].sort((a, b) => b - a));
  });
});

describe('GET /ausencias/calendario por janela', () => {
  it('janela: traz PEDIDA e PREVISTA, nao traz RECUSADA; sem campo dias', async () => {
    const s = await sessaoDe(emailAdm);
    const r = (
      await ler(s, '/ausencias/calendario?de=2030-02-01&ate=2030-02-28').expect(
        200,
      )
    ).body as { itens: { id: string; situacao: string }[]; dias?: unknown };
    expect(r.dias).toBeUndefined();
    expect(r.itens.some((i) => i.situacao === 'PEDIDA')).toBe(true);
    const abril = (
      await ler(s, '/ausencias/calendario?de=2030-04-01&ate=2030-04-30').expect(
        200,
      )
    ).body as { itens: { situacao: string }[] };
    expect(abril.itens.some((i) => i.situacao === 'RECUSADA')).toBe(false);
  });

  it('janela invalida: mes+de, sem nada, ate antes do de, mais de 92 dias: 400', async () => {
    const s = await sessaoDe(emailAdm);
    await ler(s, '/ausencias/calendario?mes=2030-02&de=2030-02-01').expect(400);
    await ler(s, '/ausencias/calendario').expect(400);
    await ler(s, '/ausencias/calendario?de=2030-02-10&ate=2030-02-01').expect(
      400,
    );
    await ler(s, '/ausencias/calendario?de=2030-01-01&ate=2030-04-03').expect(
      400,
    );
  });

  it('formato antigo com mes continua com dias do mes', async () => {
    const s = await sessaoDe(emailAdm);
    const r = (await ler(s, '/ausencias/calendario?mes=2025-02').expect(200))
      .body as { dias: unknown[] };
    expect(r.dias).toHaveLength(28);
  });
});

describe('ids e rotas', () => {
  it('ids de pedido sao UUID; aprovar com id invalido: 400 sem ecoar', async () => {
    const s = await sessaoDe(emailAdm);
    const r = await enviar('post', s, '/ausencias/nao-e-uuid/aprovar').expect(
      400,
    );
    expect(JSON.stringify(r.body)).not.toContain('nao-e-uuid');
    const p = await pedir(await sessaoDe(emailAna), {
      vinculoId: vinculoA,
      tipo: 'LICENCA',
      inicio: '2030-11-01',
      fim: '2030-11-02',
    });
    expect(p.id).toMatch(UUID_RE);
  });
});
