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

// Corrida: dois POST simultaneos de ausencia no MESMO vinculo e MESMO periodo. So um vence (201); o outro, 409.
// Prova que o lock do vinculo (SELECT ... FOR UPDATE) fecha a janela entre checar e gravar.
const sufixo = randomUUID().slice(0, 8);
const email = `corrida-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());
let ESC: string;
let usuarioId: string;
let empresaId: string;
let app: NestExpressApplication;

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

beforeAll(async () => {
  ESC = await criarEscritorio(`CR-${sufixo}`);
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
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([ESC]);
  await prisma.$disconnect();
});

describe('corrida de sobreposicao', () => {
  it('dois POST simultaneos no mesmo periodo: um 201 e um 409 (repetido 5 vezes com vinculos novos)', async () => {
    const res = await login(app, email).expect(200);
    const cookie = cookiesSessao(res);
    const csrf = csrfDe(res);
    const disparar = (vinculoId: string) =>
      request(app.getHttpServer())
        .post('/ausencias')
        .set('Cookie', cookie)
        .set('Origin', ORIGEM_TESTE)
        .set('x-csrf-token', csrf)
        .send({
          vinculoId,
          tipo: 'ATESTADO',
          inicio: '2025-03-10',
          fim: '2025-03-12',
        });

    for (let rodada = 0; rodada < 5; rodada++) {
      const vinculo = await vinculoNovo();
      const [a, b] = await Promise.all([disparar(vinculo), disparar(vinculo)]);
      expect([a.status, b.status].sort()).toEqual([201, 409]);
    }
  });

  it('periodos disjuntos no mesmo vinculo, simultaneos: os dois 201', async () => {
    const res = await login(app, email).expect(200);
    const cookie = cookiesSessao(res);
    const csrf = csrfDe(res);
    const vinculo = await vinculoNovo();
    const disparar = (inicio: string, fim: string) =>
      request(app.getHttpServer())
        .post('/ausencias')
        .set('Cookie', cookie)
        .set('Origin', ORIGEM_TESTE)
        .set('x-csrf-token', csrf)
        .send({ vinculoId: vinculo, tipo: 'FALTA', inicio, fim });
    const [a, b] = await Promise.all([
      disparar('2025-04-01', '2025-04-02'),
      disparar('2025-04-03', '2025-04-04'),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
  });
});
