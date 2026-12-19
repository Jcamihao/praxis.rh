import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo, somarDias } from '../src/comum/datas';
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

// Checklist de admissao persistido (plano fase 1, task 6): GET sincroniza admissoes
// COMPLETA/EXPORTADA sem checklist (instancia o template com o parametro da empresa), o passo
// conclui e reabre auditado, e o vencimento deriva da data-alvo (nunca de coluna). Admissoes
// entram direto no banco: o DP nao depende do modulo ADMISSAO (nem de FOLHA).
type Sessao = { cookie: string; csrf: string };
type Passo = {
  codigo: string;
  titulo: string;
  alvoEm: string;
  papel: string;
  feitoEm: string | null;
  vencido: boolean;
};
type ChecklistItem = {
  id: string;
  evento: string;
  eventoId: string;
  passos: Passo[];
};

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorioA: string;
let escritorioB: string;
let escritorios: string[];
let adminA: Sessao;
let adminB: Sessao;
let analistaA: Sessao;
let analistaAUsuarioId: string;
let adminBUsuarioId: string;
let usuarioA: string;
let empresaA: string;
// Datas relativas a hoje: fixture com data fixa vence com o passar do tempo.
const COMPLETA_EM = somarDias(hojeEmSaoPaulo(), -5);
let admissaoCompleta: string;
let admissaoExportada: string;
let admissaoCancelada: string;
let admissaoParametrizada: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'get' | 'patch',
  url: string,
  sessao: Sessao,
  corpo?: object,
) {
  const chamada = request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
  if (metodo === 'patch') {
    return chamada.set('x-csrf-token', sessao.csrf).send(corpo ?? {});
  }
  return chamada;
}

function mensagem(res: request.Response): string {
  const message = (res.body as { message?: string | string[] }).message ?? '';
  return Array.isArray(message) ? message.join('; ') : message;
}

async function listar(
  sessao: Sessao,
  evento = 'ADMISSAO',
): Promise<ChecklistItem[]> {
  const res = await enviar(
    'get',
    `/dp/checklists${evento ? `?evento=${evento}` : ''}`,
    sessao,
  ).expect(200);
  return (res.body as { itens: ChecklistItem[] }).itens;
}

function doEvento(
  itens: ChecklistItem[],
  eventoId: string,
): ChecklistItem | undefined {
  return itens.find((i) => i.eventoId === eventoId);
}

async function criarAdmissao(
  nome: string,
  status: 'COMPLETA' | 'EXPORTADA' | 'CANCELADA',
  completaEm: string | null,
): Promise<string> {
  const id = randomUUID();
  await tenant.run(
    escritorioA,
    async (tx) => {
      const pessoa = await tx.pessoa.create({
        data: { escritorioId: escritorioA, nome },
      });
      await tx.admissao.create({
        data: {
          id,
          escritorioId: escritorioA,
          empresaClienteId: empresaA,
          pessoaId: pessoa.id,
          cargo: 'Operador',
          dataInicio: new Date('2026-12-01T00:00:00Z'),
          status,
          completaEm: completaEm ? new Date(`${completaEm}T12:00:00Z`) : null,
          criadoPorId: usuarioA,
        },
      });
    },
    { usuarioId: usuarioA },
  );
  return id;
}

async function acoes(alvo: string): Promise<string[]> {
  return tenant.run(escritorioA, (tx) =>
    tx.auditoria
      .findMany({ where: { alvo }, orderBy: { em: 'asc' } })
      .then((linhas) => linhas.map((l) => l.acao)),
  );
}

