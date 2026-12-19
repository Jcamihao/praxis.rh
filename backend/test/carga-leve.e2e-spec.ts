import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// Carga LEVE e honesta (docs/planos/admissoes.md, "teste de carga"): maquina fraca, Postgres
// com teto de 384m/0.5cpu — os numeros aqui sao referencia de comportamento (sem 5xx, sem
// colapso de cauda), NAO promessa de capacidade de producao. Tetos folgados de proposito.
// Rode isolado (pattern "carga-leve"): na suite completa os tetos competem com vizinhos.
// Mede o caminho quente de admissao: painel lido pelo analista e login (o hash de senha e o
// pico de CPU por request do sistema inteiro).
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `carga-adm-${sufixo}@escritorio.com`;
let A: string;
let app: NestExpressApplication;

const ler = (cookie: string, csrf: string, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', csrf);

type Medicao = {
  nome: string;
  total: number;
  p50: number;
  p95: number;
  max: number;
  erros5xx: number;
  codigos: Record<number, number>;
};

async function rajada(
  nome: string,
  fazer: () => Promise<{ status: number }>,
  concorrencia: number,
  total: number,
): Promise<Medicao> {
  const tempos: number[] = [];
  let erros5xx = 0;
  const codigos: Record<number, number> = {};
  const fila = Array.from({ length: total }, () => fazer);
  await Promise.all(
    Array.from({ length: concorrencia }, async () => {
      for (;;) {
        const tarefa = fila.shift();
        if (!tarefa) return;
        const inicio = performance.now();
        const res = await tarefa();
        tempos.push(performance.now() - inicio);
        codigos[res.status] = (codigos[res.status] ?? 0) + 1;
        // 503 do teto-hash e backpressure projetada, nao erro: vive so no histograma.
        if (res.status >= 500 && res.status !== 503) erros5xx += 1;
      }
    }),
  );
  const ord = [...tempos].sort((a, b) => a - b);
  // ceil - 1: com n pequeno, floor jogaria o "p95" no maximo da amostra.
  const pct = (q: number) =>
    ord[Math.min(ord.length - 1, Math.ceil(q * ord.length) - 1)];
  return {
    nome,
    total,
    p50: Math.round(pct(0.5)),
    p95: Math.round(pct(0.95)),
    max: Math.round(ord[ord.length - 1]),
    erros5xx,
    codigos,
  };
}

beforeAll(async () => {
  A = await criarEscritorio(`CARGA-${sufixo}`);
  const admA = (
    await criarUsuario(A, { nome: 'Adm', email: emailAdm, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    A,
    async (tx) => {
      for (const m of ['PESSOAS', 'ADMISSAO']) {
        await modulos.ligar(tx, { escritorioId: A, usuarioId: admA }, m);
      }
    },
    { usuarioId: admA },
  );
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A]);
  await prisma.$disconnect();
});

describe('carga leve: painel de admissoes e login', () => {
  it('40 GETs do painel com 10 em paralelo: zero 5xx, cauda sob teto de maquina fraca', async () => {
    const res = await login(app, emailAdm).expect(200);
    const cookie = cookiesSessao(res);
    const csrf = csrfDe(res);
    const med = await rajada(
      'GET /admissoes',
      () => ler(cookie, csrf, '/admissoes'),
      10,
      40,
    );
    console.log('carga', JSON.stringify(med));
    expect(med.erros5xx).toBe(0);
    expect(med.p95).toBeLessThan(5000);
  }, 120000);

  it('10 logins com 2 em paralelo (teto por IP do design): zero 5xx', async () => {
    const med = await rajada(
      'POST /auth/login (dentro do teto)',
      () => login(app, emailAdm),
      2,
      10,
    );
    console.log('carga', JSON.stringify(med));
    expect(med.erros5xx).toBe(0);
    // Hash de senha e caro por design; o teto so flaga colapso, nao desempenho.
    expect(med.p95).toBeLessThan(30000);
  }, 180000);

  it('rajada acima do teto: 503 com Retry-After (backpressure projetada), nunca 500', async () => {
    // Design do teto-hash: maximo 2 hashes simultaneos por IP; o resto toma 503 na hora
    // em vez de enfileirar e travar o threadpool. Supertest e um IP so, entao 6 em
    // paralelo estoura o teto de proposito. 503 com Retry-After e o sistema funcionando.
    const med = await rajada(
      'POST /auth/login (acima do teto)',
      () => login(app, emailAdm),
      6,
      12,
    );
    console.log('carga', JSON.stringify(med));
    for (const codigo of Object.keys(med.codigos).map(Number)) {
      expect([200, 503]).toContain(codigo);
    }
    expect(med.codigos[503] ?? 0).toBeGreaterThan(0);
    // O 503 so e honesto se disser quando voltar (Retry-After: 1, igual ao interceptor).
    const comRetry = await Promise.all(
      Array.from({ length: 8 }, () => login(app, emailAdm)),
    );
    const recusados = comRetry.filter((r) => r.status === 503);
    expect(recusados.length).toBeGreaterThan(0);
    for (const r of recusados) {
      expect(r.headers['retry-after']).toBe('1');
    }
  }, 180000);
});
