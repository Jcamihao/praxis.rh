import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { LembretesService } from '../src/lembretes/lembretes.service';
import { PendenciasRegraRepositorio } from '../src/lembretes/pendencias/pendencias-regra.repositorio';
import { ModulosService } from '../src/modulos/modulos.service';
import { ateDia } from '../src/documentos/validade';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { aadDaPendencia } from '../src/lembretes/pendencias/campos';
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
  type UsuarioTeste,
} from './auth-fixtures';

// HTTP real + banco real: pendencias sugeridas por regra (documento vencendo), aceite, dispensa, isolamento.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `pr-adm-${sufixo}@escritorio.com`;
const emailAna = `pr-ana-${sufixo}@escritorio.com`;
const emailAdmB = `pr-adm-b-${sufixo}@escritorio.com`;
const CPF_CANARIO = '529.982.247-25';
const TELEFONE_CANARIO = '(11) 99999-0000';

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Pendencia = {
  id: string;
  origem: string;
  titulo: string;
  venceEm: string;
  estado: string;
  lembreteId: string | null;
  decididoEm: string | null;
  resolvidoEm: string | null;
};

let app: NestExpressApplication;
let A: string;
let B: string;
let C: string;
let adminA: UsuarioTeste;
let admB: UsuarioTeste;
let sAdm: Sessao;
let sAna: Sessao;
let sAdmB: Sessao;

const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;
const dia = (n: number) => ateDia(new Date(), n);
const CNPJ = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

const escrever = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

