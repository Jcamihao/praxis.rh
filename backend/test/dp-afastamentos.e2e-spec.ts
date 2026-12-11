import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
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
import type { AfastamentoDto } from '../src/dp/afastamentos.service';

// Afastamento como objeto do DP (plano fase 1, task 3): especie cifrada no banco, prazo
// vigente da tabela (golden do MOS), nao-concomitancia travada com lock, prorrogacao deriva
// `fim` e audita as duas linhas, e o caminho "retorno com nova doenca" deriva do afastamento
// seguinte de mesma especie. Relogio de sistema: datas escolhidas para nao depender do dia.
type Sessao = { cookie: string; csrf: string };

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorioA: string;
let escritorios: string[];
let adminA: Sessao;
let adminB: Sessao;
let semDp: Sessao;
let vinculoA1: string;
let vinculoA2: string;
let vinculoA3: string;
let afastAberto: string;
let afastFechado: string;
let usuarioA: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'get' | 'post' | 'patch',
  url: string,
  sessao: Sessao,
  corpo?: object,
) {
  const chamada = request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
  if (metodo !== 'get') {
    return chamada.set('x-csrf-token', sessao.csrf).send(corpo ?? {});
  }
  return chamada;
}

function mensagem(res: request.Response): string {
  const message = (res.body as { message?: string | string[] }).message ?? '';
  return Array.isArray(message) ? message.join('; ') : message;
}

function corpo<T>(res: request.Response): T {
  return res.body as T;
}

async function acoes(alvo: string): Promise<string[]> {
  return tenant.run(escritorioA, (tx) =>
    tx.auditoria
      .findMany({ where: { alvo }, orderBy: { em: 'asc' } })
      .then((linhas) => linhas.map((l) => l.acao)),
  );
}

