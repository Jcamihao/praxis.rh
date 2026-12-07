import { PessoasService } from '../src/pessoas/pessoas.service';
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

const sufixo = randomUUID().slice(0, 8);
const emails = ['a', 'b', 'analista', 'sem-modulo'].map(
  (x) => `${x}-${sufixo}@teste.local`,
);
let a: string;
let b: string;
let d: string;
let app: NestExpressApplication;
let adminAId: string;
let adminBId: string;
const corpo = {
  ativo: true,
  canal: 'EMAIL',
  dias: [7, 3, 1],
  repetirACadaDias: 2,
  hora: '09:00',
};

beforeAll(async () => {
  a = await criarEscritorio(`A-${sufixo}`);
  b = await criarEscritorio(`B-${sufixo}`);
  d = await criarEscritorio(`D-${sufixo}`);
  const admA = await criarUsuario(a, {
    nome: 'Admin A',
    email: emails[0],
    papel: 'ADMIN',
  });
  const admB = await criarUsuario(b, {
    nome: 'Admin B',
    email: emails[1],
    papel: 'ADMIN',
  });
  adminAId = admA.id;
  adminBId = admB.id;
  await criarUsuario(a, {
    nome: 'Analista',
    email: emails[2],
    papel: 'ANALISTA',
  });
  await criarUsuario(d, { nome: 'Admin D', email: emails[3], papel: 'ADMIN' });
  const modulos = new ModulosService(new AuditoriaService());
  for (const [id, adm] of [
    [a, admA],
    [b, admB],
  ] as const) {
    await tenant.run(
      id,
      (tx) =>
        modulos.ligar(tx, { escritorioId: id, usuarioId: adm.id }, 'PESSOAS'),
      { usuarioId: adm.id },
    );
    await tenant.run(
      id,
      (tx) =>
        modulos.ligar(tx, { escritorioId: id, usuarioId: adm.id }, 'ADMISSAO'),
      { usuarioId: adm.id },
    );
  }
  app = await criarApp();
});

afterAll(async () => {
  if (app) await app.close();
  await apagarEscritorios([a, b, d].filter(Boolean));
  await prisma.$disconnect();
});

async function sessao(email: string) {
  const r = await login(app, email).expect(200);
  return { cookie: cookiesSessao(r), csrf: csrfDe(r) };
}

describe('configuração de lembretes', () => {
  it('restringe a rota a administradores com módulo contratado', async () => {
    await request(app.getHttpServer())
      .get('/configuracao-lembretes')
      .expect(401);
    for (const email of [emails[2], emails[3]]) {
      const s = await sessao(email);
      await request(app.getHttpServer())
        .get('/configuracao-lembretes')
        .set('Cookie', s.cookie)
        .expect(403);
      await request(app.getHttpServer())
        .put('/configuracao-lembretes')
        .set('Cookie', s.cookie)
        .set('Origin', ORIGEM_TESTE)
        .set('x-csrf-token', s.csrf)
        .send(corpo)
        .expect(403);
    }
  });

  it('salva por escritório, valida dados e registra auditoria', async () => {
    const sa = await sessao(emails[0]);
    const sb = await sessao(emails[1]);
    const url = '/configuracao-lembretes';
    await request(app.getHttpServer())
      .put(url)
      .set('Cookie', sa.cookie)
      .set('Origin', ORIGEM_TESTE)
      .set('x-csrf-token', sa.csrf)
      .send({ ...corpo, dias: [1, 1] })
      .expect(400);
    await request(app.getHttpServer())
      .put(url)
      .set('Cookie', sa.cookie)
      .set('Origin', ORIGEM_TESTE)
      .set('x-csrf-token', sa.csrf)
      .send(corpo)
      .expect(200);
    const resultadoA = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', sa.cookie)
      .expect(200);
    expect(resultadoA.body).toEqual(corpo);
    const resultadoB = await request(app.getHttpServer())
      .get(url)
      .set('Cookie', sb.cookie)
      .expect(200);
    expect(resultadoB.body).toEqual({ ...corpo, ativo: false });
    expect(await prisma.configLembreteAdmissao.findMany()).toEqual([]);
    const auditoria = await tenant.run(a, (tx) =>
      tx.auditoria.findMany({ where: { alvo: 'ConfigLembreteAdmissao' } }),
    );
    expect(auditoria.map((item) => item.acao)).toEqual(['ALTEROU']);
  });
});