const alterar = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .patch(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

// Cenario: pessoa (nome pelo HTTP, cifrado), admissao COMPLETA, documento APROVADO com validade e vinculo ativo.
async function cenario(
  sessao: Sessao,
  escritorioId: string,
  empresaClienteId: string,
  criadoPorId: string,
  nome: string,
  validade: string | null,
  tipo = 'RG_CNH',
): Promise<{
  pessoaId: string;
  admissaoId: string;
  vinculoId: string;
  documentoId: string;
}> {
  const pessoaId = corpo(
    await escrever(sessao, '/pessoas').send({ nome }).expect(201),
  ).id as string;
  const patch = await alterar(sessao, `/pessoas/${pessoaId}`).send({
    cpf: CPF_CANARIO,
    rg: '12.345.678-9',
    nascimento: '1990-05-17',
    endereco: 'Rua Exemplo, 100, Centro',
    telefone: TELEFONE_CANARIO,
  });
  if (patch.status !== 200)
    throw new Error(
      `patch pessoa ${patch.status} ${JSON.stringify(patch.body)}`,
    );
  const admissaoId = randomUUID();
  const vinculoId = randomUUID();
  const documentoId = randomUUID();
  const arquivoId = randomUUID();
  await tenant.run(escritorioId, async (tx) => {
    await tx.admissao.create({
      data: {
        id: admissaoId,
        escritorioId,
        empresaClienteId,
        pessoaId,
        cargo: 'Auxiliar',
        dataInicio: new Date('2026-01-05T00:00:00Z'),
        status: 'COMPLETA',
        criadoPorId,
      },
    });
    await tx.arquivo.create({
      data: { id: arquivoId, escritorioId, local: 'MINIO' },
    });
    await tx.documentoEnviado.create({
      data: {
        id: documentoId,
        escritorioId,
        admissaoId,
        tipo,
        obrigatorio: true,
        status: 'APROVADO',
        mime: 'application/pdf',
        tamanho: 200,
        arquivoId,
        enviadoEm: new Date(),
        validade: validade ? new Date(`${validade}T00:00:00Z`) : null,
      },
    });
    await tx.vinculo.create({
      data: {
        id: vinculoId,
        escritorioId,
        pessoaId,
        empresaClienteId,
        cargo: 'Auxiliar',
        dataAdmissao: new Date('2026-01-05T00:00:00Z'),
        admissaoId,
        criadoPorId,
      },
    });
  });
  return { pessoaId, admissaoId, vinculoId, documentoId };
}

async function empresaEm(escritorioId: string): Promise<string> {
  const id = randomUUID();
  await tenant.run(escritorioId, (tx) =>
    tx.empresaCliente.create({
      data: { id, escritorioId, nome: 'Empresa', cnpj: CNPJ() },
    }),
  );
  return id;
}

async function ligarModulos(
  escritorioId: string,
  usuarioId: string,
  nomes: ('PESSOAS' | 'ADMISSAO')[],
) {
  for (const nome of nomes) {
    await tenant.run(
      escritorioId,
      (tx) => modulos.ligar(tx, { escritorioId, usuarioId }, nome),
      { usuarioId },
    );
  }
}

async function listaDe(
  s: Sessao,
  estado?: string,
): Promise<{ itens: Pendencia[]; total: number }> {
  const q = estado ? `?estado=${estado}` : '';
  return corpo(
    await ler(s, `/lembretes/sugeridos${q}`).expect(200),
  ) as unknown as {
    itens: Pendencia[];
    total: number;
  };
}

beforeAll(async () => {
  app = await criarApp();
  A = await criarEscritorio(`PRA-${sufixo}`);
  B = await criarEscritorio(`PRB-${sufixo}`);
  C = await criarEscritorio(`PRC-${sufixo}`);
  adminA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdm,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  await ligarModulos(A, adminA.id, ['PESSOAS', 'ADMISSAO']);
  await ligarModulos(B, admB.id, ['PESSOAS', 'ADMISSAO']);
  sAdm = await sessaoDe(emailAdm);
  sAna = await sessaoDe(emailAna);
  sAdmB = await sessaoDe(emailAdmB);
});

afterAll(async () => {
  await apagarEscritorios([A, B, C].filter(Boolean));
  await app?.close();
  await prisma.$disconnect();
});

describe('sugestao a partir de documento vencendo', () => {
  let empresaA: string;
  let docA: string;

  beforeAll(async () => {
    empresaA = await empresaEm(A);
    const c = await cenario(sAna, A, empresaA, adminA.id, 'Ana Souza', dia(10));
    docA = c.documentoId;
  });

  it('documento que vence em 10 dias gera uma sugestao com titulo e data', async () => {
    const lista = await listaDe(sAdm);
    const sug = lista.itens.find((p) =>
      p.titulo.startsWith('Documento RG_CNH de Ana Souza'),
    );
    expect(sug).toBeDefined();
    expect(sug?.estado).toBe('SUGERIDA');
    expect(sug?.venceEm).toBe(dia(10));
    expect(sug?.titulo).toContain('vence em');
  });

  it('listar duas vezes nao duplica (uma linha por chave)', async () => {
    await listaDe(sAdm);
    const segunda = await listaDe(sAdm);
    const linhas = await tenant.run(A, (tx) =>
      tx.pendenciaRegra.count({
        where: { escritorioId: A, chave: { startsWith: `DOC:${docA}:` } },
      }),
    );
    expect(linhas).toBe(1);
    expect(segunda.total).toBeGreaterThan(0);
  });

  it('cinco leituras concorrentes nao duplicam nem dao erro', async () => {
    const empresa = await empresaEm(A);
    const doc = await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Lia Concorrente',
      dia(13),
    );
    // Cada leitura le "nada existe" antes de qualquer gravacao: a corrida do INSERT acontece de verdade.
    // Atraso curto de proposito: a funcao roda uma vez por origem de pendencia (cerca de 18), e um
    // atraso grande estoura o tempo de 5 s da transacao do Prisma (falha de teste, nao de producao).
    const repo = app.get(PendenciasRegraRepositorio);
    const original = repo.existentesDaOrigem.bind(repo);
    const spy = jest
      .spyOn(repo, 'existentesDaOrigem')
      .mockImplementation(async (...args) => {
        const lidas = await original(...args);
        await new Promise((r) => setTimeout(r, 30));
        return lidas;
      });
    let rs: request.Response[];
    try {
      rs = await Promise.all(
        [1, 2, 3, 4, 5].map(() => ler(sAdm, '/lembretes/sugeridos')),
      );
    } finally {
      spy.mockRestore();
    }
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const linhas = await tenant.run(A, (tx) =>
      tx.pendenciaRegra.count({
        where: {
          escritorioId: A,
          chave: { startsWith: `DOC:${doc.documentoId}:` },
        },
      }),
    );
    expect(linhas).toBe(1);
  });

  it('titulo e cifrado no banco (nome nao aparece em claro)', async () => {
    const visto = await tenant.run(A, (tx) =>
      tx.pendenciaRegra.findFirst({
        where: { chave: { startsWith: `DOC:${docA}:` } },
        select: { titulo: true },
      }),
    );
    expect(visto?.titulo).toBeDefined();
    expect(visto?.titulo).not.toContain('Ana Souza');
  });

  it('resposta nao traz CPF, e-mail nem telefone', async () => {
    const r = await ler(sAdm, '/lembretes/sugeridos').expect(200);
    const texto = JSON.stringify(r.body);
    expect(texto).not.toContain(CPF_CANARIO);
    expect(texto).not.toContain(TELEFONE_CANARIO);
    expect(r.headers['cache-control']).toBe('no-store');
  });
});

