import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ModulosService } from '../src/modulos/modulos.service';
import { AdiantamentosService } from '../src/folha/adiantamentos.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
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

type Sessao = { cookie: string; csrf: string };
type Linha = {
  vinculoId: string;
  pessoa: { nome: string; cargo: string };
  liquido: number;
  baseInss: number;
  baseIrrf: number;
  baseFgts: number;
  avisos: string[];
  verbas: {
    codigo: string;
    evento: string;
    valor: number;
    base: number | null;
    tratamento: Record<string, boolean>;
  }[];
};
type Lista = {
  competenciaId: string;
  estado: string;
  linhas: Linha[];
};

const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha/competencias';
let app: NestExpressApplication;
let escritorioId: string;
let usuarioAdminId: string;
let escritorios: string[];
let admin: Sessao;
let adminOutro: Sessao;
let empresaClienteId: string;
let vinculoId: string;
let competenciaId: string;
let competenciaAbertaId: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(metodo: 'post', url: string, sessao: Sessao, corpo = {}) {
  return request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

function ler(url: string, sessao: Sessao) {
  return request(app.getHttpServer())
    .get(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
}

beforeAll(async () => {
  const emailAdmin = `calculo-${randomUUID()}@teste.com`;
  const emailOutro = `calculo-outro-${randomUUID()}@teste.com`;
  escritorioId = await criarEscritorio('Calculo');
  const outroId = await criarEscritorio('Calculo B');
  escritorios = [escritorioId, outroId];
  const ator = {
    escritorioId,
    usuarioId: (
      await criarUsuario(escritorioId, {
        nome: 'Admin Calculo',
        email: emailAdmin,
        papel: 'ADMIN',
      })
    ).id,
  };
  usuarioAdminId = ator.usuarioId;
  await criarUsuario(outroId, {
    nome: 'Admin B',
    email: emailOutro,
    papel: 'ADMIN',
  });
  const atorB = {
    escritorioId: outroId,
    usuarioId: (
      await criarUsuario(outroId, {
        nome: 'Analista B',
        email: `calculo-b2-${randomUUID()}@teste.com`,
        papel: 'ADMIN',
      })
    ).id,
  };
  await tenant.run(
    outroId,
    async (tx) => {
      await modulos.ligar(tx, atorB, 'PESSOAS');
      await modulos.ligar(tx, atorB, 'PONTO');
      await modulos.ligar(tx, atorB, 'FOLHA');
    },
    { usuarioId: atorB.usuarioId },
  );
  app = await criarApp();
  const pessoaId = (
    await app
      .get(PessoasService, { strict: false })
      .criar(escritorioId, ator.usuarioId, 'Trabalhador Calculo')
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'PONTO');
      await modulos.ligar(tx, ator, 'FOLHA');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa Calculo',
          cnpj: '11222333000183',
        },
      });
      empresaClienteId = empresa.id;
      const pessoa = { id: pessoaId };
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: ator.usuarioId,
        },
      });
      vinculoId = vinculo.id;
      await tx.jornadaVinculo.create({
        data: {
          escritorioId,
          vinculoId: vinculo.id,
          entradaPrevistaMin: 540,
          jornadaDiariaMin: 480,
          diasUteis: 62,
        },
      });
    },
    { usuarioId: ator.usuarioId },
  );
  admin = await entrar(emailAdmin);
  adminOutro = await entrar(emailOutro);

  // Mestre com salario 5000,00 desde antes da competencia.
  await request(app.getHttpServer())
    .put(`/folha/mestres/${vinculoId}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2025-01-02' },
    })
    .expect(200);

  const aberta = await enviar('post', caminho, admin, {
    empresaClienteId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  competenciaId = (aberta.body as { id: string }).id;
  const outra = await enviar('post', caminho, admin, {
    empresaClienteId,
    ano: 2026,
    mes: 2,
  }).expect(201);
  competenciaAbertaId = (outra.body as { id: string }).id;
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('calcular em competencia ABERTA: 409', async () => {
  await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/calcular`,
    admin,
  ).expect(409);
});

