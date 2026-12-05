import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  cookiesSessao,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// Corrida dos pedidos de ausencia. Aprovar, recusar e criar travam o vinculo (SELECT ... FOR UPDATE):
// so uma decisao vence e a outra recebe 409.
const sufixo = randomUUID().slice(0, 8);
const email = `corrida-ped-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());
let ESC: string;
let usuarioId: string;
let empresaId: string;
let app: NestExpressApplication;
let cookie: string[];
let csrf: string;

async function vinculoNovo(): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    ESC,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId: ESC, nome: 'Corrida' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId: ESC,
          pessoaId,
          empresaClienteId: empresaId,
          cargo: 'Analista',
          dataAdmissao: new Date('2024-01-15T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

const post = (rota: string) =>
  request(app.getHttpServer())
    .post(rota)
    .set('Cookie', cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', csrf);

async function pedidoNovo(vinculoId: string): Promise<string> {
  const res = await post('/ausencias/pedidos')
    .send({
      vinculoId,
      tipo: 'ATESTADO',
      inicio: '2025-03-10',
      fim: '2025-03-12',
    })
    .expect(201);
  return (res.body as { id: string }).id;
}

beforeAll(async () => {
  ESC = await criarEscritorio(`CP-${sufixo}`);
  usuarioId = (await criarUsuario(ESC, { nome: 'Adm', email, papel: 'ADMIN' }))
    .id;
  empresaId = randomUUID();
  await tenant.run(
    ESC,
    async (tx) => {
      await tx.empresaCliente.create({
        data: {
          id: empresaId,
          escritorioId: ESC,
          nome: 'E',
          cnpj: '11222333000181',
        },
      });
      await modulos.ligar(tx, { escritorioId: ESC, usuarioId }, 'PESSOAS');
      await modulos.ligar(tx, { escritorioId: ESC, usuarioId }, 'FERIAS');
    },
    { usuarioId },
  );
  app = await criarApp();
  const res = await login(app, email).expect(200);
  cookie = cookiesSessao(res);
  csrf = csrfDe(res);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([ESC]);
  await prisma.$disconnect();
});

describe('corrida de pedidos de ausencia', () => {
  it('aprovar x recusar simultaneos: um 200 e um 409, e o banco guarda a decisao do vencedor (5 rodadas)', async () => {
    for (let rodada = 0; rodada < 5; rodada++) {
      const id = await pedidoNovo(await vinculoNovo());
      const [aprovar, recusar] = await Promise.all([
        post(`/ausencias/${id}/aprovar`).send(),
        post(`/ausencias/${id}/recusar`).send({ motivo: 'corrida' }),
      ]);
      expect([aprovar.status, recusar.status].sort()).toEqual([200, 409]);
      const linha = await tenant.run(ESC, (tx) =>
        tx.ausencia.findUniqueOrThrow({ where: { id } }),
      );
      expect(linha.situacao).toBe(
        aprovar.status === 200 ? 'REGISTRADA' : 'RECUSADA',
      );
      expect(linha.motivoRecusa !== null).toBe(recusar.status === 200);
    }
  });

  it('aprovar x lancar ausencia direta no mesmo periodo: so um ocupa o vinculo, o outro recebe 409 (5 rodadas)', async () => {
    for (let rodada = 0; rodada < 5; rodada++) {
      const vinculoId = await vinculoNovo();
      const id = await pedidoNovo(vinculoId);
      const [aprovar, direta] = await Promise.all([
        post(`/ausencias/${id}/aprovar`).send(),
        post('/ausencias').send({
          vinculoId,
          tipo: 'ATESTADO',
          inicio: '2025-03-11',
          fim: '2025-03-13',
        }),
      ]);
      expect([aprovar.status, direta.status].sort()).toEqual(
        aprovar.status === 200 ? [200, 409] : [201, 409],
      );
      const ocupando = await tenant.run(ESC, (tx) =>
        tx.ausencia.count({
          where: { vinculoId, situacao: { in: ['PREVISTA', 'REGISTRADA'] } },
        }),
      );
      expect(ocupando).toBe(1);
    }
  });

  it('dois aprovar simultaneos do mesmo pedido: os dois 200 (idempotente) e uma so decisao gravada', async () => {
    const id = await pedidoNovo(await vinculoNovo());
    const [a, b] = await Promise.all([
      post(`/ausencias/${id}/aprovar`).send(),
      post(`/ausencias/${id}/aprovar`).send(),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const auditorias = await tenant.run(ESC, (tx) =>
      tx.auditoria.count({
        where: { alvo: `Ausencia:${id}`, acao: 'APROVOU' },
      }),
    );
    expect(auditorias).toBe(1);
  });
});