describe('aceitar', () => {
  let pendenciaId: string;
  let empresaA: string;

  beforeAll(async () => {
    empresaA = await empresaEm(A);
    await cenario(sAna, A, empresaA, adminA.id, 'Bia Lima', dia(12));
    const lista = await listaDe(sAna);
    pendenciaId = lista.itens.find((p) => p.titulo.includes('Bia Lima'))!.id;
  });

  it('cria um lembrete comum, marca ACEITA e devolve o recibo', async () => {
    const r = await escrever(
      sAna,
      `/lembretes/sugeridos/${pendenciaId}/aceitar`,
    ).expect(200);
    const recibo = corpo(r) as {
      pendenciaId: string;
      estado: string;
      lembrete: { id: string; titulo: string; venceEm: string };
    };
    expect(recibo.pendenciaId).toBe(pendenciaId);
    expect(recibo.estado).toBe('ACEITA');
    expect(recibo.lembrete.titulo).toContain('Bia Lima');
    expect(recibo.lembrete.venceEm).toBe(dia(12));
    const lembretes = corpo(await ler(sAna, '/lembretes').expect(200)) as {
      itens: { id: string; titulo: string }[];
    };
    expect(lembretes.itens.map((l) => l.id)).toContain(recibo.lembrete.id);
    const aceitas = await listaDe(sAna, 'ACEITA');
    expect(aceitas.itens.find((p) => p.id === pendenciaId)?.lembreteId).toBe(
      recibo.lembrete.id,
    );
  });

  it('a pendencia aceita sai da lista padrao e nao volta', async () => {
    const padrao = await listaDe(sAna);
    expect(padrao.itens.find((p) => p.id === pendenciaId)).toBeUndefined();
    await listaDe(sAna);
    const de2 = await listaDe(sAna, 'ACEITA');
    expect(de2.itens.filter((p) => p.id === pendenciaId)).toHaveLength(1);
  });

  it('aceitar de novo = 409 com mensagem de ja decidida', async () => {
    const r = await escrever(
      sAna,
      `/lembretes/sugeridos/${pendenciaId}/aceitar`,
    ).expect(409);
    expect(corpo(r).message).toBe('pendencia ja decidida');
  });

  it('duplo clique concorrente: um 200, um 409, um lembrete so', async () => {
    empresaA = empresaA ?? (await empresaEm(A));
    await cenario(sAna, A, empresaA, adminA.id, 'Caio Duplo', dia(14));
    const alvo = (await listaDe(sAna)).itens.find((p) =>
      p.titulo.includes('Caio Duplo'),
    )!.id;
    const antes = await tenant.run(A, (tx) =>
      tx.lembrete.count({ where: { escritorioId: A } }),
    );
    const rs = await Promise.all([
      escrever(sAdm, `/lembretes/sugeridos/${alvo}/aceitar`),
      escrever(sAna, `/lembretes/sugeridos/${alvo}/aceitar`),
    ]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    const depois = await tenant.run(A, (tx) =>
      tx.lembrete.count({ where: { escritorioId: A } }),
    );
    expect(depois - antes).toBe(1);
  });

  it('falha injetada na criacao do lembrete: nada muda (pendencia segue SUGERIDA)', async () => {
    empresaA = empresaA ?? (await empresaEm(A));
    await cenario(sAna, A, empresaA, adminA.id, 'Dora Falha', dia(15));
    const alvo = (await listaDe(sAna)).itens.find((p) =>
      p.titulo.includes('Dora Falha'),
    )!.id;
    const antes = await tenant.run(A, (tx) =>
      tx.lembrete.count({ where: { escritorioId: A } }),
    );
    const spy = jest
      .spyOn(app.get(LembretesService), 'criarEm')
      .mockRejectedValueOnce(new Error('falha injetada'));
    await escrever(sAna, `/lembretes/sugeridos/${alvo}/aceitar`).expect(500);
    spy.mockRestore();
    const depois = await tenant.run(A, (tx) =>
      tx.lembrete.count({ where: { escritorioId: A } }),
    );
    expect(depois).toBe(antes);
    expect((await listaDe(sAna)).itens.find((p) => p.id === alvo)?.estado).toBe(
      'SUGERIDA',
    );
  });

  it('falha injetada na marcacao: o lembrete criado antes some (mesma transacao)', async () => {
    empresaA = empresaA ?? (await empresaEm(A));
    await cenario(sAna, A, empresaA, adminA.id, 'Eva Marcacao', dia(16));
    const alvo = (await listaDe(sAna)).itens.find((p) =>
      p.titulo.includes('Eva Marcacao'),
    )!.id;
    const antes = await tenant.run(A, (tx) =>
      tx.lembrete.count({ where: { escritorioId: A } }),
    );
    const spy = jest
      .spyOn(app.get(PendenciasRegraRepositorio), 'aceitar')
      .mockRejectedValueOnce(new Error('falha injetada'));
    await escrever(sAna, `/lembretes/sugeridos/${alvo}/aceitar`).expect(500);
    spy.mockRestore();
    const depois = await tenant.run(A, (tx) =>
      tx.lembrete.count({ where: { escritorioId: A } }),
    );
    expect(depois).toBe(antes);
    expect((await listaDe(sAna)).itens.find((p) => p.id === alvo)?.estado).toBe(
      'SUGERIDA',
    );
  });
});

describe('dispensar', () => {
  let alvo: string;

  beforeAll(async () => {
    const empresa = await empresaEm(A);
    await cenario(sAna, A, empresa, adminA.id, 'Fabio Dispensa', dia(18));
    alvo = (await listaDe(sAna)).itens.find((p) =>
      p.titulo.includes('Fabio Dispensa'),
    )!.id;
  });

  it('dispensar devolve recibo e some da lista padrao', async () => {
    const r = await escrever(
      sAna,
      `/lembretes/sugeridos/${alvo}/dispensar`,
    ).expect(200);
    expect(corpo(r).pendenciaId).toBe(alvo);
    expect(corpo(r).estado).toBe('DISPENSADA');
    expect(typeof corpo(r).decididoEm).toBe('string');
    expect(
      (await listaDe(sAna)).itens.find((p) => p.id === alvo),
    ).toBeUndefined();
  });

  it('aparece com ?estado=DISPENSADA e NAO volta a SUGERIDA ao listar de novo', async () => {
    expect(
      (await listaDe(sAna, 'DISPENSADA')).itens.find((p) => p.id === alvo),
    ).toBeDefined();
    await listaDe(sAdm);
    await listaDe(sAdm);
    expect(
      (await listaDe(sAdm)).itens.find((p) => p.id === alvo),
    ).toBeUndefined();
  });

  it('dispensar de novo = 409', async () => {
    await escrever(sAna, `/lembretes/sugeridos/${alvo}/dispensar`).expect(409);
  });
});

describe('validade renovada e vinculo desligado', () => {
  it('PATCH de validade: a antiga vira RESOLVIDA e a nova entra como SUGERIDA', async () => {
    const empresa = await empresaEm(A);
    const c = await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Gabi Renova',
      dia(5),
      'CNH_RENOVA',
    );
    await listaDe(sAdm);
    const antiga = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Gabi Renova'),
    )!;
    await alterar(
      sAna,
      `/admissoes/${c.admissaoId}/documentos/${c.documentoId}/validade`,
    )
      .send({ validade: dia(25) })
      .expect(200);
    const lista = await listaDe(sAdm);
    const nova = lista.itens.find((p) => p.titulo.includes('Gabi Renova'));
    expect(nova?.id).not.toBe(antiga.id);
    expect(nova?.venceEm).toBe(dia(25));
    const resolvidas = await listaDe(sAdm, 'RESOLVIDA');
    expect(resolvidas.itens.find((p) => p.id === antiga.id)?.estado).toBe(
      'RESOLVIDA',
    );
  });

  it('vinculo desligado: a sugestao vira RESOLVIDA', async () => {
    const empresa = await empresaEm(A);
    const c = await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Hugo Saida',
      dia(7),
      'CTPS_SAIDA',
    );
    await listaDe(sAdm);
    const sug = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Hugo Saida'),
    );
    expect(sug).toBeDefined();
    await tenant.run(A, (tx) =>
      tx.vinculo.update({
        where: { id_escritorioId: { id: c.vinculoId, escritorioId: A } },
        data: { dataDesligamento: new Date(`${dia(-1)}T00:00:00Z`) },
      }),
    );
    expect(
      (await listaDe(sAdm)).itens.find((p) => p.titulo.includes('Hugo Saida')),
    ).toBeUndefined();
    const resolvidas = await listaDe(sAdm, 'RESOLVIDA');
    expect(resolvidas.itens.find((p) => p.id === sug!.id)?.estado).toBe(
      'RESOLVIDA',
    );
  });
});

