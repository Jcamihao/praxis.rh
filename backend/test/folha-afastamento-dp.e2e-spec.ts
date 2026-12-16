import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { cifrarEspecie } from '../src/dp/campos-afastamento';
import { ModulosService, type Modulo } from '../src/modulos/modulos.service';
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

type AtorTeste = { escritorioId: string; usuarioId: string; email: string };
type Sessao = { cookie: string; csrf: string };
type Vinculo = { empresaClienteId: string; vinculoId: string };
type Dados = { afastamentos: object[]; pendencias: string[] };
type Consolidado = { avisos: string[]; consolidacoes: { dados: Dados }[] };

const AVISO_ORIGEM_FORA =
  'atestado de origem tem dias fora do afastamento: conferir o lancamento';
const modulos = new ModulosService(new AuditoriaService());
const caminho = '/folha/competencias';
let app: NestExpressApplication;
let ator: AtorTeste;
const escritorios: string[] = [];
let seqCnpj = 0;

const dia = (valor: string) => new Date(`${valor}T00:00:00Z`);

async function criarAtor(): Promise<AtorTeste> {
  const escritorioId = await criarEscritorio('Folha DP');
  escritorios.push(escritorioId);
  const email = `folha-dp-${escritorioId}@teste.com`;
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Usuario de Folha',
    email,
    papel: 'ADMIN',
  });
  const atorCriado = { escritorioId, usuarioId: usuario.id, email };
  await tenant.run(
    escritorioId,
    async (tx) => {
      const ligados: Modulo[] = ['PESSOAS', 'FOLHA', 'DP', 'FERIAS'];
      for (const modulo of ligados) {
        await modulos.ligar(tx, atorCriado, modulo);
      }
    },
    { usuarioId: atorCriado.usuarioId },
  );
  return atorCriado;
}

async function sessaoDe(alvo: AtorTeste): Promise<Sessao> {
  const res = await login(app, alvo.email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(sessao: Sessao, url: string, corpo = {}) {
  return request(app.getHttpServer())
    .post(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

// Empresa, pessoa e vinculo novos: cada teste tem seus dados e nao depende da ordem dos outros.
async function novoVinculo(alvo: AtorTeste): Promise<Vinculo> {
  seqCnpj += 1;
  return tenant.run(
    alvo.escritorioId,
    async (tx): Promise<Vinculo> => {
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: alvo.escritorioId,
          nome: `Empresa ${seqCnpj}`,
          cnpj: String(seqCnpj).padStart(14, '0'),
        },
      });
      const pessoa = await tx.pessoa.create({
        data: { escritorioId: alvo.escritorioId, nome: `Pessoa ${seqCnpj}` },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId: alvo.escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Analista',
          dataAdmissao: dia('2025-01-02'),
          criadoPorId: alvo.usuarioId,
        },
      });
      return { empresaClienteId: empresa.id, vinculoId: vinculo.id };
    },
    { usuarioId: alvo.usuarioId },
  );
}

async function criarAfastamento(
  alvo: AtorTeste,
  { empresaClienteId, vinculoId }: Vinculo,
  dados: {
    inicio: string;
    fim: string | null;
    especie?: string;
    ausenciaOrigemId?: string;
  },
): Promise<string> {
  const id = randomUUID();
  await tenant.run(
    alvo.escritorioId,
    (tx) =>
      tx.afastamento.create({
        data: {
          id,
          escritorioId: alvo.escritorioId,
          empresaClienteId,
          vinculoId,
          especieCifrada: cifrarEspecie(
            app.get(CriptografiaService),
            alvo.escritorioId,
            id,
            dados.especie ?? 'AUXILIO_DOENCA',
          ),
          inicio: dia(dados.inicio),
          fim: dados.fim === null ? null : dia(dados.fim),
          ausenciaOrigemId: dados.ausenciaOrigemId ?? null,
          criadoPorId: alvo.usuarioId,
        },
      }),
    { usuarioId: alvo.usuarioId },
  );
  return id;
}

async function criarAtestado(
  alvo: AtorTeste,
  { vinculoId }: Vinculo,
  inicio: string,
  fim: string,
): Promise<string> {
  const ausencia = await tenant.run(
    alvo.escritorioId,
    (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId: alvo.escritorioId,
          vinculoId,
          tipo: 'ATESTADO',
          inicio: dia(inicio),
          fim: dia(fim),
          situacao: 'REGISTRADA',
          criadoPorId: alvo.usuarioId,
        },
      }),
    { usuarioId: alvo.usuarioId },
  );
  return ausencia.id;
}

