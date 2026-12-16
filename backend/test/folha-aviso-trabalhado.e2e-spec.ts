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

type AtorTeste = { escritorioId: string; usuarioId: string; email: string };
type Sessao = { cookie: string; csrf: string };
type Consolidado = {
  consolidacoes: { vinculoId: string; dados: Record<string, unknown> }[];
};

const modulos = new ModulosService(new AuditoriaService());
const escritorios: string[] = [];
let app: NestExpressApplication;

async function criarAtor(): Promise<AtorTeste> {
  const escritorioId = await criarEscritorio('Aviso trabalhado');
  escritorios.push(escritorioId);
  const email = `aviso-${escritorioId}@teste.com`;
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Usuário de Folha',
    email,
    papel: 'ADMIN',
  });
  const ator = { escritorioId, usuarioId: usuario.id, email };
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'PONTO');
      await modulos.ligar(tx, ator, 'FERIAS');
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

function enviar(url: string, sessao: Sessao) {
  return request(app.getHttpServer())
    .post(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send({});
}

beforeAll(async () => {
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('aviso trabalhado na consolidacao: dia 13 conta, 14 a 20 abonam, reducao e banco de horas batem entre meses', async () => {
  const ator = await criarAtor();
  const sessao = await entrar(ator.email);
  const { escritorioId, usuarioId } = ator;
  const dia = (texto: string) => new Date(`${texto}T00:00:00Z`);

  const { vinculos, empresaClienteId } = await tenant.run(
    escritorioId,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId, nome: 'Empresa', cnpj: '11222333000182' },
      });
      const criar = async (nome: string, marcacoes: [string, number][]) => {
        const pessoa = await tx.pessoa.create({ data: { escritorioId, nome } });
        const vinculo = await tx.vinculo.create({
          data: {
            escritorioId,
            empresaClienteId: empresa.id,
            pessoaId: pessoa.id,
            cargo: 'Analista',
            dataAdmissao: dia('2026-01-01'),
            criadoPorId: usuarioId,
          },
        });
        for (const [data, saida] of marcacoes) {
          await tx.marcacaoPonto.create({
            data: {
              escritorioId,
              vinculoId: vinculo.id,
              dia: dia(data),
              entrada: 540,
              saida,
              origem: 'MANUAL',
              criadoPorId: usuarioId,
            },
          });
        }
        for (const falta of ['2026-03-13', '2026-03-16']) {
          await tx.ausencia.create({
            data: {
              escritorioId,
              vinculoId: vinculo.id,
              tipo: 'FALTA',
              inicio: dia(falta),
              fim: dia(falta),
              situacao: 'REGISTRADA',
              criadoPorId: usuarioId,
            },
          });
        }
        return vinculo.id;
      };
      return {
        vinculos: {
          comAviso: await criar('Com aviso', [['2026-03-02', 1020]]),
          semAviso: await criar('Sem aviso', [['2026-03-02', 1020]]),
          indenizado: await criar('Indenizado', [['2026-03-02', 1020]]),
          duas: await criar('Duas horas', [
            ['2026-03-02', 1020],
            ['2026-03-12', 900],
          ]),
        },
        empresaClienteId: empresa.id,
      };
    },
    { usuarioId },
  );

  await tenant.run(
    escritorioId,
    async (tx) => {
      const aviso = (vinculoId: string, tipo: string, reducao: string) =>
        tx.avisoPrevio.create({
          data: {
            escritorioId,
            vinculoId,
            tipo,
            inicio: dia('2026-03-10'),
            fim: dia('2026-03-20'),
            reducao,
            criadoPorId: usuarioId,
          },
        });
      await aviso(vinculos.comAviso, 'TRABALHADO', 'SETE_DIAS_CORRIDOS');
      await aviso(vinculos.indenizado, 'INDENIZADO', 'NENHUMA');
      await aviso(vinculos.duas, 'TRABALHADO', 'DUAS_HORAS_POR_DIA');
    },
    { usuarioId },
  );

  const consolidar = async (mes: number) => {
    const competencia = await request(app.getHttpServer())
      .post('/folha/competencias')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', sessao.cookie)
      .set('x-csrf-token', sessao.csrf)
      .send({ empresaClienteId, ano: 2026, mes })
      .expect(201);
    const id = (competencia.body as { id: string }).id;
    const res = await enviar(
      `/folha/competencias/${id}/consolidar`,
      sessao,
    ).expect(201);
    return new Map(
      (res.body as Consolidado).consolidacoes.map((l) => [
        l.vinculoId,
        l.dados,
      ]),
    );
  };

  const marco = await consolidar(3);
  expect(marco.get(vinculos.comAviso)).toMatchObject({
    faltasInjustificadas: 1,
  });
  expect(marco.get(vinculos.semAviso)).toMatchObject({
    faltasInjustificadas: 2,
  });
  expect(marco.get(vinculos.indenizado)).toMatchObject({
    faltasInjustificadas: 2,
  });
  expect(marco.get(vinculos.duas)).toMatchObject({
    faltasInjustificadas: 2,
    bancoHorasMinutos: 0,
  });

  const abril = await consolidar(4);
  expect(abril.get(vinculos.duas)).toMatchObject({ bancoHorasMinutos: 0 });
});