describe('modulo PESSOAS desligado', () => {
  it('sem o modulo nao ha sugestao e as SUGERIDAS antigas viram RESOLVIDA', async () => {
    const adminC = await criarUsuario(C, {
      nome: 'Adm C',
      email: `pr-adm-c-${sufixo}@escritorio.com`,
      papel: 'ADMIN',
    });
    await ligarModulos(C, adminC.id, ['PESSOAS', 'ADMISSAO']);
    const sC = await sessaoDe(adminC.email);
    const empresa = await empresaEm(C);
    await cenario(sC, C, empresa, adminC.id, 'Iris Modulo', dia(9));
    const antes = await listaDe(sC);
    const sugerida = antes.itens.find((p) => p.titulo.includes('Iris Modulo'));
    expect(sugerida).toBeDefined();
    await tenant.run(
      C,
      async (tx) => {
        await modulos.desligar(
          tx,
          { escritorioId: C, usuarioId: adminC.id },
          'ADMISSAO',
        );
        await modulos.desligar(
          tx,
          { escritorioId: C, usuarioId: adminC.id },
          'PESSOAS',
        );
      },
      { usuarioId: adminC.id },
    );
    const depois = await listaDe(sC);
    expect(depois.total).toBe(0);
    const resolvidas = await listaDe(sC, 'RESOLVIDA');
    expect(resolvidas.itens.find((p) => p.id === sugerida!.id)?.estado).toBe(
      'RESOLVIDA',
    );
  });
});