// Consolida a competencia de marco/2026 da empresa (um vinculo por empresa nos testes).
async function consolidar(
  sessao: Sessao,
  empresaClienteId: string,
): Promise<{ dados: Dados; avisos: string[] }> {
  const aberta = await enviar(sessao, caminho, {
    empresaClienteId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  const competenciaId = (aberta.body as { id: string }).id;
  const corpo = (
    await enviar(sessao, `${caminho}/${competenciaId}/consolidar`).expect(201)
  ).body as Consolidado;
  return { dados: corpo.consolidacoes[0].dados, avisos: corpo.avisos };
}

beforeAll(async () => {
  app = await criarApp();
  ator = await criarAtor();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('consolidacao da folha com Afastamento registrado no DP', () => {
  it('Afastamento do DP de 20 dias entra no cindimento sem ausencia de origem', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    await criarAfastamento(ator, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-20',
    });
    const { dados } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: '2026-03-20' },
    ]);
  });

  it('Afastamento em aberto vale ate o fim da competencia', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    await criarAfastamento(ator, vinculo, { inicio: '2026-03-10', fim: null });
    const { dados } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-10', fim: '2026-03-31' },
    ]);
  });

  it('prorrogacao estende o fim do Afastamento dentro da competencia', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    await criarAfastamento(ator, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-25',
    });
    const { dados } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: '2026-03-25' },
    ]);
  });

  it('afastamento que terminou 60 dias antes da competencia gera prorrogacao suspeita', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    await criarAfastamento(ator, vinculo, {
      inicio: '2025-11-01',
      fim: '2025-12-31',
    });
    await criarAfastamento(ator, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-20',
    });
    const { dados } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(dados.pendencias).toContain('afastamentos');
  });

  it('afastamento que terminou 61 dias antes da competencia fica fora da janela', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    await criarAfastamento(ator, vinculo, {
      inicio: '2025-11-01',
      fim: '2025-12-30',
    });
    await criarAfastamento(ator, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-20',
    });
    const { dados } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(dados.pendencias).not.toContain('afastamentos');
  });

  it('atestado de origem sai da folha: sem pendencia de afastamento', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    const atestado = await criarAtestado(
      ator,
      vinculo,
      '2026-03-01',
      '2026-03-20',
    );
    await criarAfastamento(ator, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-20',
      ausenciaOrigemId: atestado,
    });
    const { dados, avisos } = await consolidar(
      sessao,
      vinculo.empresaClienteId,
    );
    expect(dados.pendencias).not.toContain('afastamentos');
    expect(dados.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-03-01', fim: '2026-03-20' },
    ]);
    expect(avisos).not.toContain(AVISO_ORIGEM_FORA);
  });

  it('avisa quando o afastamento cobre menos que o atestado de origem', async () => {
    const sessao = await sessaoDe(ator);
    const vinculo = await novoVinculo(ator);
    const atestado = await criarAtestado(
      ator,
      vinculo,
      '2026-03-01',
      '2026-03-20',
    );
    await criarAfastamento(ator, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-10',
      ausenciaOrigemId: atestado,
    });
    const { avisos } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(avisos).toContain(AVISO_ORIGEM_FORA);
  });

  it('com o modulo DP desligado a folha ignora o Afastamento do DP', async () => {
    const desligado = await criarAtor();
    await tenant.run(
      desligado.escritorioId,
      (tx) => modulos.desligar(tx, { ...desligado }, 'DP'),
      { usuarioId: desligado.usuarioId },
    );
    const sessao = await sessaoDe(desligado);
    const vinculo = await novoVinculo(desligado);
    await criarAfastamento(desligado, vinculo, {
      inicio: '2026-03-01',
      fim: '2026-03-20',
    });
    const { dados } = await consolidar(sessao, vinculo.empresaClienteId);
    expect(dados.afastamentos).toEqual([]);
  });

  it('RLS: o Afastamento de um escritorio nao aparece na consolidacao de outro', async () => {
    const outro = await criarAtor();
    const vinculoDeA = await novoVinculo(ator);
    const afastamentoId = await criarAfastamento(ator, vinculoDeA, {
      inicio: '2026-03-01',
      fim: '2026-03-20',
    });
    const existe = await comoOwner(
      (tx) => tx.afastamento.count({ where: { id: afastamentoId } }),
      ator.escritorioId,
    );
    expect(existe).toBe(1);

    const sessaoOutro = await sessaoDe(outro);
    const vinculoDeOutro = await novoVinculo(outro);
    const { dados } = await consolidar(
      sessaoOutro,
      vinculoDeOutro.empresaClienteId,
    );
    expect(dados.afastamentos).toEqual([]);
    const visivel = await tenant.run(outro.escritorioId, (tx) =>
      tx.afastamento.count({ where: { id: afastamentoId } }),
    );
    expect(visivel).toBe(0);
  });
});
