import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo, somarDias } from '../src/comum/datas';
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

// Prova formal do plano da fase 1 (task 8, passo 3): um escritorio com SO PESSOAS+DP roda os
// fluxos inteiros de afastamento, checklist e pendencia — a fase 1 nao vaza dependencia de
// FOLHA nem de FERIAS (as faltas viriam do registro direto, e nao do espelho de ferias; o
// cindimento da folha continua lendo snapshot proprio, intocado). As suites dp-* provam os
// fluxos por dentro; este arquivo e a sentinela de que nenhum deles passou a exigir mais
// modulos do que os dois.
// Fase 2 (task 12): o bloco C de saude usa ferias no bloqueio duro, entao o sufixo FERIAS e
// licito aqui. O escritorio sentinela continua so PESSOAS+DP; um segundo escritorio liga
// FERIAS (nunca FOLHA) e roda ASO + CAT + ferias + bloqueio + pendencias, provando que o
// bloco C anda sem FOLHA.
type Sessao = { cookie: string; csrf: string };

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorio: string;
let escritorios: string[];
let admin: Sessao;
let usuario: string;
let escritorioC: string;
let adminC: Sessao;
let usuarioC: string;
let vinculoC: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'get' | 'post',
  url: string,
  sessao: Sessao,
  corpo?: object,
) {
  const chamada = request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
  if (metodo === 'post') {
    return chamada.set('x-csrf-token', sessao.csrf).send(corpo ?? {});
  }
  return chamada;
}

beforeAll(async () => {
  const email = `dp-sem-folha-${randomUUID()}@teste.com`;
  const e = await criarEscritorio('DP Sem Folha');
  escritorios = [e];
  escritorio = e;
  usuario = (await criarUsuario(e, { nome: 'Adm', email, papel: 'ADMIN' })).id;
  await tenant.run(
    e,
    async (tx) => {
      const ator = { escritorioId: e, usuarioId: usuario };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'DP');
    },
    { usuarioId: usuario },
  );
  const emailC = `dp-sem-folha-c-${randomUUID()}@teste.com`;
  const c = await criarEscritorio('DP Sem Folha C');
  escritorios.push(c);
  escritorioC = c;
  usuarioC = (
    await criarUsuario(c, { nome: 'Adm C', email: emailC, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    c,
    async (tx) => {
      const ator = { escritorioId: c, usuarioId: usuarioC };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'FERIAS');
      await modulos.ligar(tx, ator, 'DP');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: c,
          nome: 'Empresa Sem Folha C',
          cnpj: '11222333000316',
        },
      });
      const pessoa = await tx.pessoa.create({
        data: { escritorioId: c, nome: 'Trabalhador Sem Folha C' },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId: c,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Operador',
          dataAdmissao: new Date('2024-02-01T00:00:00Z'),
          criadoPorId: usuarioC,
        },
      });
      vinculoC = vinculo.id;
    },
    { usuarioId: usuarioC },
  );
  app = await criarApp();
  admin = await entrar(email);
  adminC = await entrar(emailC);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('DP roda com so PESSOAS+DP', () => {
  it('so PESSOAS e DP estao ligados; o health do DP responde', async () => {
    const status = await tenant.run(escritorio, async (tx) => ({
      PESSOAS: await modulos.estaAtivo(tx, escritorio, 'PESSOAS'),
      DP: await modulos.estaAtivo(tx, escritorio, 'DP'),
      FOLHA: await modulos.estaAtivo(tx, escritorio, 'FOLHA'),
      FERIAS: await modulos.estaAtivo(tx, escritorio, 'FERIAS'),
    }));
    expect(status).toEqual({
      PESSOAS: true,
      DP: true,
      FOLHA: false,
      FERIAS: false,
    });
    const res = await enviar('get', '/dp/health', admin).expect(200);
    expect(res.body).toEqual({ modulo: 'DP' });
  });

  it('afastamento, checklist e pendencia funcionam sem FOLHA nem FERIAS', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const { empresaId, vinculoId, admissaoId } = await tenant.run(
      escritorio,
      async (tx) => {
        const empresa = await tx.empresaCliente.create({
          data: {
            escritorioId: escritorio,
            nome: 'Empresa Sem Folha',
            cnpj: '11222333000316',
          },
        });
        const pessoa = await tx.pessoa.create({
          data: { escritorioId: escritorio, nome: 'Trabalhador Sem Folha' },
        });
        const vinculo = await tx.vinculo.create({
          data: {
            escritorioId: escritorio,
            empresaClienteId: empresa.id,
            pessoaId: pessoa.id,
            cargo: 'Operador',
            dataAdmissao: new Date('2024-02-01T00:00:00Z'),
            criadoPorId: usuario,
          },
        });
        const admissao = await tx.admissao.create({
          data: {
            escritorioId: escritorio,
            empresaClienteId: empresa.id,
            pessoaId: pessoa.id,
            cargo: 'Operador',
            dataInicio: new Date(`${somarDias(hoje, -3)}T00:00:00Z`),
            status: 'COMPLETA',
            completaEm: new Date(`${somarDias(hoje, -3)}T12:00:00Z`),
            criadoPorId: usuario,
          },
        });
        return {
          empresaId: empresa.id,
          vinculoId: vinculo.id,
          admissaoId: admissao.id,
        };
      },
      { usuarioId: usuario },
    );
    expect(empresaId).toBeTruthy();

    // afastamento pela rota do DP, com prazo corrente vindo da tabela global
    await enviar('post', '/dp/afastamentos', admin, {
      vinculoId,
      especie: 'AUXILIO_DOENCA',
      inicio: somarDias(hoje, -20),
    }).expect(201);

    // checklist de admissao instanciado sob demanda pela rota de trabalho
    const lista = await enviar(
      'get',
      '/dp/checklists?evento=ADMISSAO',
      admin,
    ).expect(200);
    const item = (
      lista.body as { itens: { eventoId: string; passos: unknown[] }[] }
    ).itens.find((i) => i.eventoId === admissaoId);
    expect(item?.passos).toHaveLength(5);

    // as duas origens do DP aparecem no motor 18 sem ninguem do RH aceitar nada antes
    const sugeridos = await enviar('get', '/lembretes/sugeridos', admin).expect(
      200,
    );
    const origens = new Set(
      (sugeridos.body as { itens: { origem: string }[] }).itens.map(
        (i) => i.origem,
      ),
    );
    expect(origens.has('AFASTAMENTO_PRAZO')).toBe(true);
    expect(origens.has('CHECKLIST_PASSO_VENCIDO')).toBe(true);
  });
});