beforeAll(async () => {
  const emailA = `dp-ck-a-${randomUUID()}@teste.com`;
  const emailB = `dp-ck-b-${randomUUID()}@teste.com`;
  const emailAnalista = `dp-ck-an-${randomUUID()}@teste.com`;
  const a = await criarEscritorio('DP-CK A');
  const b = await criarEscritorio('DP-CK B');
  escritorios = [a, b];
  escritorioA = a;
  escritorioB = b;
  usuarioA = (
    await criarUsuario(a, { nome: 'Adm A', email: emailA, papel: 'ADMIN' })
  ).id;
  const usuarioB = (
    await criarUsuario(b, { nome: 'Adm B', email: emailB, papel: 'ADMIN' })
  ).id;
  analistaAUsuarioId = (
    await criarUsuario(a, {
      nome: 'Ana Analista',
      email: emailAnalista,
      papel: 'ANALISTA',
    })
  ).id;
  adminBUsuarioId = usuarioB;
  await tenant.run(
    a,
    async (tx) => {
      const ator = { escritorioId: a, usuarioId: usuarioA };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'DP');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: a,
          nome: 'Empresa DP-CK',
          cnpj: '11222333000265',
        },
      });
      empresaA = empresa.id;
    },
    { usuarioId: usuarioA },
  );
  await tenant.run(
    b,
    async (tx) => {
      const ator = { escritorioId: b, usuarioId: usuarioB };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'DP');
    },
    { usuarioId: usuarioB },
  );
  // Parametro da empresa ANTES do primeiro sync: desliga BENEFICIOS e empurra o contrato para
  // T+10. Linha criada como dono (a app nao tem INSERT nessa tabela: decisao do plano).
  await comoOwner(
    (tx) =>
      tx.checklistParametro.create({
        data: {
          id: randomUUID(),
          escritorioId: escritorioA,
          empresaClienteId: empresaA,
          templateCodigo: 'ADMISSAO',
          desativados: ['BENEFICIOS'],
          offsetsDias: { CONTRATO_ASSINADO: 10 },
        },
      }),
    escritorioA,
  );
  admissaoCompleta = await criarAdmissao(
    'Ana Completa',
    'COMPLETA',
    COMPLETA_EM,
  );
  admissaoExportada = await criarAdmissao(
    'Beto Exportado',
    'EXPORTADA',
    somarDias(COMPLETA_EM, 1),
  );
  admissaoCancelada = await criarAdmissao('Cira Cancelada', 'CANCELADA', null);
  admissaoParametrizada = admissaoCompleta;
  app = await criarApp();
  adminA = await entrar(emailA);
  adminB = await entrar(emailB);
  analistaA = await entrar(emailAnalista);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('sync-on-demand do checklist de admissao', () => {
  it('admissao COMPLETA vira checklist de 4 passos (parametro desligou BENEFICIOS) com alvo = completaEm + offset', async () => {
    const itens = await listar(adminA);
    const checklist = doEvento(itens, admissaoParametrizada);
    expect(checklist).toBeDefined();
    expect(checklist?.evento).toBe('ADMISSAO');
    expect(checklist?.passos.map((p) => [p.codigo, p.alvoEm])).toEqual([
      ['ASO_ADMISSIONAL', COMPLETA_EM],
      ['COMUNICACAO_GESTOR', COMPLETA_EM],
      ['CADASTRO_CBO_SINDICATO', somarDias(COMPLETA_EM, 3)],
      ['CONTRATO_ASSINADO', somarDias(COMPLETA_EM, 10)],
    ]);
    expect(checklist?.passos.every((p) => p.feitoEm === null)).toBe(true);
    // EXPORTADA tambem instancia; CANCELADA nunca.
    expect(doEvento(itens, admissaoExportada)).toBeDefined();
    expect(doEvento(itens, admissaoCancelada)).toBeUndefined();
  });

  it('listar duas vezes nao duplica', async () => {
    const uma = await listar(adminA);
    const duas = await listar(adminA);
    expect(duas.length).toBe(uma.length);
    const ids = duas.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('passo com alvo no passado vem vencido; com alvo no futuro nao', async () => {
    const itens = await listar(adminA);
    const checklist = doEvento(itens, admissaoParametrizada);
    const todos = checklist?.passos ?? [];
    expect(todos.length).toBe(4);
    // A admissao foi completada ha 5 dias: T+0 e T+3 ja passaram e T+10 do contrato ainda nao,
    // so os passos de alvo passado vem vencidos.
    expect(todos.map((p) => [p.codigo, p.vencido]).sort()).toEqual([
      ['ASO_ADMISSIONAL', true],
      ['CADASTRO_CBO_SINDICATO', true],
      ['COMUNICACAO_GESTOR', true],
      ['CONTRATO_ASSINADO', false],
    ]);
    const amanha = await criarAdmissao(
      'Dina Frente',
      'COMPLETA',
      // alvo T+10 do contrato fica no futuro relativo a hoje
      '2099-01-01',
    );
    const depois = await listar(adminA);
    const futuro = doEvento(depois, amanha);
    expect(futuro?.passos.some((p) => !p.vencido)).toBe(true);
    expect(futuro?.passos.some((p) => p.vencido)).toBe(false);
  });

  it('evento invalido: 400', async () => {
    const res = await enviar(
      'get',
      '/dp/checklists?evento=FERIAS',
      adminA,
    ).expect(400);
    expect(mensagem(res)).toBe('evento invalido');
  });
});

describe('conclusao de passo', () => {
  let checklistId: string;

  beforeAll(async () => {
    const itens = await listar(adminA);
    checklistId = doEvento(itens, admissaoParametrizada)!.id;
  });

  it('concluir marca feitoEm e audita CONCLUIU; repetir devolve 409', async () => {
    const res = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: true },
    ).expect(200);
    const passo = res.body as Passo;
    expect(passo.codigo).toBe('ASO_ADMISSIONAL');
    expect(passo.feitoEm).toBeTruthy();
    expect(passo.vencido).toBe(false);
    const repetido = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: true },
    ).expect(409);
    expect(mensagem(repetido)).toBe('passo ja concluido');
    const passos =
      (await listar(adminA)).find((c) => c.id === checklistId)?.passos ?? [];
    expect(
      passos.find((p) => p.codigo === 'ASO_ADMISSIONAL')?.feitoEm,
    ).toBeTruthy();
    const trilha = await tenant.run(escritorioA, (tx) =>
      tx.checklistPasso.findFirstOrThrow({
        where: { checklistId, codigo: 'ASO_ADMISSIONAL' },
        select: { id: true, feitoPorId: true },
      }),
    );
    expect(trilha.feitoPorId).toBe(usuarioA);
    expect(await acoes(`ChecklistPasso:${trilha.id}`)).toEqual(['CONCLUIU']);
  });

  it('reabrir limpa a conclusao e audita REABRIU; reabrir o que nao esta feito e 409', async () => {
    const res = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: false },
    ).expect(200);
    expect((res.body as Passo).feitoEm).toBeNull();
    expect((res.body as Passo).vencido).toBe(true);
    const nada = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: false },
    ).expect(409);
    expect(mensagem(nada)).toBe('passo nao esta concluido');
    const trilha = await tenant.run(escritorioA, (tx) =>
      tx.checklistPasso.findFirstOrThrow({
        where: { checklistId, codigo: 'ASO_ADMISSIONAL' },
        select: { id: true },
      }),
    );
    expect(await acoes(`ChecklistPasso:${trilha.id}`)).toEqual([
      'CONCLUIU',
      'REABRIU',
    ]);
  });

  it('passo inexistente: 404; id malformado: 400; feito fora do boolean: 400', async () => {
    const sumido = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/PASSO_INVENTADO`,
      adminA,
      { feito: true },
    ).expect(404);
    expect(mensagem(sumido)).toBe('passo nao encontrado');
    await enviar(
      'patch',
      `/dp/checklists/nao-e-uuid/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: true },
    ).expect(400);
    const corpo = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/ASO_ADMISSIONAL`,
      adminA,
      { feito: 'sim' },
    ).expect(400);
    expect(mensagem(corpo)).toContain('feito invalido');
  });

  it('checklist de outro escritorio nao aparece e o passo la e 404', async () => {
    const itensB = await listar(adminB);
    expect(itensB).toHaveLength(0);
    const cruzado = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/CONTRATO_ASSINADO`,
      adminB,
      { feito: true },
    ).expect(404);
    expect(mensagem(cruzado)).toBe('passo nao encontrado');
  });

  it('sem o modulo DP: 403 (escritorio B desliga e a rota fecha)', async () => {
    await tenant.run(
      escritorioB,
      async (tx) => {
        await modulos.desligar(
          tx,
          { escritorioId: escritorioB, usuarioId: adminBUsuarioId },
          'DP',
        );
      },
      { usuarioId: adminBUsuarioId },
    );
    await enviar('get', '/dp/checklists', adminB).expect(403);
  });
});

