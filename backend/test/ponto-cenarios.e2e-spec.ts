import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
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

// Cenarios de ponta a ponta do PONTO: saldo, pendencias, ausencias, desligamento e PUT concorrente.
// Datas relativas a hoje (Sao Paulo); o teste nao depende do dia em que roda.
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `adm-pc-${sufixo}@escritorio.com`;
const emailAna = `ana-pc-${sufixo}@escritorio.com`;
const emailAdmB = `adm-pcb-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());
let A: string;
let B: string;
let admA: string;
let admB: string;
let empresaA: string;
let empresaB: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}
const enviar = (
  metodo: 'post' | 'put' | 'delete',
  s: Sessao,
  caminho: string,
  corpo?: unknown,
) => {
  const req = request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);
  return corpo === undefined ? req : req.send(corpo as object);
};
const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

function diaMais(n: number): string {
  const d = new Date(`${hojeEmSaoPaulo()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const semana = (dia: string) => new Date(`${dia}T00:00:00Z`).getUTCDay();
const data = (dia: string) => new Date(`${dia}T00:00:00Z`);

async function vinculoDe(
  esc: string,
  usuarioId: string,
  empresaClienteId: string,
  admissao: string,
  desligamento?: string,
) {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    esc,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId: esc, nome: 'Pessoa de teste' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId: esc,
          pessoaId,
          empresaClienteId,
          cargo: 'Analista',
          dataAdmissao: data(admissao),
          dataDesligamento: desligamento ? data(desligamento) : null,
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

async function ausencia(
  vinculoId: string,
  tipo: string,
  dia: string,
  situacao = 'REGISTRADA',
) {
  await tenant.run(A, (tx) =>
    tx.ausencia.create({
      data: {
        escritorioId: A,
        vinculoId,
        tipo,
        inicio: data(dia),
        fim: data(dia),
        situacao,
        canceladoEm: situacao === 'CANCELADA' ? new Date() : null,
        criadoPorId: admA,
      },
    }),
  );
}

beforeAll(async () => {
  A = await criarEscritorio(`PCA-${sufixo}`);
  B = await criarEscritorio(`PCB-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana', email: emailAna });
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdm, papel: 'ADMIN' })
  ).id;
  admB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaA,
        escritorioId: A,
        nome: 'EA',
        cnpj: '11222333000181',
      },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaB,
        escritorioId: B,
        nome: 'EB',
        cnpj: '11222333000181',
      },
    }),
  );
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'FERIAS', 'PONTO']],
    [B, admB, ['PESSOAS', 'PONTO']],
  ] as const) {
    await tenant.run(
      esc,
      async (tx) => {
        for (const m of mods)
          await modulos.ligar(tx, { escritorioId: esc, usuarioId: usu }, m);
      },
      { usuarioId: usu },
    );
  }
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('desligamento e ausencias', () => {
  it('dia depois do desligamento = 400; o proprio dia do desligamento = 200', async () => {
    const v = await vinculoDe(A, admA, empresaA, diaMais(-40), diaMais(-10));
    const s = await sessaoDe(emailAdm);
    const r = await enviar('put', s, `/ponto/${v}/${diaMais(-5)}`, {
      entrada: '09:00',
    }).expect(400);
    expect(corpoDe(r).message).toBe('dia fora do vinculo');
    await enviar('put', s, `/ponto/${v}/${diaMais(-10)}`, {
      entrada: '09:00',
    }).expect(200);
  });

  it('FERIAS, LICENCA e ATESTADO impedem (409); FALTA, OUTRO e FERIAS cancelada nao', async () => {
    const v = await vinculoDe(A, admA, empresaA, diaMais(-40));
    const s = await sessaoDe(emailAdm);
    const casos: [string, string, number][] = [
      ['FERIAS', 'REGISTRADA', 409],
      ['LICENCA', 'REGISTRADA', 409],
      ['ATESTADO', 'REGISTRADA', 409],
      ['FALTA', 'REGISTRADA', 200],
      ['OUTRO', 'REGISTRADA', 200],
      ['FERIAS', 'CANCELADA', 200],
    ];
    let n = 20;
    for (const [tipo, situacao, esperado] of casos) {
      const dia = diaMais(-n++);
      await ausencia(v, tipo, dia, situacao);
      const r = await enviar('put', s, `/ponto/${v}/${dia}`, {
        entrada: '09:00',
      });
      expect({ tipo, situacao, status: r.status }).toEqual({
        tipo,
        situacao,
        status: esperado,
      });
      if (esperado === 409)
        expect(corpoDe(r).message).toBe('dia coberto por ausencia');
    }
  });
});

describe('PUT concorrente no mesmo dia', () => {
  it('dez PUT ao mesmo tempo em tres dias: todos 200, uma linha por dia, auditoria 1 CRIOU + 9 ALTEROU', async () => {
    const v = await vinculoDe(A, admA, empresaA, diaMais(-40));
    const s = await sessaoDe(emailAdm);
    const horas = Array.from(
      { length: 10 },
      (_, i) => `08:${String(i * 5).padStart(2, '0')}`,
    );
    for (const dia of [diaMais(-3), diaMais(-4), diaMais(-5)]) {
      const resp = await Promise.all(
        horas.map((h) =>
          enviar('put', s, `/ponto/${v}/${dia}`, {
            entrada: h,
            saida: '17:00',
          }),
        ),
      );
      expect(resp.map((r) => r.status)).toEqual(horas.map(() => 200));
      const { linhas, trilha } = await tenant.run(A, async (tx) => {
        const ls = await tx.marcacaoPonto.findMany({
          where: { escritorioId: A, vinculoId: v, dia: data(dia) },
          select: { id: true },
        });
        const tr = await tx.auditoria.findMany({
          where: { escritorioId: A, alvo: `MarcacaoPonto:${ls[0]?.id ?? 'x'}` },
          select: { acao: true },
        });
        return { linhas: ls, trilha: tr.map((x) => x.acao) };
      });
      expect(linhas).toHaveLength(1);
      expect(trilha.filter((a) => a === 'CRIOU')).toHaveLength(1);
      expect(trilha.filter((a) => a === 'ALTEROU')).toHaveLength(9);
    }
  });
});

describe('saldo e pendencias de ponta a ponta', () => {
  it('fim de semana e feriado trabalhados creditam; dia util sem marcacao e pendencia, nao debito', async () => {
    const v = await vinculoDe(A, admA, empresaA, diaMais(-40));
    const s = await sessaoDe(emailAdm);
    let sabado = '';
    let feriado = '';
    for (let k = 1; k <= 14; k++) {
      const d = diaMais(-k);
      if (!sabado && semana(d) === 6) sabado = d;
      if (!feriado && semana(d) >= 1 && semana(d) <= 5 && k >= 2) feriado = d;
    }
    await enviar('post', s, '/ponto/feriados', {
      dia: feriado,
      nome: 'Ponte',
    }).expect(201);
    await enviar('put', s, `/ponto/${v}/${sabado}`, {
      entrada: '09:00',
      saida: '13:00',
    }).expect(200);
    await enviar('put', s, `/ponto/${v}/${feriado}`, {
      entrada: '10:00',
      saida: '12:00',
    }).expect(200);
    await enviar('post', s, `/ponto/${v}/banco-horas/ajustes`, {
      dia: diaMais(-1),
      minutos: -30,
      motivo: 'compensacao',
    }).expect(201);

    // 240 (sabado) + 120 (feriado) - 30 (ajuste) = 330. Nenhum dia util sem marcacao entra no saldo.
    const mes = corpoDe(
      await ler(s, `/ponto/${v}?mes=${hojeEmSaoPaulo().slice(0, 7)}`).expect(
        200,
      ),
    );
    expect(mes.saldoBancoMin).toBe(330);
    const equipe = corpoDe(await ler(s, '/ponto/banco-horas').expect(200));
    expect(
      (equipe.itens as { vinculoId: string; saldoMin: number }[]).find(
        (i) => i.vinculoId === v,
      )?.saldoMin,
    ).toBe(330);

    const esperadas: string[] = [];
    for (let k = 1; k <= 30; k++) {
      const d = diaMais(-k);
      if (semana(d) >= 1 && semana(d) <= 5 && d !== feriado) esperadas.push(d);
    }
    const pend = corpoDe(await ler(s, '/ponto/pendencias').expect(200));
    const dias = (pend.itens as { vinculoId: string; dia: string }[])
      .filter((i) => i.vinculoId === v)
      .map((i) => i.dia);
    expect(dias).toEqual(esperadas);
  });
});

describe('rotas, cache, papel, CSRF e isolamento', () => {
  it('rotas fixas respondem 200 com no-store (nao caem como vinculoId); ANALISTA tambem acessa', async () => {
    for (const email of [emailAdm, emailAna]) {
      const s = await sessaoDe(email);
      for (const rota of [
        '/ponto/hoje',
        '/ponto/pendencias',
        '/ponto/banco-horas',
        '/ponto/feriados',
      ]) {
        const r = await ler(s, rota).expect(200);
        expect(r.headers['cache-control']).toBe('no-store');
      }
    }
  });

  it('escrita sem token CSRF = 403', async () => {
    const s = await sessaoDe(emailAdm);
    const v = await vinculoDe(A, admA, empresaA, diaMais(-40));
    await request(app.getHttpServer())
      .put(`/ponto/${v}/${diaMais(-2)}`)
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send({ entrada: '09:00' })
      .expect(403);
  });

  it('vinculo de outro escritorio: PUT jornada, PUT marcacao, POST ajuste e DELETE marcacao = 404', async () => {
    const vB = await vinculoDe(B, admB, empresaB, diaMais(-40));
    const s = await sessaoDe(emailAdm);
    await enviar('put', s, `/ponto/${vB}/jornada`, {
      entradaPrevista: '09:00',
      jornadaDiariaMin: 480,
      diasUteis: [1],
    }).expect(404);
    await enviar('put', s, `/ponto/${vB}/${diaMais(-2)}`, {
      entrada: '09:00',
    }).expect(404);
    await enviar('post', s, `/ponto/${vB}/banco-horas/ajustes`, {
      dia: diaMais(-2),
      minutos: 5,
      motivo: 'x',
    }).expect(404);
    await enviar('delete', s, `/ponto/${vB}/${diaMais(-2)}`).expect(404);
  });
});