describe('isolamento entre escritorios', () => {
  let pendenciaA: string;

  beforeAll(async () => {
    const empresa = await empresaEm(A);
    await cenario(sAna, A, empresa, adminA.id, 'Joao Isolado', dia(11));
    pendenciaA = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Joao Isolado'),
    )!.id;
  });

  it('B nao ve a sugestao do A', async () => {
    const lista = await listaDe(sAdmB);
    expect(lista.itens.find((p) => p.id === pendenciaA)).toBeUndefined();
  });

  it('B aceitar a pendencia do A = 404', async () => {
    await escrever(sAdmB, `/lembretes/sugeridos/${pendenciaA}/aceitar`).expect(
      404,
    );
  });

  it('B dispensar a pendencia do A = 404', async () => {
    await escrever(
      sAdmB,
      `/lembretes/sugeridos/${pendenciaA}/dispensar`,
    ).expect(404);
  });

  it('a pendencia do A continua SUGERIDA depois das tentativas de B', async () => {
    expect(
      (await listaDe(sAdm)).itens.find((p) => p.id === pendenciaA)?.estado,
    ).toBe('SUGERIDA');
  });
});

describe('papeis e roteamento', () => {
  it('ANALISTA e ADMIN leem a lista', async () => {
    await ler(sAna, '/lembretes/sugeridos').expect(200);
    await ler(sAdm, '/lembretes/sugeridos').expect(200);
  });

  it('"sugeridos" nao cai em ":id" (lista responde 200 com itens, nao 400 de UUID)', async () => {
    const r = await ler(sAdm, '/lembretes/sugeridos').expect(200);
    expect(Array.isArray(corpo(r).itens)).toBe(true);
  });

  it('id que nao e UUID nas acoes = 400', async () => {
    await escrever(sAdm, '/lembretes/sugeridos/nao-uuid/aceitar').expect(400);
    await escrever(sAdm, '/lembretes/sugeridos/nao-uuid/dispensar').expect(400);
  });

  it('estado invalido na consulta = 400', async () => {
    await ler(sAdm, '/lembretes/sugeridos?estado=FANTASMA').expect(400);
  });

  it('sem sessao = 401', async () => {
    await request(app.getHttpServer()).get('/lembretes/sugeridos').expect(401);
  });
});