it('linhas antes de calcular: lista vazia com competencia ABERTA', async () => {
  const res = await ler(
    `${caminho}/${competenciaAbertaId}/linhas`,
    admin,
  ).expect(200);
  expect(res.headers['cache-control']).toBe('no-store');
  expect((res.body as Lista).linhas).toEqual([]);
});

it('consolida marco e calcula: linha com INSS 2026 real e sem IRRF no teto do redutor', async () => {
  await enviar('post', `${caminho}/${competenciaId}/consolidar`, admin).expect(
    201,
  );
  const res = await enviar(
    'post',
    `${caminho}/${competenciaId}/calcular`,
    admin,
  ).expect(201);
  expect(res.body).toEqual({ linhas: 1, recalculei: false });

  const lista = (await ler(`${caminho}/${competenciaId}/linhas`, admin).expect(
    200,
  )) as { body: Lista };
  expect(lista.body.estado).toBe('CALCULADA');
  expect(lista.body.linhas).toHaveLength(1);
  const linha = lista.body.linhas[0];
  expect(linha.vinculoId).toBe(vinculoId);
  expect(linha.pessoa).toEqual({
    nome: 'Trabalhador Calculo',
    cargo: 'Auxiliar',
  });
  expect(JSON.stringify(linha)).not.toContain('vinculo"');
  const verba = (codigo: string) =>
    linha.verbas.find((v) => v.codigo === codigo);
  expect(verba('SALARIO_BASE')).toMatchObject({
    evento: 'PROVENTO',
    valor: 500_000,
    tratamento: { tributavelInss: true, baseFgts: true },
  });
  // INSS 2026 real sobre 5000,00: 14% - deducao 198,49 = 501,51.
  expect(verba('INSS')).toMatchObject({ evento: 'DEDUCAO', valor: 50_151 });
  expect(verba('IRRF')).toBeUndefined();
  expect(linha.baseInss).toBe(500_000);
  expect(linha.baseFgts).toBe(500_000);
  expect(linha.liquido).toBe(500_000 - 50_151);
  expect(linha.avisos).toEqual([]);
});

it('recalcular substitui e marca recalculei', async () => {
  const res = await enviar(
    'post',
    `${caminho}/${competenciaId}/calcular`,
    admin,
  ).expect(201);
  expect(res.body).toEqual({ linhas: 1, recalculei: true });
  const lista = (await ler(`${caminho}/${competenciaId}/linhas`, admin).expect(
    200,
  )) as { body: Lista };
  expect(lista.body.linhas).toHaveLength(1);
});

