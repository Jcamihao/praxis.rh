import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { CompetenciasService } from '../src/folha/competencias.service';
import { MarcacoesService } from '../src/ponto/marcacoes.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { faixaDoMes } from '../src/ponto/regras/dias';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  cookiesSessao,
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// Ajuste tardio: PUT e DELETE em competencia FECHADA gravam um registro imutavel (AjusteTardio),
// na mesma transacao, sem reabrir nem mexer na folha. O consolidado seguinte conta dias distintos
// do periodo (fronteira em dia civil de Sao Paulo) e avisa para estornar. Cada teste tem a propria
// empresa e as proprias competencias: a ordem dos testes nao importa.
type Sessao = { cookie: string; csrf: string };
type Cenario = { empresaClienteId: string; vinculoId: string };

const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const email = `tardio-${sufixo}@escritorio.com`;

function mesMais(mes: string, n: number): string {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(Date.UTC(ano, numero - 1 + n, 1)).toISOString().slice(0, 7);
}

const mesAtual = hojeEmSaoPaulo().slice(0, 7);
const proximoMes = mesMais(mesAtual, 1);
const mesFechado = mesMais(mesAtual, -1);
const mesDoisAtras = mesMais(mesAtual, -2);
const ultimoFechado = faixaDoMes(mesFechado).ate;
const primeiroFechado = `${mesFechado}-01`;
const ultimoDoisAtras = faixaDoMes(mesDoisAtras).ate;
const primeiroAberto = `${mesAtual}-01`;

let escritorioId: string;
let usuarioId: string;
let app: NestExpressApplication;
let sessao: Sessao;
let reabrirSpy: jest.SpyInstance;
let registrarSpy: jest.SpyInstance | undefined;

const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;
const ator = () => ({ escritorioId, usuarioId, email });

async function entrar(): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(metodo: 'put' | 'delete', caminho: string, corpo?: unknown) {
  const req = request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', sessao.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', sessao.csrf);
  return corpo === undefined ? req : req.send(corpo as object);
}

function cnpjAleatorio(): string {
  return String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
}

// Empresa nova, vinculo admitido dois meses atras, competencias dos dois meses fechadas.
async function cenario(): Promise<Cenario> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId, nome: 'Empresa Tardia', cnpj: cnpjAleatorio() },
      });
      const empresaClienteId = empresa.id;
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome: 'Pessoa Tardia' },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId,
          pessoaId: pessoa.id,
          cargo: 'Analista',
          dataAdmissao: new Date(`${mesDoisAtras}-01T00:00:00Z`),
          criadoPorId: usuarioId,
        },
      });
      for (const mes of [mesDoisAtras, mesFechado]) {
        const [ano, numero] = mes.split('-').map(Number);
        await tx.competenciaFolha.create({
          data: {
            escritorioId,
            empresaClienteId,
            ano,
            mes: numero,
            estado: 'FECHADA',
            fechadaEm: new Date(),
          },
        });
      }
      return { empresaClienteId, vinculoId: vinculo.id };
    },
    { usuarioId },
  );
}

// Estado que o ajuste nao pode mudar: linhas de folha, consolidacoes e situacao das competencias.
async function estadoDaFolha(c: Cenario) {
  return tenant.run(escritorioId, async (tx) => ({
    linhas: await tx.folhaLinha.count({
      where: { competencia: { empresaClienteId: c.empresaClienteId } },
    }),
    consolidacoes: await tx.consolidacaoVinculo.count({
      where: { competencia: { empresaClienteId: c.empresaClienteId } },
    }),
    competencias: (
      await tx.competenciaFolha.findMany({
        where: { empresaClienteId: c.empresaClienteId },
        orderBy: { mes: 'asc' },
        select: { estado: true },
      })
    ).map((linha) => linha.estado),
  }));
}

async function registrosDo(vinculoId: string) {
  const linhas = await tenant.run(escritorioId, (tx) =>
    tx.ajusteTardio.findMany({
      where: { vinculoId },
      orderBy: { criadoEm: 'asc' },
      select: {
        id: true,
        dia: true,
        competencia: true,
        tipo: true,
        criadoEm: true,
      },
    }),
  );
  return linhas.map((l) => ({ ...l, dia: l.dia.toISOString().slice(0, 10) }));
}