beforeAll(async () => {
  const emailA = `dp-af-a-${randomUUID()}@teste.com`;
  const emailB = `dp-af-b-${randomUUID()}@teste.com`;
  const emailC = `dp-af-c-${randomUUID()}@teste.com`;
  const a = await criarEscritorio('DP-AF A');
  const b = await criarEscritorio('DP-AF B');
  const c = await criarEscritorio('DP-AF sem DP');
  escritorios = [a, b, c];
  escritorioA = a;
  const atorA = {
    escritorioId: a,
    usuarioId: (
      await criarUsuario(a, { nome: 'Adm A', email: emailA, papel: 'ADMIN' })
    ).id,
  };
  usuarioA = atorA.usuarioId;
  const usuarioB = (
    await criarUsuario(b, { nome: 'Adm B', email: emailB, papel: 'ADMIN' })
  ).id;
  const usuarioC = (
    await criarUsuario(c, { nome: 'Adm C', email: emailC, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    a,
    async (tx) => {
      await modulos.ligar(tx, atorA, 'PESSOAS');
      await modulos.ligar(tx, atorA, 'DP');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: a,
          nome: 'Empresa DP-AF',
          cnpj: '11222333000247',
        },
      });
      for (const [n, cargo] of [
        ['Um', 'Auxiliar'],
        ['Dois', 'Motorista'],
        ['Tres', 'Estoquista'],
      ] as const) {
        const pessoa = await tx.pessoa.create({
          data: { escritorioId: a, nome: `Trabalhador ${n}` },
        });
        const vinculo = await tx.vinculo.create({
          data: {
            escritorioId: a,
            empresaClienteId: empresa.id,
            pessoaId: pessoa.id,
            cargo,
            dataAdmissao: new Date('2025-01-02T00:00:00Z'),
            criadoPorId: atorA.usuarioId,
          },
        });
        if (n === 'Um') vinculoA1 = vinculo.id;
        else if (n === 'Dois') vinculoA2 = vinculo.id;
        else vinculoA3 = vinculo.id;
      }
    },
    { usuarioId: atorA.usuarioId },
  );
  await tenant.run(
    b,
    async (tx) => {
      const atorB = { escritorioId: b, usuarioId: usuarioB };
      await modulos.ligar(tx, atorB, 'PESSOAS');
      await modulos.ligar(tx, atorB, 'DP');
    },
    { usuarioId: usuarioB },
  );
  await tenant.run(
    c,
    async (tx) => {
      await modulos.ligar(
        tx,
        { escritorioId: c, usuarioId: usuarioC },
        'PESSOAS',
      );
    },
    { usuarioId: usuarioC },
  );
  app = await criarApp();
  adminA = await entrar(emailA);
  adminB = await entrar(emailB);
  semDp = await entrar(emailC);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('cria afastamento aberto e devolve o prazo da tabela (concessao acima de 15)', async () => {
  const res = await enviar('post', '/dp/afastamentos', adminA, {
    vinculoId: vinculoA1,
    especie: 'AUXILIO_DOENCA',
    inicio: '2026-03-05',
    observacao: 'Seguimento do tratamento informado pela clinica.',
  }).expect(201);
  const dto = corpo<AfastamentoDto>(res);
  afastAberto = dto.id;
  expect(dto).toMatchObject({
    vinculoId: vinculoA1,
    especie: 'AUXILIO_DOENCA',
    inicio: '2026-03-05',
    fim: null,
    observacao: 'Seguimento do tratamento informado pela clinica.',
  });
  expect(dto.prazo).toEqual({
    codigo: 'CONCESSAO_MAIOR_15',
    descricao: 'Concessao acima de 15 dias: ate o dia 16 da ocorrencia',
    venceEm: '2026-03-20',
  });
  expect(await acoes(`Afastamento:${dto.id}`)).toEqual(['CRIOU']);
});

it('a especie no banco esta cifrada (raw nao ve o texto)', async () => {
  const [linha] = await tenant.run(
    escritorioA,
    (tx) =>
      tx.$queryRaw<{ cifrada: string }[]>`
      SELECT "especieCifrada" AS cifrada FROM "Afastamento" WHERE id = ${afastAberto}`,
  );
  expect(linha.cifrada).not.toContain('AUXILIO');
  expect(linha.cifrada.length).toBeGreaterThan(20);
});

it('dois crias simultaneos no mesmo vinculo: um cria, o outro 409', async () => {
  // corpos identicos: quem vencer a trava deixa a linha 08-01..08-31, e os testes de
  // lista/prazo de baixo dependem desse intervalo estar gravado.
  const dois = await Promise.all([
    enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoA3,
      especie: 'MATERNIDADE',
      inicio: '2026-08-01',
      fim: '2026-08-31',
    }),
    enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoA3,
      especie: 'MATERNIDADE',
      inicio: '2026-08-01',
      fim: '2026-08-31',
    }),
  ]);
  expect(dois.map((r) => r.status).sort()).toEqual([201, 409]);
  const rejeitado = dois.find((r) => r.status === 409);
  expect(mensagem(rejeitado ?? ({} as request.Response))).toBe(
    'afastamento em andamento',
  );
  const total = await tenant.run(escritorioA, (tx) =>
    tx.afastamento.count({ where: { vinculoId: vinculoA3 } }),
  );
  expect(total).toBe(1);
});

it('observacao com conteudo clinico e especie invalida: 400', async () => {
  await enviar('post', '/dp/afastamentos', adminA, {
    vinculoId: vinculoA1,
    especie: 'AUXILIO_DOENCA',
    inicio: '2026-09-01',
    observacao: 'CID 10 e laudo do medico do trabalho',
  }).expect(400);
  const especie = await enviar('post', '/dp/afastamentos', adminA, {
    vinculoId: vinculoA1,
    especie: 'B31',
    inicio: '2026-09-01',
  }).expect(400);
  expect(mensagem(especie)).toBe('especie invalida');
  await enviar('post', '/dp/afastamentos', adminA, {
    vinculoId: vinculoA1,
    especie: 'OUTRA',
    inicio: '2026-09-01',
    fim: '2026-08-01',
  }).expect(400);
});

it('vinculo de outro escritorio: 404; sem o modulo DP: 403', async () => {
  const cruzado = await enviar('post', '/dp/afastamentos', adminB, {
    vinculoId: vinculoA1,
    especie: 'OUTRA',
    inicio: '2026-09-01',
  }).expect(404);
  expect(mensagem(cruzado)).toBe('vinculo nao encontrado');
  const semModulo = await enviar('post', '/dp/afastamentos', semDp, {
    vinculoId: vinculoA1,
    especie: 'OUTRA',
    inicio: '2026-09-01',
  }).expect(403);
  expect(mensagem(semModulo)).toBe('Modulo nao contratado');
});