it('adiantamento entra na recomposicao; dia invalido e valor zero sao barrados', async () => {
  const criado = await enviar(
    'post',
    `${caminho}/${competenciaId}/adiantamentos`,
    admin,
    { vinculoId, valorCentavos: 100_000, diaPlanejado: '2026-03-10' },
  ).expect(201);
  expect(criado.body).toMatchObject({
    competenciaId,
    vinculoId,
    valor: 100_000,
    diaPlanejado: '2026-03-10',
  });
  const alvo = `${caminho}/${competenciaId}`;
  const [fechar, adicional] = await Promise.all([
    enviar('post', `${alvo}/fechar`, admin).expect(409),
    enviar('post', `${alvo}/adiantamentos`, admin, {
      vinculoId,
      valorCentavos: 10_000,
    }).expect(201),
  ]);
  expect((fechar.body as { message: string }).message).toBe(
    'adiantamentos alterados. recalcule a competencia',
  );
  expect(adicional.body).toMatchObject({ vinculoId, valor: 10_000 });
  await expect(
    tenant.run(
      escritorioId,
      async (tx) => {
        await app
          .get(AdiantamentosService)
          .criar(
            tx,
            { escritorioId, usuarioId: usuarioAdminId },
            competenciaId,
            { vinculoId, valorCentavos: 1_000 },
          );
        throw new Error('falha controlada depois do adiantamento');
      },
      { usuarioId: usuarioAdminId },
    ),
  ).rejects.toThrow('falha controlada depois do adiantamento');
  await enviar('post', `${caminho}/${competenciaId}/calcular`, admin).expect(
    201,
  );
  const lista = (await ler(`${caminho}/${competenciaId}/linhas`, admin).expect(
    200,
  )) as { body: Lista };
  const linha = lista.body.linhas[0];
  expect(linha.verbas.find((v) => v.codigo === 'ADIANTAMENTO')).toMatchObject({
    evento: 'DEDUCAO',
    valor: 110_000,
  });
  expect(linha.liquido).toBe(500_000 - 50_151 - 110_000);

  await enviar('post', `${caminho}/${competenciaId}/adiantamentos`, admin, {
    vinculoId,
    valorCentavos: 10_000,
    diaPlanejado: '2026-02-30',
  }).expect(422);
  await enviar('post', `${caminho}/${competenciaId}/adiantamentos`, admin, {
    vinculoId,
    valorCentavos: 0,
  }).expect(400);
  await enviar('post', `${caminho}/${competenciaId}/adiantamentos`, admin, {
    valorCentavos: 10_000,
  }).expect(400);
  await enviar(
    'post',
    `${caminho}/${competenciaAbertaId}/adiantamentos`,
    admin,
    { vinculoId, valorCentavos: 10_000 },
  ).expect(409);
  await enviar('post', `${alvo}/fechar`, admin).expect(201);
});

it('outro escritorio nao ve competencia nem linhas (404)', async () => {
  await enviar(
    'post',
    `${caminho}/${competenciaId}/calcular`,
    adminOutro,
  ).expect(404);
  await ler(`${caminho}/${competenciaId}/linhas`, adminOutro).expect(404);
});

it('rota com id malformado: 400', async () => {
  await enviar('post', `${caminho}/nao-eh-uuid/calcular`, admin).expect(400);
});

it('rejeita dependentes parciais e ignora os fora da competência', async () => {
  const gravarDependentes = (dependentes: { id?: string; desde: string }[]) =>
    request(app.getHttpServer())
      .put(`/folha/mestres/${vinculoId}`)
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', admin.cookie)
      .set('x-csrf-token', admin.csrf)
      .send({
        cbo: '415105',
        dependentes: dependentes.map((d, i) => ({
          id: d.id,
          desde: d.desde,
          nome: 'Pessoa dependente',
          cpf: String(i + 1).repeat(11),
          paraIrrf: true,
        })),
      })
      .expect(200);
  const resposta = await gravarDependentes([
    { desde: '2026-01-01' },
    { desde: '2026-02-01' },
    { desde: '2026-03-01' },
  ]);
  const [encerrado, integral, futuro] = (
    resposta.body as {
      dependentes: { id: string; desde: string }[];
    }
  ).dependentes.sort((a, b) => a.desde.localeCompare(b.desde));
  await tenant.run(escritorioId, async (tx) => {
    await tx.dependenteFolha.update({
      where: { id: encerrado.id },
      data: { ate: new Date('2026-01-31T00:00:00Z') },
    });
    await tx.dependenteFolha.update({
      where: { id: integral.id },
      data: { ate: new Date('2026-02-28T00:00:00Z') },
    });
  });
  const alvo = `${caminho}/${competenciaAbertaId}`;
  await enviar('post', `${alvo}/consolidar`, admin).expect(201);
  await enviar('post', `${alvo}/calcular`, admin).expect(201);

  const antes = await ler(`${alvo}/linhas`, admin).expect(200);
  await gravarDependentes([futuro, { desde: '2026-02-15' }]);
  const erro = await enviar('post', `${alvo}/calcular`, admin).expect(422);
  expect((erro.body as { message: string }).message).toBe(
    'dependente com vigencia parcial na competencia',
  );
  const preservada = await ler(`${alvo}/linhas`, admin).expect(200);
  expect(preservada.body).toEqual(antes.body);
});
