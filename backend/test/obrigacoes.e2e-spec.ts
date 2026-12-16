import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { RELOGIO as RELOGIO_LEMBRETES } from '../src/lembretes/relogio';
import { RELOGIO as RELOGIO_PESSOAS } from '../src/pessoas/relogio';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  ORIGEM_TESTE,
  cookiesSessao,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  prisma,
  tenant,
} from './auth-fixtures';

// Item 11 dos conectores: calendario de obrigacoes como dado (TabelaLegal OBRIGACOES) e a
// pendencia OBRIGACAO_VENCENDO. Relogio fixo em 16/12/2026 (12:00 em Sao Paulo).
const AGORA = () => new Date('2026-12-16T15:00:00Z');
const modulos = new ModulosService(new AuditoriaService());

type Sessao = { cookie: string; csrf: string };
type Pendencia = {
  origem: string;
  titulo: string;
  venceEm: string;
  vinculoId: string | null;
};
type Obrigacao = { codigo: string; rotulo: string; venceEm: string };

let app: NestExpressApplication;
let escritorioA: string;
let escritorioB: string;
let escritorioC: string;
let escritorioD: string;
let empresaA: string;
let sessaoA: Sessao;
let sessaoB: Sessao;
let sessaoC: Sessao;
let sessaoD: Sessao;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function get(url: string, sessao: Sessao) {
  return request(app.getHttpServer())
    .get(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
}

async function pendenciasObrigacao(sessao: Sessao): Promise<Pendencia[]> {
  const res = await get('/lembretes/sugeridos', sessao).expect(200);
  const itens = (res.body as { itens: Pendencia[] }).itens;
  return itens.filter((i) => i.origem === 'OBRIGACAO_VENCENDO');
}

async function obrigacoesDoInicio(sessao: Sessao): Promise<Obrigacao[] | null> {
  const res = await get('/inicio', sessao).expect(200);
  return (res.body as { obrigacoes: Obrigacao[] | null }).obrigacoes;
}

// Linhas gravadas para a chave: a chave e estavel, entao listar de novo nao pode duplicar.
async function linhasDaChave(
  escritorioId: string,
  chave: string,
): Promise<number> {
  return tenant.run(escritorioId, (tx) =>
    tx.pendenciaRegra.count({
      where: { escritorioId, origem: 'OBRIGACAO_VENCENDO', chave },
    }),
  );
}

async function escritorioComAdmin(
  nome: string,
  mods: readonly string[],
): Promise<{ escritorioId: string; sessao: Sessao; usuarioId: string }> {
  const escritorioId = await criarEscritorio(nome);
  const email = `obrig-${randomUUID()}@teste.com`;
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Admin obrigacoes',
    email,
    papel: 'ADMIN',
  });
  for (const modulo of mods) {
    await tenant.run(
      escritorioId,
      (tx) =>
        modulos.ligar(
          tx,
          { escritorioId, usuarioId: usuario.id },
          modulo as never,
        ),
      { usuarioId: usuario.id },
    );
  }
  return {
    escritorioId,
    usuarioId: usuario.id,
    sessao: await sessaoDe(email),
  };
}

async function criarEmpresa(
  escritorioId: string,
  usuarioId: string,
  comVinculoAtivo: boolean,
): Promise<string> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa obrigacoes',
          cnpj: '11222333000251',
        },
      });
      if (!comVinculoAtivo) return empresa.id;
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome: 'Trabalhador obrigacoes' },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Operador',
          dataAdmissao: new Date('2024-02-01T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
      // Ferias previstas: aviso vence 30 dias antes do gozo (2026-12-18, sexta).
      await tx.ausencia.create({
        data: {
          escritorioId,
          vinculoId: vinculo.id,
          tipo: 'FERIAS',
          inicio: new Date('2027-01-17T00:00:00Z'),
          fim: new Date('2027-01-31T00:00:00Z'),
          situacao: 'PREVISTA',
          origem: 'DIRETA',
          criadoPorId: usuarioId,
        },
      });
      return empresa.id;
    },
    { usuarioId },
  );
}

beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RELOGIO_PESSOAS)
    .useValue(AGORA)
    .overrideProvider(RELOGIO_LEMBRETES)
    .useValue(AGORA)
    .compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();

  const a = await escritorioComAdmin('OBRIG A', ['PESSOAS', 'FOLHA']);
  const b = await escritorioComAdmin('OBRIG B', ['PESSOAS']);
  const c = await escritorioComAdmin('OBRIG C', ['PESSOAS', 'FOLHA']);
  const d = await escritorioComAdmin('OBRIG D', ['PESSOAS', 'FOLHA']);
  escritorioA = a.escritorioId;
  escritorioB = b.escritorioId;
  escritorioC = c.escritorioId;
  escritorioD = d.escritorioId;
  sessaoA = a.sessao;
  sessaoB = b.sessao;
  sessaoC = c.sessao;
  sessaoD = d.sessao;
  empresaA = await criarEmpresa(a.escritorioId, a.usuarioId, true);
  await criarEmpresa(b.escritorioId, b.usuarioId, true);
  await criarEmpresa(c.escritorioId, c.usuarioId, true);
  // D: empresa SEM vinculo ativo: nenhuma pendencia de obrigacao.
  await criarEmpresa(d.escritorioId, d.usuarioId, false);
  // Escritorio C: competencia de nov/2026 FECHADA: bloqueia so o FGTS desse mes.
  await tenant.run(escritorioC, async (tx) => {
    const empresa = await tx.empresaCliente.findFirstOrThrow({
      where: { escritorioId: escritorioC },
    });
    await tx.competenciaFolha.create({
      data: {
        escritorioId: escritorioC,
        empresaClienteId: empresa.id,
        ano: 2026,
        mes: 11,
        estado: 'FECHADA',
      },
    });
  });
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([escritorioA, escritorioB, escritorioC, escritorioD]);
  await prisma.$disconnect();
});

describe('obrigacoes como pendencia OBRIGACAO_VENCENDO', () => {
  it('FOLHA ligada: FGTS e aviso de ferias na janela; DCTFWeb (15/12) ja vencida nao entra', async () => {
    const pendencias = await pendenciasObrigacao(sessaoA);
    expect(pendencias.map((p) => p.titulo).sort()).toEqual([
      'Aviso de ferias ao empregado vence em 18/12/2026',
      'Recolhimento do FGTS vence em 18/12/2026',
    ]);
    const aviso = pendencias.find((p) => p.titulo.startsWith('Aviso'));
    expect(aviso?.vinculoId).not.toBeNull();
  });

  it('listar de novo nao duplica a linha da chave OBRIG:<empresa>:FGTS:2026-11', async () => {
    await pendenciasObrigacao(sessaoA);
    await pendenciasObrigacao(sessaoA);
    expect(
      await linhasDaChave(escritorioA, `OBRIG:${empresaA}:FGTS:2026-11`),
    ).toBe(1);
  });

  it('empresa sem vinculo ativo nao gera pendencia de obrigacao', async () => {
    expect(await pendenciasObrigacao(sessaoD)).toEqual([]);
  });

  it('sem FOLHA ligada: nenhuma pendencia de obrigacao e obrigacoes nulas no inicio', async () => {
    expect(await pendenciasObrigacao(sessaoB)).toEqual([]);
    expect(await obrigacoesDoInicio(sessaoB)).toBeNull();
  });

  it('competencia FECHADA bloqueia so o FGTS; o aviso de ferias continua', async () => {
    const titulos = (await pendenciasObrigacao(sessaoC)).map((p) => p.titulo);
    expect(titulos).toEqual([
      'Aviso de ferias ao empregado vence em 18/12/2026',
    ]);
  });

  it('inicio com FOLHA ligada lista as obrigacoes do mes, em ordem de data', async () => {
    expect(await obrigacoesDoInicio(sessaoA)).toEqual([
      {
        codigo: 'DCTFWEB',
        rotulo: 'Entrega da DCTFWeb',
        venceEm: '2026-12-15',
      },
      { codigo: 'FGTS', rotulo: 'Recolhimento do FGTS', venceEm: '2026-12-18' },
    ]);
  });

  it('retificacao com vigencia nova fecha a anterior, muda o calendario e nao duplica a pendencia aberta', async () => {
    await comoOwner(async (tx) => {
      await tx.tabelaLegal.update({
        where: {
          tipo_de: { tipo: 'OBRIGACOES', de: new Date('2026-01-01T00:00:00Z') },
        },
        data: { ate: new Date('2026-11-30T00:00:00Z') },
      });
      await tx.tabelaLegal.create({
        data: {
          id: 'tabelalegal-obrigacoes-retificada',
          tipo: 'OBRIGACOES',
          de: new Date('2026-12-01T00:00:00Z'),
          parametros: {
            obrigacoes: [
              {
                codigo: 'FGTS',
                rotulo: 'Recolhimento do FGTS',
                regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 17 },
              },
            ],
          },
        },
      });
    });
    expect(await obrigacoesDoInicio(sessaoA)).toEqual([
      { codigo: 'FGTS', rotulo: 'Recolhimento do FGTS', venceEm: '2026-12-17' },
    ]);
    await pendenciasObrigacao(sessaoA);
    expect(
      await linhasDaChave(escritorioA, `OBRIG:${empresaA}:FGTS:2026-11`),
    ).toBe(1);
  });
});