it('lista por estado e audita a leitura; estado invalido 400', async () => {
  const abertos = corpo<{ itens: AfastamentoDto[]; ilegiveis: number }>(
    await enviar('get', '/dp/afastamentos?estado=aberto', adminA).expect(200),
  );
  expect(abertos.itens.map((i) => i.id)).toEqual([afastAberto]);
  expect(abertos.ilegiveis).toBe(0);
  const fechados = corpo<{ itens: AfastamentoDto[] }>(
    await enviar('get', '/dp/afastamentos?estado=fechado', adminA).expect(200),
  );
  expect(fechados.itens).toHaveLength(1);
  afastFechado = fechados.itens[0].id;
  expect(await acoes('Afastamento')).toContain('LEU');
  await enviar('get', '/dp/afastamentos?estado=tudo', adminA).expect(400);
});

it('fechado mostra o fim de afastamento no prazo e aceita prorrogacao', async () => {
  const prazo = corpo<AfastamentoDto>(
    await enviar(
      'get',
      `/dp/afastamentos/${afastFechado}/prazo`,
      adminA,
    ).expect(200),
  );
  expect(prazo.inicio).toBe('2026-08-01');
  expect(prazo.prazo).toMatchObject({
    codigo: 'FIM_AFASTAMENTO',
    venceEm: '2026-09-15',
  });
  const prorr = corpo<AfastamentoDto>(
    await enviar(
      'post',
      `/dp/afastamentos/${afastFechado}/prorrogacoes`,
      adminA,
      { inicio: '2026-08-31', fim: '2026-09-20' },
    ).expect(201),
  );
  expect(prorr.fim).toBe('2026-09-20');
  expect(prorr.prazo).toMatchObject({
    codigo: 'FIM_AFASTAMENTO',
    venceEm: '2026-10-15',
  });
  expect(await acoes('AfastamentoProrrogacao')).toContain('CRIOU');
  expect(await acoes(`Afastamento:${afastFechado}`)).toEqual(
    expect.arrayContaining(['CRIOU', 'ALTEROU']),
  );
  const atrasada = await enviar(
    'post',
    `/dp/afastamentos/${afastFechado}/prorrogacoes`,
    adminA,
    { inicio: '2026-09-21', fim: '2026-09-10' },
  ).expect(400);
  expect(mensagem(atrasada)).toBe('prorrogacao nao avanca o fim');
});

it('prorrogar afastamento aberto: 409', async () => {
  const res = await enviar(
    'post',
    `/dp/afastamentos/${afastAberto}/prorrogacoes`,
    adminA,
    { inicio: '2026-12-01', fim: '2026-12-20' },
  ).expect(409);
  expect(mensagem(res)).toBe('afastamento aberto: feche para prorrogar');
});

it('retorno com nova doenca: afastamento seguinte de mesma especie dentro da janela', async () => {
  const novo = corpo<AfastamentoDto>(
    await enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoA2,
      especie: 'ACIDENTE_TRABALHO',
      inicio: '2026-07-01',
      fim: '2026-07-20',
    }).expect(201),
  );
  const seguinte = corpo<AfastamentoDto>(
    await enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoA2,
      especie: 'ACIDENTE_TRABALHO',
      inicio: '2026-08-01',
      fim: '2026-08-10',
    }).expect(201),
  );
  const prazoAnterior = corpo<AfastamentoDto>(
    await enviar('get', `/dp/afastamentos/${novo.id}/prazo`, adminA).expect(
      200,
    ),
  );
  expect(prazoAnterior.prazo).toMatchObject({
    codigo: 'NOVA_DOENCA_NO_PRAZO',
    venceEm: '2026-08-01',
  });
  expect(seguinte.prazo?.codigo).toBe('FIM_AFASTAMENTO');
  expect(seguinte.prazo?.venceEm).toBe('2026-09-15');
});

it('prazo de id inexistente: 404; id malformado: 400', async () => {
  const sumido = await enviar(
    'get',
    `/dp/afastamentos/${randomUUID()}/prazo`,
    adminA,
  ).expect(404);
  expect(mensagem(sumido)).toBe('afastamento nao encontrado');
  await enviar('get', '/dp/afastamentos/nao-eh-uuid/prazo', adminA).expect(400);
});