describe('início e histórico de admissões', () => {
  it('retorna indicadores e histórico apenas do escritório, com controle de acesso', async () => {
    for (const [esc, admin, nome] of [
      [a, adminAId, 'Pessoa A'],
      [b, adminBId, 'Pessoa B'],
    ] as const) {
      const pessoa = await app.get(PessoasService).criar(esc, admin, nome);
      const empresaId = randomUUID();
      const admissaoId = randomUUID();
      await tenant.run(esc, async (tx) => {
        await tx.empresaCliente.create({
          data: {
            id: empresaId,
            escritorioId: esc,
            nome: `Empresa ${nome}`,
            cnpj: '11222333000181',
          },
        });
        await tx.admissao.create({
          data: {
            id: admissaoId,
            escritorioId: esc,
            empresaClienteId: empresaId,
            pessoaId: pessoa.id,
            cargo: 'Analista',
            dataInicio: new Date('2020-01-01T00:00:00Z'),
            status: 'AGUARDANDO_CANDIDATO',
            criadoPorId: admin,
          },
        });
        await tx.lembreteAdmissaoEnviado.create({
          data: {
            escritorioId: esc,
            admissaoId,
            descricao: 'Documentos pendentes',
            canal: 'EMAIL',
            resultado: 'ENVIADO',
          },
        });
        await tx.lembreteAdmissaoEnviado.create({
          data: {
            escritorioId: esc,
            admissaoId,
            descricao: 'Aviso antigo',
            canal: 'EMAIL',
            resultado: 'ENVIADO',
            enviadoEm: new Date('2020-01-01T00:00:00Z'),
          },
        });
      });
    }
    const sa = await sessao(emails[0]);
    const sb = await sessao(emails[1]);
    const analista = await sessao(emails[2]);
    const semModulo = await sessao(emails[3]);
    await request(app.getHttpServer()).get('/admissoes/inicio').expect(401);
    await request(app.getHttpServer())
      .get('/admissoes/inicio')
      .set('Cookie', semModulo.cookie)
      .expect(403);
    const inicio = await request(app.getHttpServer())
      .get('/admissoes/inicio')
      .set('Cookie', analista.cookie)
      .expect(200);
    expect(inicio.headers['cache-control']).toBe('no-store');
    expect(inicio.body).toMatchObject({
      total: 1,
      indicadores: { abertas: 1, atrasadas: 1 },
      fila: [{ pessoaNome: 'Pessoa A' }],
      empresas: [{ nome: 'Empresa Pessoa A', abertas: 1, atrasadas: 1 }],
    });
    const inicioB = await request(app.getHttpServer())
      .get('/admissoes/inicio')
      .set('Cookie', sb.cookie)
      .expect(200);
    expect(inicioB.body).toMatchObject({
      total: 1,
      fila: [{ pessoaNome: 'Pessoa B' }],
    });
    await request(app.getHttpServer()).get('/lembretes-enviados').expect(401);
    await request(app.getHttpServer())
      .get('/lembretes-enviados')
      .set('Cookie', analista.cookie)
      .expect(403);
    await request(app.getHttpServer())
      .get('/lembretes-enviados')
      .set('Cookie', semModulo.cookie)
      .expect(403);
    for (const filtro of ['abertas', 'atrasadas']) {
      const lista = await request(app.getHttpServer())
        .get(`/admissoes?filtro=${filtro}`)
        .set('Cookie', sa.cookie)
        .expect(200);
      expect(lista.body).toMatchObject({
        total: 1,
        itens: [{ pessoaNome: 'Pessoa A' }],
      });
    }
    for (const filtro of ['em7', 'conferir']) {
      const lista = await request(app.getHttpServer())
        .get(`/admissoes?filtro=${filtro}`)
        .set('Cookie', sa.cookie)
        .expect(200);
      expect(lista.body).toMatchObject({ total: 0, itens: [] });
    }
    await request(app.getHttpServer())
      .get('/admissoes?filtro=invalido')
      .set('Cookie', sa.cookie)
      .expect(400);
    const historico = await request(app.getHttpServer())
      .get('/lembretes-enviados')
      .set('Cookie', sa.cookie)
      .expect(200);
    expect(historico.headers['cache-control']).toBe('no-store');
    expect(historico.body).toMatchObject({
      total: 1,
      itens: [
        {
          pessoaNome: 'Pessoa A',
          empresaNome: 'Empresa Pessoa A',
          resultado: 'ENVIADO',
        },
      ],
    });
    const historicoB = await request(app.getHttpServer())
      .get('/lembretes-enviados')
      .set('Cookie', sb.cookie)
      .expect(200);
    expect(historicoB.body).toMatchObject({
      total: 1,
      itens: [{ pessoaNome: 'Pessoa B' }],
    });
    await request(app.getHttpServer())
      .get('/lembretes-enviados?limite=51')
      .set('Cookie', sa.cookie)
      .expect(400);
  });
});