// Cria a competencia ABERTA do mes atual da empresa e consolida: devolve o resumo do servico.
async function consolidarMesAtual(c: Cenario) {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const aberta = await tx.competenciaFolha.create({
        data: {
          escritorioId,
          empresaClienteId: c.empresaClienteId,
          ano: Number(mesAtual.slice(0, 4)),
          mes: Number(mesAtual.slice(5, 7)),
        },
      });
      return app.get(CompetenciasService).consolidar(tx, ator(), aberta.id);
    },
    { usuarioId },
  );
}

beforeAll(async () => {
  escritorioId = await criarEscritorio(`Tardio ${sufixo}`);
  usuarioId = (
    await criarUsuario(escritorioId, {
      nome: 'Adm Tardio',
      email,
      papel: 'ADMIN',
    })
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator(), 'PESSOAS');
      await modulos.ligar(tx, ator(), 'FOLHA');
      await modulos.ligar(tx, ator(), 'PONTO');
    },
    { usuarioId },
  );
  app = await criarApp();
  sessao = await entrar();
  reabrirSpy = jest.spyOn(CompetenciasService.prototype, 'reabrir');
});

afterEach(() => {
  registrarSpy?.mockRestore();
  registrarSpy = undefined;
});

afterAll(async () => {
  reabrirSpy?.mockRestore();
  await app?.close();
  await apagarEscritorios([escritorioId]);
  await prisma.$disconnect();
});

it('PUT em competencia fechada grava ALTEROU, nao reabre e nao mexe na folha', async () => {
  const c = await cenario();
  const antes = await estadoDaFolha(c);
  const res = await enviar('put', `/ponto/${c.vinculoId}/${ultimoFechado}`, {
    entrada: '09:00',
    saida: '18:00',
  }).expect(200);
  expect(corpoDe(res)).toMatchObject({
    dia: ultimoFechado,
    tardia: mesFechado,
  });
  expect(await estadoDaFolha(c)).toEqual(antes);
  expect(antes.competencias).toEqual(['FECHADA', 'FECHADA']);
  expect(reabrirSpy).not.toHaveBeenCalled();
  expect(await registrosDo(c.vinculoId)).toMatchObject([
    { dia: ultimoFechado, competencia: mesFechado, tipo: 'ALTEROU' },
  ]);
});

it('outro escritorio nao ve o registro do ajuste', async () => {
  const c = await cenario();
  await enviar('put', `/ponto/${c.vinculoId}/${ultimoFechado}`, {
    entrada: '09:00',
  }).expect(200);
  const outro = await criarEscritorio(`Outro ${sufixo}`);
  try {
    const visto = await tenant.run(outro, (tx) =>
      tx.ajusteTardio.findMany({ where: { vinculoId: c.vinculoId } }),
    );
    expect(visto).toEqual([]);
  } finally {
    await apagarEscritorios([outro]);
  }
});

it('PUT em mes aberto devolve tardia null e nao registra nada', async () => {
  const c = await cenario();
  const res = await enviar('put', `/ponto/${c.vinculoId}/${primeiroAberto}`, {
    entrada: '09:00',
  }).expect(200);
  expect(corpoDe(res)).toMatchObject({ tardia: null });
  expect(await registrosDo(c.vinculoId)).toEqual([]);
});

it('cada dia cai na sua competencia fechada (primeiro dia de uma, ultimo de outra)', async () => {
  const c = await cenario();
  const primeiro = await enviar(
    'put',
    `/ponto/${c.vinculoId}/${primeiroFechado}`,
    {
      entrada: '09:00',
    },
  ).expect(200);
  expect(corpoDe(primeiro)).toMatchObject({ tardia: mesFechado });
  const outro = await enviar(
    'put',
    `/ponto/${c.vinculoId}/${ultimoDoisAtras}`,
    {
      entrada: '09:00',
    },
  ).expect(200);
  expect(corpoDe(outro)).toMatchObject({ tardia: mesDoisAtras });
});

it('DELETE em mes fechado registra EXCLUIU; repetir o DELETE nao registra de novo', async () => {
  const c = await cenario();
  const caminho = `/ponto/${c.vinculoId}/${ultimoFechado}`;
  await enviar('put', caminho, { entrada: '09:00' }).expect(200);
  const primeiro = await enviar('delete', caminho).expect(200);
  expect(corpoDe(primeiro)).toEqual({ tardia: mesFechado });
  const segundo = await enviar('delete', caminho).expect(200);
  expect(corpoDe(segundo)).toEqual({ tardia: null });
  expect((await registrosDo(c.vinculoId)).map((r) => r.tipo)).toEqual([
    'ALTEROU',
    'EXCLUIU',
  ]);
});