describe('papel do passo: ADMIN no passo de ADMIN, ANALISTA no de ANALISTA', () => {
  let checklistId: string;

  beforeAll(async () => {
    const itens = await listar(adminA);
    checklistId = doEvento(itens, admissaoParametrizada)!.id;
  });

  it('ANALISTA nao conclui passo de ADMIN: 403, nada gravado, sem auditoria', async () => {
    const res = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/CONTRATO_ASSINADO`,
      analistaA,
      { feito: true },
    ).expect(403);
    expect(mensagem(res)).toBe('papel sem permissao para este passo');
    const passo = await tenant.run(escritorioA, (tx) =>
      tx.checklistPasso.findFirstOrThrow({
        where: { checklistId, codigo: 'CONTRATO_ASSINADO' },
        select: { id: true, feitoEm: true },
      }),
    );
    expect(passo.feitoEm).toBeNull();
    expect(await acoes(`ChecklistPasso:${passo.id}`)).toEqual([]);
  });

  it('ADMIN conclui passo de ADMIN: 200', async () => {
    const res = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/CONTRATO_ASSINADO`,
      adminA,
      { feito: true },
    ).expect(200);
    expect((res.body as Passo).feitoEm).toBeTruthy();
  });

  it('ANALISTA nao reabre passo de ADMIN: 403, conclusao e trilha seguem', async () => {
    const res = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/CONTRATO_ASSINADO`,
      analistaA,
      { feito: false },
    ).expect(403);
    expect(mensagem(res)).toBe('papel sem permissao para este passo');
    const passo = await tenant.run(escritorioA, (tx) =>
      tx.checklistPasso.findFirstOrThrow({
        where: { checklistId, codigo: 'CONTRATO_ASSINADO' },
        select: { id: true, feitoEm: true },
      }),
    );
    expect(passo.feitoEm).not.toBeNull();
    expect(await acoes(`ChecklistPasso:${passo.id}`)).toEqual(['CONCLUIU']);
  });

  it('ANALISTA conclui passo de ANALISTA: 200, quem marcou e o analista', async () => {
    const res = await enviar(
      'patch',
      `/dp/checklists/${checklistId}/passos/CADASTRO_CBO_SINDICATO`,
      analistaA,
      { feito: true },
    ).expect(200);
    expect((res.body as Passo).feitoEm).toBeTruthy();
    const passo = await tenant.run(escritorioA, (tx) =>
      tx.checklistPasso.findFirstOrThrow({
        where: { checklistId, codigo: 'CADASTRO_CBO_SINDICATO' },
        select: { feitoPorId: true },
      }),
    );
    expect(passo.feitoPorId).toBe(analistaAUsuarioId);
  });
});

describe('sync concorrente do checklist de admissao', () => {
  it('rajada de GETs com admissao recem-completa: todos 200 e um checklist so (sem 25P02)', async () => {
    const admissaoId = await criarAdmissao(
      'Eva Rajada',
      'COMPLETA',
      somarDias(COMPLETA_EM, -2),
    );
    const respostas = await Promise.all(
      Array.from({ length: 6 }, () => enviar('get', '/dp/checklists', adminA)),
    );
    expect(respostas.map((r) => r.status)).toEqual([
      200, 200, 200, 200, 200, 200,
    ]);
    const total = await tenant.run(escritorioA, (tx) =>
      tx.checklist.count({
        where: { escritorioId: escritorioA, admissaoId, evento: 'ADMISSAO' },
      }),
    );
    expect(total).toBe(1);
  });
});