describe('encerrar afastamento (PATCH fim)', () => {
  let vinculoEnc: string;
  let afastEnc: string;

  beforeAll(async () => {
    vinculoEnc = await tenant.run(
      escritorioA,
      async (tx) => {
        const origem = await tx.vinculo.findFirstOrThrow({
          where: { id: vinculoA1 },
          select: { empresaClienteId: true },
        });
        const pessoa = await tx.pessoa.create({
          data: { escritorioId: escritorioA, nome: 'Encerrado Teste' },
        });
        const vinculo = await tx.vinculo.create({
          data: {
            escritorioId: escritorioA,
            empresaClienteId: origem.empresaClienteId,
            pessoaId: pessoa.id,
            cargo: 'Operador',
            dataAdmissao: new Date('2025-01-02T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        });
        return vinculo.id;
      },
      { usuarioId: usuarioA },
    );
    const resCriado = await enviar('post', '/dp/afastamentos', adminA, {
      vinculoId: vinculoEnc,
      especie: 'AUXILIO_DOENCA',
      inicio: '2026-08-01',
    }).expect(201);
    afastEnc = corpo<AfastamentoDto>(resCriado).id;
    // semeadura direta: o criar do servico nunca deixaria o seguinte existir com o anterior aberto
    await tenant.run(
      escritorioA,
      async (tx) => {
        const v = await tx.vinculo.findFirstOrThrow({
          where: { id: vinculoEnc },
          select: { empresaClienteId: true },
        });
        await tx.afastamento.create({
          data: {
            escritorioId: escritorioA,
            empresaClienteId: v.empresaClienteId,
            vinculoId: vinculoEnc,
            especieCifrada: 'semente',
            inicio: new Date('2026-09-01T00:00:00Z'),
            fim: new Date('2026-09-10T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        });
      },
      { usuarioId: usuarioA },
    );
  });

  it('fim anterior ao inicio: 400', async () => {
    const res = await enviar(
      'patch',
      `/dp/afastamentos/${afastEnc}/fim`,
      adminA,
      { fim: '2026-07-31' },
    ).expect(400);
    expect(mensagem(res)).toBe('fim anterior ao inicio');
  });

  it('encerra afastamento que tem outro depois no mesmo vinculo: 409 sobreposto', async () => {
    // o semear direto em beforeAll evitaria o lock do service; aqui o anterior ja esta aberto
    const res = await enviar(
      'patch',
      `/dp/afastamentos/${afastEnc}/fim`,
      adminA,
      { fim: '2026-09-05' },
    ).expect(409);
    expect(mensagem(res)).toBe('afastamento sobreposto');
  });

  it('fecha com fim anterior ao inicio do seguinte; reencerrar 409; auditoria ALTEROU', async () => {
    const fechado = corpo<AfastamentoDto>(
      await enviar(
        'patch',
        `/dp/afastamentos/${afastEnc}/fim`,
        adminA,
        { fim: '2026-08-31' },
      ).expect(200),
    );
    expect(fechado.fim).toBe('2026-08-31');
    expect(fechado.prazo).toMatchObject({
      codigo: 'FIM_AFASTAMENTO',
      venceEm: '2026-09-15',
    });
    const deNovo = await enviar(
      'patch',
      `/dp/afastamentos/${afastEnc}/fim`,
      adminA,
      { fim: '2026-08-31' },
    ).expect(409);
    expect(mensagem(deNovo)).toBe('afastamento ja encerrado');
    expect(await acoes(`Afastamento:${afastEnc}`)).toEqual(
      expect.arrayContaining(['CRIOU', 'ALTEROU', 'LEU']),
    );
  });

  it('id inexistente: 404; malformado: 400; sem modulo DP: 403', async () => {
    const sumido = await enviar(
      'patch',
      `/dp/afastamentos/${randomUUID()}/fim`,
      adminA,
      { fim: '2026-08-31' },
    ).expect(404);
    expect(mensagem(sumido)).toBe('afastamento nao encontrado');
    await enviar(
      'patch',
      '/dp/afastamentos/nao-eh-uuid/fim',
      adminA,
      { fim: '2026-08-31' },
    ).expect(400);
    await enviar(
      'patch',
      `/dp/afastamentos/${afastEnc}/fim`,
      semDp,
      { fim: '2026-08-31' },
    ).expect(403);
  });
});