describe('bloco C de saude anda sem FOLHA (PESSOAS+DP+FERIAS)', () => {
  it('ASO, ferias, CAT, bloqueio duro e pendencias funcionam sem FOLHA', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const status = await tenant.run(escritorioC, async (tx) => ({
      FERIAS: await modulos.estaAtivo(tx, escritorioC, 'FERIAS'),
      DP: await modulos.estaAtivo(tx, escritorioC, 'DP'),
      FOLHA: await modulos.estaAtivo(tx, escritorioC, 'FOLHA'),
    }));
    expect(status).toEqual({ FERIAS: true, DP: true, FOLHA: false });

    await enviar('post', '/dp/asos', adminC, {
      vinculoId: vinculoC,
      tipo: 'ADMISSIONAL',
      realizadaEm: somarDias(hoje, -3),
      resultado: 'APTO',
      emissor: 'Dra. Marta Fontes',
    }).expect(201);

    await enviar('post', '/dp/afastamentos', adminC, {
      vinculoId: vinculoC,
      especie: 'AUXILIO_DOENCA',
      inicio: somarDias(hoje, -10),
    }).expect(201);

    // o bloqueio da task 11 vale sem FOLHA nenhuma, nos dois sentidos
    const bloqueio = await enviar('post', '/ausencias', adminC, {
      vinculoId: vinculoC,
      tipo: 'ATESTADO',
      inicio: somarDias(hoje, -5),
      fim: somarDias(hoje, 2),
    }).expect(409);
    expect((bloqueio.body as { message?: string }).message).toBe(
      'periodo ja coberto por afastamento',
    );
    const feriasSobreAberto = await enviar('post', '/ausencias', adminC, {
      vinculoId: vinculoC,
      tipo: 'FERIAS',
      inicio: somarDias(hoje, 30),
      fim: somarDias(hoje, 45),
    }).expect(409);
    expect((feriasSobreAberto.body as { message?: string }).message).toBe(
      'vinculo tem afastamento em andamento',
    );

    const cat = (
      await enviar('post', '/dp/cats', adminC, {
        vinculoId: vinculoC,
        ocorridoEm: `${hoje}T09:00`,
        tipo: 'TRABALHO',
        natureza: 'Queda de objeto na area de producao',
      }).expect(201)
    ).body as { prazoEnvio: string };
    expect(cat.prazoEnvio).toBeTruthy();

    const sugeridos = await enviar(
      'get',
      '/lembretes/sugeridos',
      adminC,
    ).expect(200);
    const origens = new Set(
      (sugeridos.body as { itens: { origem: string }[] }).itens.map(
        (i) => i.origem,
      ),
    );
    expect(origens.has('CAT_PRAZO')).toBe(true);

    const semAso = await enviar(
      'get',
      '/dp/saude/ativos-sem-aso',
      adminC,
    ).expect(200);
    const itens = (semAso.body as { itens: { vinculoId: string }[] }).itens;
    expect(itens.some((i) => i.vinculoId === vinculoC)).toBe(false);
  });
});