it('consolidado conta dias distintos e inclui exclusao, mesmo com a linha apagada', async () => {
  const c = await cenario();
  await enviar('put', `/ponto/${c.vinculoId}/${ultimoFechado}`, {
    entrada: '09:00',
  }).expect(200);
  await enviar('put', `/ponto/${c.vinculoId}/${primeiroFechado}`, {
    entrada: '09:00',
  }).expect(200);
  await enviar('put', `/ponto/${c.vinculoId}/${ultimoDoisAtras}`, {
    entrada: '09:00',
  }).expect(200);
  await enviar('put', `/ponto/${c.vinculoId}/${ultimoFechado}`, {
    entrada: '09:00',
  }).expect(200);
  await enviar('delete', `/ponto/${c.vinculoId}/${ultimoDoisAtras}`).expect(
    200,
  );
  const resumo = await consolidarMesAtual(c);
  expect(resumo.avisos).toEqual([
    'vinculos sem jornada e sem marcacoes',
    `ajuste tardio de ${mesDoisAtras}: acertar por estorno (inclui exclusão)`,
    `ajuste tardio de ${mesFechado}: acertar por estorno`,
  ]);
  expect(resumo.consolidacoes[0].dados).toMatchObject({ ajustesTardios: 3 });
});

it('PUT em outro mes nao move nem conta de novo o ajuste antigo', async () => {
  const c = await cenario();
  await enviar('put', `/ponto/${c.vinculoId}/${ultimoFechado}`, {
    entrada: '09:00',
  }).expect(200);
  const [antigo] = await registrosDo(c.vinculoId);
  await enviar('put', `/ponto/${c.vinculoId}/${ultimoDoisAtras}`, {
    entrada: '09:00',
  }).expect(200);
  const depois = await registrosDo(c.vinculoId);
  expect(depois.find((r) => r.id === antigo.id)).toEqual(antigo);
  const resumo = await consolidarMesAtual(c);
  expect(resumo.consolidacoes[0].dados).toMatchObject({ ajustesTardios: 2 });
});

it('fronteira do periodo: 22:30 do ultimo dia (SP) conta; 00:00 do dia seguinte nao', async () => {
  const c = await cenario();
  const ultimoMesAtual = faixaDoMes(mesAtual).ate;
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.ajusteTardio.createMany({
        data: [
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-10T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${ultimoMesAtual}T22:30:00-03:00`),
          },
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-11T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${ultimoMesAtual}T23:59:59-03:00`),
          },
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-13T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${ultimoMesAtual}T21:00:00-03:00`),
          },
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-12T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${proximoMes}-01T00:00:00-03:00`),
          },
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-14T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${primeiroAberto}T00:00:00-03:00`),
          },
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-15T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${ultimoFechado}T23:59:59-03:00`),
          },
        ],
      }),
    { usuarioId },
  );
  const resumo = await consolidarMesAtual(c);
  expect(resumo.consolidacoes[0].dados).toMatchObject({ ajustesTardios: 4 });
});

// Estado que o ajuste nao pode deixar parcial: batida, registros de ajuste e auditoria de batida.
async function estadoDoAjuste(vinculoId: string, dia: string) {
  return tenant.run(escritorioId, async (tx) => ({
    entrada:
      (
        await tx.marcacaoPonto.findUnique({
          where: {
            escritorioId_vinculoId_dia: {
              escritorioId,
              vinculoId,
              dia: new Date(`${dia}T00:00:00Z`),
            },
          },
          select: { entrada: true },
        })
      )?.entrada ?? null,
    registros: await tx.ajusteTardio.count({ where: { vinculoId } }),
    auditorias: await tx.auditoria.count({
      where: { escritorioId, alvo: 'MarcacaoPonto' },
    }),
  }));
}

