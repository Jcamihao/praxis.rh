import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CompetenciasService } from '../src/folha/competencias.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { aadDaEspecie } from '../src/ferias/campos';
import { snapshotZerado } from '../src/folha/regras/entrada';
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

type AtorTeste = { escritorioId: string; usuarioId: string; email: string };
type Sessao = { cookie: string; csrf: string };
type Recibo = { id: string; estado: string };
type Consolidado = {
  avisos: string[];
  consolidacoes: { id: string; dados: object }[];
};
const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha/competencias';
let app: NestExpressApplication;
let ator: AtorTeste;
let outro: AtorTeste;
let sessao: Sessao;
let sessaoOutro: Sessao;
let empresaClienteId: string;
let vinculoId: string;
const escritorios: string[] = [];

async function criarAtor(papel: 'ADMIN' | 'ANALISTA'): Promise<AtorTeste> {
  const escritorioId = await criarEscritorio('Folha');
  escritorios.push(escritorioId);
  const email = `folha-${escritorioId}@teste.com`;
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Usuário de Folha',
    email,
    papel,
  });
  const ator = { escritorioId, usuarioId: usuario.id, email };
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'FOLHA');
    },
    { usuarioId: ator.usuarioId },
  );
  return ator;
}

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'patch',
  url: string,
  sessao: Sessao,
  corpo = {},
) {
  return request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

async function abrir(mes: number) {
  const res = await enviar('post', caminho, sessao, {
    empresaClienteId,
    ano: 2026,
    mes,
  }).expect(201);
  expect(res.headers['cache-control']).toBe('no-store');
  return res.body as Recibo;
}

beforeAll(async () => {
  ator = await criarAtor('ADMIN');
  outro = await criarAtor('ANALISTA');
  await tenant.run(ator.escritorioId, async (tx) => {
    const empresa = await tx.empresaCliente.create({
      data: {
        escritorioId: ator.escritorioId,
        nome: 'Empresa',
        cnpj: '11222333000182',
      },
    });
    empresaClienteId = empresa.id;
    const pessoa = await tx.pessoa.create({
      data: { escritorioId: ator.escritorioId, nome: 'Pessoa' },
    });
    const vinculo = await tx.vinculo.create({
      data: {
        escritorioId: ator.escritorioId,
        empresaClienteId,
        pessoaId: pessoa.id,
        cargo: 'Analista',
        dataAdmissao: new Date('2026-02-01T00:00:00Z'),
        criadoPorId: ator.usuarioId,
      },
    });
    vinculoId = vinculo.id;
  });
  app = await criarApp();
  sessao = await entrar(ator.email);
  sessaoOutro = await entrar(outro.email);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('abre e lista competência, bloqueia duplicata e aceita Ponto desligado com fotografia zerada', async () => {
  const aberta = await abrir(2);
  expect(aberta.estado).toBe('ABERTA');
  await enviar('post', caminho, sessao, {
    empresaClienteId,
    ano: 2026,
    mes: 2,
  }).expect(409);
  const lista = await request(app.getHttpServer())
    .get(caminho)
    .query({ empresaClienteId, ano: 2026 })
    .set('Cookie', sessao.cookie)
    .expect(200);
  expect(lista.headers['cache-control']).toBe('no-store');
  expect((lista.body as { itens: Recibo[] }).itens).toEqual([aberta]);

  const res = await enviar(
    'post',
    `${caminho}/${aberta.id}/consolidar`,
    sessao,
  ).expect(201);
  const { avisos, consolidacoes } = res.body as Consolidado;
  expect(avisos).toEqual(['modulo ponto desligado']);
  expect(consolidacoes.map((linha) => linha.dados)).toEqual([
    snapshotZerado(vinculoId),
  ]);
  const correcao = `/folha/consolidacoes/${consolidacoes[0].id}`;
  await enviar('patch', correcao, sessao, { diasUteisMes: 29 }).expect(400);
  await enviar('patch', correcao, sessao, {
    afastamentos: [
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: null },
    ],
  }).expect(400);
  await enviar('patch', correcao, sessao, {
    afastamentos: [
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-01-31', fim: '2026-02-02' },
    ],
  }).expect(200);
});

it('aplica Ponto em lote, permite correção auditada e reverte reconsolidação após falha controlada', async () => {
  await tenant.run(
    ator.escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PONTO');
      await tx.marcacaoPonto.createMany({
        data: ['2026-02-28', '2026-03-02', '2026-04-01'].map((dia) => ({
          escritorioId: ator.escritorioId,
          vinculoId,
          dia: new Date(`${dia}T00:00:00Z`),
          entrada: 540,
          saida: 1140,
          origem: 'MANUAL',
          criadoPorId: ator.usuarioId,
        })),
      });
    },
    { usuarioId: ator.usuarioId },
  );
  const aberta = await abrir(3);
  const url = `${caminho}/${aberta.id}/consolidar`;
  const res = await enviar('post', url, sessao).expect(201);
  const [linha] = (res.body as Consolidado).consolidacoes;
  expect(linha.dados).toMatchObject({
    horasTrabalhadasMinutos: 600,
    minutosHe50: 120,
    bancoHorasMinutos: 120,
    pendencias: [],
  });

  const correcao = `/folha/consolidacoes/${linha.id}`;
  await enviar('patch', correcao, sessaoOutro, {
    faltasInjustificadas: 1,
  }).expect(404);
  await enviar('patch', correcao, sessao, {
    faltasInjustificadas: null,
  }).expect(400);
  await enviar('patch', correcao, sessao, { vinculoId: randomUUID() }).expect(
    400,
  );
  await enviar('patch', correcao, sessao, { faltasInjustificadas: 1 }).expect(
    200,
  );

  await expect(
    tenant.run(
      ator.escritorioId,
      async (tx) => {
        await app.get(CompetenciasService).consolidar(tx, ator, aberta.id);
        throw new Error('falha controlada depois da substituicao');
      },
      { usuarioId: ator.usuarioId },
    ),
  ).rejects.toThrow('falha controlada');
  await tenant.run(ator.escritorioId, async (tx) => {
    const preservada = await tx.consolidacaoVinculo.findUniqueOrThrow({
      where: { id: linha.id },
    });
    expect(preservada.dados).toMatchObject({
      faltasInjustificadas: 1,
      pendencias: [],
    });
    expect(
      await tx.auditoria.count({
        where: { alvo: `CompetenciaFolha:${aberta.id}`, acao: 'REGISTROU' },
      }),
    ).toBe(1);
    expect(
      await tx.auditoria.count({
        where: {
          alvo: `ConsolidacaoVinculo:${linha.id}`,
          acao: 'ALTEROU',
          usuarioId: ator.usuarioId,
        },
      }),
    ).toBe(1);
  });

  const substituida = await enviar('post', url, sessao).expect(201);
  expect((substituida.body as Consolidado).consolidacoes).toHaveLength(1);
  await enviar('patch', correcao, sessao, { faltasInjustificadas: 1 }).expect(
    404,
  );
  await enviar('post', url, sessaoOutro).expect(404);
});

it('RLS esconde dados de outro escritório e grants preservam identificadores', async () => {
  const competencia = await abrir(4);
  await tenant.run(outro.escritorioId, async (tx) => {
    expect(
      await tx.competenciaFolha.findUnique({ where: { id: competencia.id } }),
    ).toBeNull();
    expect(await tx.consolidacaoVinculo.findMany()).toEqual([]);
  });
  await expect(
    tenant.run(ator.escritorioId, (tx) =>
      tx.competenciaFolha.update({
        where: { id: competencia.id },
        data: { ano: 2025 },
      }),
    ),
  ).rejects.toThrow();
});

it('serializa edições da competência e mantém disponível a trava de referência de filhos', async () => {
  const aberta = await abrir(5);
  const res = await enviar(
    'post',
    `${caminho}/${aberta.id}/consolidar`,
    sessao,
  ).expect(201);
  const [linha] = (res.body as Consolidado).consolidacoes;

  await tenant.run(
    ator.escritorioId,
    async (tx) => {
      await app
        .get(CompetenciasService)
        .corrigirLancamento(tx, ator, linha.id, {
          faltasInjustificadas: 1,
        });
      // Transações distintas para observar as travas antes de a correção confirmar.
      await expect(
        tenant.run(
          ator.escritorioId,
          (concorrente) => concorrente.$queryRaw`
      SELECT "id" FROM "CompetenciaFolha" WHERE "id" = ${aberta.id}
      FOR NO KEY UPDATE NOWAIT
    `,
        ),
      ).rejects.toMatchObject({ code: 'P2010', meta: { code: '55P03' } });
      await expect(
        tenant.run(
          ator.escritorioId,
          (concorrente) => concorrente.$queryRaw`
      SELECT "id" FROM "CompetenciaFolha" WHERE "id" = ${aberta.id}
      FOR KEY SHARE NOWAIT
    `,
        ),
      ).resolves.toEqual([{ id: aberta.id }]);
    },
    { usuarioId: ator.usuarioId },
  );
});

it('consolida férias com abono e licença com espécie como fonte; licença sem espécie segue pendente', async () => {
  const ferias = await tenant.run(
    ator.escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'FERIAS');
      const antigo = await tx.vinculo.create({
        data: {
          escritorioId: ator.escritorioId,
          empresaClienteId,
          pessoaId: (
            await tx.pessoa.create({
              data: { escritorioId: ator.escritorioId, nome: 'Antiga' },
            })
          ).id,
          cargo: 'Analista',
          dataAdmissao: new Date('2024-01-01T00:00:00Z'),
          criadoPorId: ator.usuarioId,
        },
      });
      const dados = (inicio: string, fim: string, extra: object) => ({
        escritorioId: ator.escritorioId,
        inicio: new Date(`${inicio}T00:00:00Z`),
        fim: new Date(`${fim}T00:00:00Z`),
        situacao: 'REGISTRADA',
        criadoPorId: ator.usuarioId,
        ...extra,
      });
      await tx.ausencia.create({
        data: {
          ...dados('2026-06-01', '2026-06-05', {
            tipo: 'FERIAS',
            abonoDias: 0,
          }),
          vinculoId: antigo.id,
        },
      });
      const idAuxilio = randomUUID();
      await tx.ausencia.create({
        data: {
          ...dados('2026-06-10', '2026-06-12', { tipo: 'LICENCA' }),
          id: idAuxilio,
          especie: new CriptografiaService().cifrar(
            ator.escritorioId,
            'AUXILIO_DOENCA',
            aadDaEspecie(idAuxilio, ator.escritorioId),
          ),
          vinculoId: antigo.id,
        },
      });
      await tx.ausencia.create({
        data: {
          ...dados('2026-06-20', '2026-06-21', { tipo: 'LICENCA' }),
          vinculoId,
        },
      });
      return antigo.id;
    },
    { usuarioId: ator.usuarioId },
  );
  const aberta = await abrir(6);
  const res = await enviar(
    'post',
    `${caminho}/${aberta.id}/consolidar`,
    sessao,
  ).expect(201);
  const linhas = (res.body as Consolidado).consolidacoes.map(
    (l) => l.dados as Record<string, unknown>,
  );
  const daAntiga = linhas.find((d) => d.vinculoId === ferias);
  const doAtual = linhas.find((d) => d.vinculoId === vinculoId);
  expect(daAntiga).toMatchObject({
    pendencias: [],
    ferias: {
      abonoDias: 0,
      ausenciasPeriodoAquisitivo: 0,
      periodos: [{ inicio: '2026-06-01', fim: '2026-06-05' }],
    },
    afastamentos: [
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-06-10', fim: '2026-06-12' },
    ],
  });
  expect(doAtual).toMatchObject({ pendencias: ['afastamentos'] });
});