const apagar = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .delete(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

describe('reabrir: RESOLVIDA volta quando a chave reaparece', () => {
  const desligar = (nomes: ('PESSOAS' | 'ADMISSAO')[]) =>
    tenant.run(
      A,
      async (tx) => {
        for (const nome of nomes) {
          await modulos.desligar(
            tx,
            { escritorioId: A, usuarioId: adminA.id },
            nome,
          );
        }
      },
      { usuarioId: adminA.id },
    );

  it('desligar e religar o modulo reabre a mesma pendencia (mesmo id)', async () => {
    const empresa = await empresaEm(A);
    await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Reabre Modulo',
      dia(4),
      'CNH_MOD',
    );
    const antes = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Reabre Modulo'),
    )!;
    await desligar(['ADMISSAO', 'PESSOAS']);
    expect(
      (await listaDe(sAdm)).itens.find((p) => p.id === antes.id),
    ).toBeUndefined();
    expect(
      (await listaDe(sAdm, 'RESOLVIDA')).itens.find((p) => p.id === antes.id)
        ?.estado,
    ).toBe('RESOLVIDA');
    await ligarModulos(A, adminA.id, ['PESSOAS', 'ADMISSAO']);
    const depois = (await listaDe(sAdm)).itens.find((p) => p.id === antes.id);
    expect(depois?.estado).toBe('SUGERIDA');
    expect(depois?.resolvidoEm).toBeNull();
    expect(
      (await listaDe(sAdm, 'RESOLVIDA')).itens.find((p) => p.id === antes.id),
    ).toBeUndefined();
  });

  it('validade A -> B -> A: a pendencia da validade A volta com o mesmo id', async () => {
    const empresa = await empresaEm(A);
    const c = await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Vai Volta',
      dia(5),
      'CNH_VAIVEM',
    );
    const primeira = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Vai Volta'),
    )!;
    const url = `/admissoes/${c.admissaoId}/documentos/${c.documentoId}/validade`;
    await alterar(sAna, url)
      .send({ validade: dia(25) })
      .expect(200);
    expect(
      (await listaDe(sAdm, 'RESOLVIDA')).itens.find((p) => p.id === primeira.id)
        ?.estado,
    ).toBe('RESOLVIDA');
    await alterar(sAna, url)
      .send({ validade: dia(5) })
      .expect(200);
    const volta = (await listaDe(sAdm)).itens.filter((p) =>
      p.titulo.includes('Vai Volta'),
    );
    expect(volta.map((p) => [p.id, p.estado])).toContainEqual([
      primeira.id,
      'SUGERIDA',
    ]);
    expect(volta.filter((p) => p.estado === 'SUGERIDA')).toHaveLength(1);
  });

  it('ACEITA e DISPENSADA nao reabrem apos desligar e religar o modulo', async () => {
    const empresa = await empresaEm(A);
    await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Fixa Aceita',
      dia(6),
      'CNH_FIXA',
    );
    await cenario(
      sAna,
      A,
      empresa,
      adminA.id,
      'Fixa Dispensa',
      dia(6),
      'CNH_FIXD',
    );
    const aceita = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Fixa Aceita'),
    )!;
    const dispensada = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes('Fixa Dispensa'),
    )!;
    await escrever(sAdm, `/lembretes/sugeridos/${aceita.id}/aceitar`).expect(
      200,
    );
    await escrever(
      sAdm,
      `/lembretes/sugeridos/${dispensada.id}/dispensar`,
    ).expect(200);
    await desligar(['ADMISSAO', 'PESSOAS']);
    await ligarModulos(A, adminA.id, ['PESSOAS', 'ADMISSAO']);
    const nomes = (await listaDe(sAdm)).itens.map((p) => p.id);
    expect(nomes).not.toContain(aceita.id);
    expect(nomes).not.toContain(dispensada.id);
    expect(
      (await listaDe(sAdm, 'ACEITA')).itens.find((p) => p.id === aceita.id)
        ?.estado,
    ).toBe('ACEITA');
    expect(
      (await listaDe(sAdm, 'DISPENSADA')).itens.find(
        (p) => p.id === dispensada.id,
      )?.estado,
    ).toBe('DISPENSADA');
  });
});