// Falha injetada no registro do ajuste (metodo privado): a transacao da batida deve desfazer tudo.
function falharAoGravarAjuste() {
  const alvo = MarcacoesService.prototype as unknown as {
    registrarAjusteTardio: () => Promise<void>;
  };
  registrarSpy = jest
    .spyOn(alvo, 'registrarAjusteTardio')
    .mockRejectedValue(new Error('falha simulada ao gravar o ajuste'));
}

// Falha injetada no COMMIT (trigger deferido, so para o escritorio do teste): pega registro gravado fora da transacao.
const DDL_FALHA_NO_COMMIT = (escritorio: string) => [
  `CREATE OR REPLACE FUNCTION teste_falha_no_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha simulada no commit'; END $$`,
  `CREATE CONSTRAINT TRIGGER teste_falha_no_commit AFTER INSERT OR UPDATE ON "MarcacaoPonto" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."escritorioId" = '${escritorio}') EXECUTE FUNCTION teste_falha_no_commit()`,
];
const DDL_REMOVE_FALHA = [
  'DROP TRIGGER IF EXISTS teste_falha_no_commit ON "MarcacaoPonto"',
  'DROP FUNCTION IF EXISTS teste_falha_no_commit()',
];

async function executarDdl(comandos: string[]): Promise<void> {
  await comoOwner(async (tx) => {
    for (const sql of comandos) await tx.$executeRawUnsafe(sql);
  });
}

describe('falha ao gravar o ajuste desfaz a batida', () => {
  it('PUT: falha no registro devolve erro e a batida fica como estava', async () => {
    const c = await cenario();
    const caminho = `/ponto/${c.vinculoId}/${ultimoFechado}`;
    await enviar('put', caminho, { entrada: '09:00' }).expect(200);
    const antes = await estadoDoAjuste(c.vinculoId, ultimoFechado);
    falharAoGravarAjuste();
    const res = await enviar('put', caminho, { entrada: '10:00' });
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(await estadoDoAjuste(c.vinculoId, ultimoFechado)).toEqual(antes);
    expect(antes.entrada).toBe(540);
  });

  it('DELETE: falha no registro devolve erro e a batida continua la', async () => {
    const c = await cenario();
    const caminho = `/ponto/${c.vinculoId}/${ultimoFechado}`;
    await enviar('put', caminho, { entrada: '09:00' }).expect(200);
    const antes = await estadoDoAjuste(c.vinculoId, ultimoFechado);
    falharAoGravarAjuste();
    const res = await enviar('delete', caminho);
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(await estadoDoAjuste(c.vinculoId, ultimoFechado)).toEqual(antes);
    expect(antes.entrada).toBe(540);
  });

  it('falha no COMMIT desfaz batida e ajuste (nenhum registro fica fora da transacao)', async () => {
    const c = await cenario();
    const caminho = `/ponto/${c.vinculoId}/${ultimoFechado}`;
    await enviar('put', caminho, { entrada: '09:00' }).expect(200);
    const antes = await estadoDoAjuste(c.vinculoId, ultimoFechado);
    await executarDdl(DDL_FALHA_NO_COMMIT(escritorioId));
    try {
      const res = await enviar('put', caminho, { entrada: '10:00' });
      expect(res.status).toBeGreaterThanOrEqual(500);
      expect(await estadoDoAjuste(c.vinculoId, ultimoFechado)).toEqual(antes);
    } finally {
      await executarDdl(DDL_REMOVE_FALHA);
    }
  });
});

it('ajuste da propria competencia nao entra no consolidado dela; o de mes anterior entra', async () => {
  const c = await cenario();
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.ajusteTardio.createMany({
        data: [
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${primeiroAberto}T00:00:00Z`),
            competencia: mesAtual,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${primeiroAberto}T12:00:00-03:00`),
          },
          {
            escritorioId,
            vinculoId: c.vinculoId,
            dia: new Date(`${mesFechado}-20T00:00:00Z`),
            competencia: mesFechado,
            tipo: 'ALTEROU',
            criadoEm: new Date(`${primeiroAberto}T12:00:00-03:00`),
          },
        ],
      }),
    { usuarioId },
  );
  const resumo = await consolidarMesAtual(c);
  expect(resumo.consolidacoes[0].dados).toMatchObject({ ajustesTardios: 1 });
  expect(resumo.avisos).toEqual([
    'vinculos sem jornada e sem marcacoes',
    `ajuste tardio de ${mesFechado}: acertar por estorno`,
  ]);
});
