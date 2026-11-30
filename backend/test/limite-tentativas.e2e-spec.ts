import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  login,
  ORIGEM_TESTE,
  prisma,
  SENHA_TESTE,
} from './auth-fixtures';

// Limite de falhas (5 por e-mail, 20 por IP, 15 min) e teto de bcrypt em andamento (8 total, 2 por IP).
// Cada teste sobe um app novo: os contadores vivem na instancia, entao nada vaza entre testes.
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana-lim${sufixo}@escritorio.com`;
const emailBeto = `beto-lim${sufixo}@escritorio.com`;
const emailInativo = `inativo-lim${sufixo}@escritorio.com`;

let escritorio: string;
let app: NestExpressApplication;

beforeAll(async () => {
  escritorio = await criarEscritorio(`Lim-${sufixo}`);
  await criarUsuario(escritorio, { nome: 'Ana', email: emailAna });
  await criarUsuario(escritorio, { nome: 'Beto', email: emailBeto });
  await criarUsuario(escritorio, {
    nome: 'Inativo',
    email: emailInativo,
    ativo: false,
  });
});

beforeEach(async () => {
  app = await criarApp();
});

afterEach(async () => {
  await app.close();
});

afterAll(async () => {
  await apagarEscritorios([escritorio]);
  await prisma.$disconnect();
});

// Falha `n` vezes com o mesmo e-mail e a senha dada; devolve as respostas.
async function falhar(email: string, n: number, senha = 'senha-errada-99') {
  const respostas = [];
  for (let i = 0; i < n; i++) {
    respostas.push(await login(app, email, senha));
  }
  return respostas;
}

describe('limite de falhas por e-mail', () => {
  it('a 6a falha do mesmo e-mail devolve 429 com Retry-After (5 falhas antes)', async () => {
    const primeiras = await falhar(emailAna, 5);
    primeiras.forEach((r) => expect(r.status).toBe(401));
    const sexta = await login(app, emailAna, 'senha-errada-99');
    expect(sexta.status).toBe(429);
    const espera = Number(sexta.headers['retry-after']);
    expect(espera).toBeGreaterThan(0);
    expect(espera).toBeLessThanOrEqual(15 * 60);
  });

  it('com o e-mail bloqueado, a senha certa tambem recebe 429', async () => {
    await falhar(emailAna, 5);
    const certa = await login(app, emailAna, SENHA_TESTE);
    expect(certa.status).toBe(429);
    expect(certa.headers['retry-after']).toBeDefined();
  });

  it('falhas de um e-mail nao bloqueiam outro', async () => {
    await falhar(emailAna, 6);
    await login(app, emailBeto, SENHA_TESTE).expect(200);
  });

  it('e-mail com maiusculas conta no mesmo contador (normalizado)', async () => {
    const maiusculo = `ANA-LIM${sufixo}@escritorio.com`;
    await falhar(maiusculo, 5);
    const minusculo = await login(app, emailAna, 'senha-errada-99');
    expect(minusculo.status).toBe(429);
  });

  it('6a falha com caixa diferente (5 minusculas antes) tambem devolve 429', async () => {
    await falhar(emailBeto, 5);
    const maiuscula = await login(
      app,
      `BETO-LIM${sufixo}@escritorio.com`,
      'senha-errada-99',
    );
    expect(maiuscula.status).toBe(429);
  });

  it('conta as falhas de e-mail inexistente', async () => {
    const inexistente = `nao-existe${sufixo}@escritorio.com`;
    await falhar(inexistente, 5);
    const sexta = await login(app, inexistente, 'senha-errada-99');
    expect(sexta.status).toBe(429);
  });

  it('conta as falhas de usuario inativo (mesmo com a senha certa)', async () => {
    await falhar(emailInativo, 5, SENHA_TESTE);
    const sexta = await login(app, emailInativo, SENHA_TESTE);
    expect(sexta.status).toBe(429);
  });
});

describe('limite de falhas por IP', () => {
  it('a 21a tentativa do mesmo IP devolve 429 (20 falhas com e-mails diferentes antes)', async () => {
    for (let i = 0; i < 20; i++) {
      const r = await login(
        app,
        `ip-${i}-${sufixo}@escritorio.com`,
        'x-errada',
      );
      expect(r.status).toBe(401);
    }
    const vigesimaPrimeira = await login(
      app,
      `ip-21-${sufixo}@escritorio.com`,
      'x-errada',
    );
    expect(vigesimaPrimeira.status).toBe(429);
    expect(Number(vigesimaPrimeira.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('limite sem confiar em cabecalho do cliente', () => {
  it('X-Forwarded-For forjado nao zera o limite por IP (sem trust proxy)', async () => {
    for (let i = 0; i < 20; i++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', ORIGEM_TESTE)
        .set('X-Forwarded-For', `198.51.100.${i}`)
        .send({ email: `xff-${i}-${sufixo}@escritorio.com`, senha: 'x-errada' })
        .expect(401);
    }
    const r = await request(app.getHttpServer())
      .post('/auth/login')
      .set('Origin', ORIGEM_TESTE)
      .set('X-Forwarded-For', '203.0.113.99')
      .send({ email: `xff-novo-${sufixo}@escritorio.com`, senha: 'x-errada' });
    expect(r.status).toBe(429);
  });

  it('429 responde antes do bcrypt (bloqueado nao gasta hash)', async () => {
    await falhar(emailAna, 5);
    const spy = jest.spyOn(bcrypt, 'compare');
    try {
      await login(app, emailAna, SENHA_TESTE).expect(429);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('rajada paralela do mesmo e-mail e IP: nunca 500, no maximo 6 passam (5 + 1 em andamento), resto 503/429', async () => {
    const inexistente = `rajada${sufixo}@escritorio.com`;
    const respostas = await Promise.all(
      Array.from({ length: 12 }, () => login(app, inexistente, 'x-errada')),
    );
    const status = respostas.map((r) => r.status);
    status.forEach((s) => expect([401, 429, 503]).toContain(s));
    expect(status.filter((s) => s === 401).length).toBeLessThanOrEqual(6);
    expect(status.filter((s) => s === 503).length).toBeGreaterThan(0);
    respostas
      .filter((r) => r.status === 503)
      .forEach((r) => expect(r.headers['retry-after']).toBe('1'));
  });
});

describe('teto de bcrypt em andamento', () => {
  it('2 em andamento no mesmo IP: a 3a recebe 503 com Retry-After: 1', async () => {
    const original = bcrypt.compare;
    let soltar: () => void = () => undefined;
    const portao = new Promise<void>((ok) => (soltar = ok));
    // Compare "preso" no portao: as duas primeiras vagas ficam ocupadas ate soltar().
    const preso = async (a: string, b: string) => {
      await portao;
      return original(a, b);
    };
    const spy = jest
      .spyOn(bcrypt, 'compare')
      .mockImplementation(preso as never);
    try {
      // .then dispara a requisicao (supertest so envia ao ser aguardado).
      const p1 = login(app, emailAna, 'senha-errada-99').then((r) => r);
      const p2 = login(app, emailAna, 'senha-errada-99').then((r) => r);
      // Espera as duas entrarem no bcrypt (presas no portao) antes de mandar a terceira.
      for (let i = 0; i < 500 && spy.mock.calls.length < 2; i++) {
        await new Promise((ok) => setTimeout(ok, 5));
      }
      const terceira = await login(app, emailAna, 'senha-errada-99');
      expect(terceira.status).toBe(503);
      expect(terceira.headers['retry-after']).toBe('1');
      soltar();
      expect((await p1).status).toBe(401);
      expect((await p2).status).toBe(401);
    } finally {
      soltar();
      spy.mockRestore();
    }
  });
  it('8 em andamento no total (IPs diferentes): a 9a recebe 503 com Retry-After: 1', async () => {
    // So no teste: confia no X-Forwarded-For para simular 9 IPs de origem diferentes.
    (
      app.getHttpAdapter().getInstance() as unknown as {
        set: (k: string, v: unknown) => void;
      }
    ).set('trust proxy', true);
    const original = bcrypt.compare;
    let soltar: () => void = () => undefined;
    const portao = new Promise<void>((ok) => (soltar = ok));
    const preso = async (a: string, b: string) => {
      await portao;
      return original(a, b);
    };
    const spy = jest
      .spyOn(bcrypt, 'compare')
      .mockImplementation(preso as never);
    const de = (n: number) =>
      request(app.getHttpServer())
        .post('/auth/login')
        .set('Origin', ORIGEM_TESTE)
        .set('X-Forwarded-For', `198.51.100.${n}`)
        .send({
          email: `teto-${n}-${sufixo}@escritorio.com`,
          senha: 'x-errada',
        });
    try {
      const presas = Array.from({ length: 8 }, (_, i) =>
        de(i + 1).then((r) => r),
      );
      for (let i = 0; i < 500 && spy.mock.calls.length < 8; i++) {
        await new Promise((ok) => setTimeout(ok, 5));
      }
      expect(spy.mock.calls.length).toBe(8);
      const nona = await de(9);
      expect(nona.status).toBe(503);
      expect(nona.headers['retry-after']).toBe('1');
      soltar();
      for (const r of await Promise.all(presas)) expect(r.status).toBe(401);
    } finally {
      soltar();
      spy.mockRestore();
    }
  });
});