describe('rodada 2: cache, auditoria, linhas ilegiveis e historico', () => {
  let empresa: string;

  async function sugeridaNova(nome: string): Promise<Pendencia> {
    await cenario(sAna, A, empresa, adminA.id, nome, dia(6));
    const achou = (await listaDe(sAdm)).itens.find((p) =>
      p.titulo.includes(nome),
    );
    if (!achou) throw new Error('sugestao nao apareceu: ' + nome);
    return achou;
  }

  beforeAll(async () => {
    empresa = await empresaEm(A);
  });

  it('GET e POST de decisao respondem Cache-Control no-store', async () => {
    const pa = await sugeridaNova('Cache Um');
    const pd = await sugeridaNova('Cache Dois');
    const lista = await ler(sAdm, '/lembretes/sugeridos').expect(200);
    expect(lista.headers['cache-control']).toBe('no-store');
    const aceite = await escrever(
      sAdm,
      `/lembretes/sugeridos/${pa.id}/aceitar`,
    ).expect(200);
    expect(aceite.headers['cache-control']).toBe('no-store');
    const dispensa = await escrever(
      sAdm,
      `/lembretes/sugeridos/${pd.id}/dispensar`,
    ).expect(200);
    expect(dispensa.headers['cache-control']).toBe('no-store');
  });

  it('aceitar grava duas linhas de auditoria (CRIOU Lembrete, ALTEROU PendenciaRegra) sem nome nem CPF', async () => {
    const p = await sugeridaNova('Auditoria Lia');
    const recibo = corpo(
      await escrever(sAdm, `/lembretes/sugeridos/${p.id}/aceitar`).expect(200),
    );
    const lembreteId = (recibo.lembrete as Corpo).id as string;
    const trilha = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: {
            escritorioId: A,
            alvo: { in: [`Lembrete:${lembreteId}`, `PendenciaRegra:${p.id}`] },
          },
          orderBy: [{ em: 'asc' }, { id: 'asc' }],
          select: { acao: true, alvo: true, usuarioId: true },
        }),
      A,
    );
    expect(trilha.map((t) => [t.acao, t.alvo])).toEqual([
      ['CRIOU', `Lembrete:${lembreteId}`],
      ['ALTEROU', `PendenciaRegra:${p.id}`],
    ]);
    expect(trilha.every((t) => t.usuarioId === adminA.id)).toBe(true);
    const texto = JSON.stringify(trilha);
    expect(texto).not.toContain('Auditoria Lia');
    expect(texto).not.toContain(CPF_CANARIO);
  });

  it('dispensar grava uma linha ALTEROU PendenciaRegra', async () => {
    const p = await sugeridaNova('Auditoria Bento');
    await escrever(sAdm, `/lembretes/sugeridos/${p.id}/dispensar`).expect(200);
    const trilha = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: { escritorioId: A, alvo: `PendenciaRegra:${p.id}` },
          select: { acao: true, alvo: true },
        }),
      A,
    );
    expect(trilha.map((t) => [t.acao, t.alvo])).toEqual([
      ['ALTEROU', `PendenciaRegra:${p.id}`],
    ]);
  });

  it('300 linhas historicas (DISPENSADA, ACEITA, RESOLVIDA) nao entram na consulta de existentes', async () => {
    const antes = (await listaDe(sAdm)).total;
    const repo = app.get(PendenciasRegraRepositorio);
    const cripto = app.get(CriptografiaService);
    const p = await sugeridaNova('Historico Base');
    const lembrete = await escrever(
      sAdm,
      `/lembretes/sugeridos/${p.id}/aceitar`,
    ).expect(200);
    const lembreteId = (corpo(lembrete).lembrete as Corpo).id as string;
    const historicos = Array.from({ length: 300 }, (_, i) => {
      const id = randomUUID();
      const estado = (['DISPENSADA', 'ACEITA', 'RESOLVIDA'] as const)[i % 3];
      return {
        id,
        escritorioId: A,
        origem: 'DOCUMENTO_VENCENDO' as const,
        chave: `HIST-${i}`,
        titulo: cripto.cifrar(A, 'historico', aadDaPendencia(id, A)),
        venceEm: new Date('2026-03-01T00:00:00Z'),
        estado,
        lembreteId: estado === 'ACEITA' ? lembreteId : null,
        decididoPorId: estado === 'RESOLVIDA' ? null : adminA.id,
        decididoEm:
          estado === 'RESOLVIDA' ? null : new Date('2026-03-02T00:00:00Z'),
        resolvidoEm:
          estado === 'RESOLVIDA' ? new Date('2026-03-03T00:00:00Z') : null,
      };
    });
    await comoOwner(
      (tx) => tx.pendenciaRegra.createMany({ data: historicos }),
      A,
    );
    const spy = jest.spyOn(repo, 'existentesDaOrigem');

    const depois = await listaDe(sAdm);

    expect(depois.total).toBe(antes);
    const retornos = await Promise.all(
      spy.mock.results.map(
        (r) =>
          r.value as Promise<{ id: string; chave: string; estado: string }[]>,
      ),
    );
    const ids = new Set<string>(historicos.map((h) => h.id));
    for (const lista of retornos) {
      expect(lista.some((l) => ids.has(l.id))).toBe(false);
      expect(
        lista.every(
          (l) => l.estado === 'SUGERIDA' || l.chave.startsWith('DOC:'),
        ),
      ).toBe(true);
    }
    spy.mockRestore();
  });

  it('DELETE de lembrete ligado a pendencia ACEITA = 409 com mensagem; lembrete e pendencia intactos', async () => {
    const p = await sugeridaNova('Apagar Lembrete');
    const aceite = corpo(
      await escrever(sAdm, `/lembretes/sugeridos/${p.id}/aceitar`).expect(200),
    );
    const lembreteId = (aceite.lembrete as Corpo).id as string;
    const r = await apagar(sAdm, `/lembretes/${lembreteId}`);
    expect(r.status).toBe(409);
    expect(corpo(r).message).toBe(
      'lembrete veio de uma sugestao: conclua em vez de apagar',
    );
    const lembrete = await comoOwner(
      (tx) =>
        tx.lembrete.findUnique({
          where: { id_escritorioId: { id: lembreteId, escritorioId: A } },
          select: { id: true },
        }),
      A,
    );
    expect(lembrete).not.toBeNull();
    const pendencia = await comoOwner(
      (tx) =>
        tx.pendenciaRegra.findUnique({
          where: { id: p.id },
          select: { estado: true, lembreteId: true },
        }),
      A,
    );
    expect(pendencia).toEqual({ estado: 'ACEITA', lembreteId });
  });

  it('DELETE de lembrete comum (sem pendencia) continua apagando', async () => {
    const criado = corpo(
      await escrever(sAdm, '/lembretes')
        .send({ titulo: 'Lembrete comum', venceEm: dia(3) })
        .expect(201),
    );
    const id = criado.id as string;
    await apagar(sAdm, `/lembretes/${id}`).expect(204);
    const restou = await comoOwner(
      (tx) =>
        tx.lembrete.findUnique({
          where: { id_escritorioId: { id, escritorioId: A } },
          select: { id: true },
        }),
      A,
    );
    expect(restou).toBeNull();
  });

  it('linha ilegivel (titulo sem cifra valida) nao derruba a lista: sai da lista e conta em ilegiveis', async () => {
    const p = await sugeridaNova('Ilegivel Ze');
    await comoOwner(
      (tx) =>
        tx.pendenciaRegra.update({
          where: { id: p.id },
          data: { titulo: 'lixo-sem-cifra' },
        }),
      A,
    );
    const r = corpo(await ler(sAdm, '/lembretes/sugeridos').expect(200));
    expect((r.itens as Pendencia[]).map((i) => i.id)).not.toContain(p.id);
    expect(r.ilegiveis).toBe(1);
  });
});
