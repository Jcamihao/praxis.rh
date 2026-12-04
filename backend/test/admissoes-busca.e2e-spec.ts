import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AdmissoesService } from '../src/admissoes/admissoes.service';
import { BuscarAdmissoesDto } from '../src/admissoes/dto';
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
  type UsuarioTeste,
} from './auth-fixtures';

// HTTP real: POST /admissoes/buscar, validacao, papel, CSRF, isolamento, teto e ausencia do termo em log e auditoria.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
const CNPJ = '11.222.333/0001-81';

let A: string;
let B: string;
let admA: UsuarioTeste;
let admB: UsuarioTeste;
let app: NestExpressApplication;
let sessaoAdm: Sessao;
let sessaoAna: Sessao;
let sessaoB: Sessao;

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const buscar = (s: Sessao, corpo: unknown): request.Test =>
  request(app.getHttpServer())
    .post('/admissoes/buscar')
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

const escrever = (s: Sessao, caminho: string, corpo: unknown): request.Test =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

const ligar = (
  escritorioId: string,
  admin: UsuarioTeste,
  nome: 'PESSOAS' | 'ADMISSAO',
) =>
  tenant.run(
    escritorioId,
    (tx) => modulos.ligar(tx, { escritorioId, usuarioId: admin.id }, nome),
    { usuarioId: admin.id },
  );

const corpoDe = (r: { body: unknown }): Corpo => r.body as Corpo;

const ITENS = (r: { body: unknown }) =>
  corpoDe(r).itens as { pessoaNome: string; empresaNome: string }[];

// Termo que nao existe em nenhum nome: usado onde so importa o que sai no log e na auditoria.
const TERMO_SECRETO = 'quartzo' + sufixo;

let idEmpresaA: string;
let idEmpresaB: string;

beforeAll(async () => {
  A = await criarEscritorio(`BA-${sufixo}`);
  B = await criarEscritorio(`BB-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  await ligar(A, admA, 'PESSOAS');
  await ligar(A, admA, 'ADMISSAO');
  await ligar(B, admB, 'PESSOAS');
  await ligar(B, admB, 'ADMISSAO');
  app = await criarApp();

  sessaoAdm = await sessaoDe(emailAdmA);
  sessaoAna = await sessaoDe(emailAnaA);
  sessaoB = await sessaoDe(emailAdmB);

  idEmpresaA = corpoDe(
    await escrever(sessaoAdm, '/empresas', {
      nome: 'Acme Ltda',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;
  idEmpresaB = corpoDe(
    await escrever(sessaoB, '/empresas', {
      nome: 'Beta Ltda',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;

  const jose = corpoDe(
    await escrever(sessaoAna, '/pessoas', { nome: 'José Silva' }).expect(201),
  );
  const maria = corpoDe(
    await escrever(sessaoAna, '/pessoas', { nome: 'Maria Teste' }).expect(201),
  );
  const carlos = corpoDe(
    await escrever(sessaoB, '/pessoas', { nome: 'Carlos de B' }).expect(201),
  );
  const admissao = (empresaClienteId: string, pessoaId: string) => ({
    empresaClienteId,
    pessoaId,
    cargo: 'Auxiliar administrativo',
    dataInicio: '2026-12-15',
  });
  await escrever(
    sessaoAna,
    '/admissoes',
    admissao(idEmpresaA, jose.id as string),
  ).expect(201);
  await escrever(
    sessaoAna,
    '/admissoes',
    admissao(idEmpresaA, maria.id as string),
  ).expect(201);
  await escrever(
    sessaoB,
    '/admissoes',
    admissao(idEmpresaB, carlos.id as string),
  ).expect(201);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('POST /admissoes/buscar: resultado', () => {
  it('acha pelo nome com acento e caixa diferentes; resposta 200 so com itens, total e limitado', async () => {
    const r = await buscar(sessaoAdm, { termo: 'JOSÉ' }).expect(200);
    expect(Object.keys(corpoDe(r)).sort()).toEqual([
      'itens',
      'limitado',
      'total',
    ]);
    expect(corpoDe(r).total).toBe(1);
    expect(ITENS(r).map((i) => i.pessoaNome)).toEqual(['José Silva']);
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('acha pelo nome da empresa', async () => {
    const r = await buscar(sessaoAdm, { termo: 'acme' }).expect(200);
    expect(corpoDe(r).total).toBe(2);
  });

  it('termo vazio e termo so com espacos acham tudo do escritorio', async () => {
    expect(
      corpoDe(await buscar(sessaoAdm, { termo: '' }).expect(200)).total,
    ).toBe(2);
    expect(
      corpoDe(await buscar(sessaoAdm, { termo: '   ' }).expect(200)).total,
    ).toBe(2);
  });

  it('termo com 120 caracteres: 200; com 121: 400', async () => {
    await buscar(sessaoAdm, { termo: 'x'.repeat(120) }).expect(200);
    await buscar(sessaoAdm, { termo: 'x'.repeat(121) }).expect(400);
  });

  it('termo ausente, campo extra e status invalido: 400', async () => {
    await buscar(sessaoAdm, {}).expect(400);
    await buscar(sessaoAdm, { termo: 'jose', escritorioId: B }).expect(400);
    await buscar(sessaoAdm, { termo: 'jose', status: 'NAO_EXISTE' }).expect(
      400,
    );
  });

  it('filtra por status: so as admissoes com o status pedido', async () => {
    const aguardando = await buscar(sessaoAdm, {
      termo: '',
      status: 'AGUARDANDO_CANDIDATO',
    }).expect(200);
    expect(corpoDe(aguardando).total).toBe(2);
    const completas = await buscar(sessaoAdm, {
      termo: '',
      status: 'COMPLETA',
    }).expect(200);
    expect(corpoDe(completas).total).toBe(0);
  });

  it('limitado e falso com poucas linhas', async () => {
    const r = await buscar(sessaoAdm, { termo: 'jose' }).expect(200);
    expect(corpoDe(r).limitado).toBe(false);
  });

  it('ANALISTA tambem busca: 200', async () => {
    await buscar(sessaoAna, { termo: 'maria' }).expect(200);
  });
});

describe('POST /admissoes/buscar: sessao, CSRF e modulo', () => {
  it('sem cookie: 401', async () => {
    await request(app.getHttpServer())
      .post('/admissoes/buscar')
      .set('Origin', ORIGEM_TESTE)
      .send({ termo: 'jose' })
      .expect(401);
  });

  it('sem x-csrf-token: 403', async () => {
    await request(app.getHttpServer())
      .post('/admissoes/buscar')
      .set('Cookie', sessaoAdm.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send({ termo: 'jose' })
      .expect(403);
  });
});

describe('POST /admissoes/buscar: isolamento', () => {
  it('escritorio B nao acha o candidato do escritorio A', async () => {
    const r = await buscar(sessaoB, { termo: 'jose' }).expect(200);
    expect(corpoDe(r).total).toBe(0);
    expect(ITENS(r)).toEqual([]);
  });

  it('escritorio B so ve as proprias admissoes no termo vazio', async () => {
    const r = await buscar(sessaoB, { termo: '' }).expect(200);
    expect(corpoDe(r).total).toBe(1);
    expect(ITENS(r).map((i) => i.pessoaNome)).toEqual(['Carlos de B']);
  });
});

describe('teto de leitura (servico, parametro injetado)', () => {
  it('limitado vira verdadeiro quando a leitura bate o teto, e falso quando sobra espaco', async () => {
    const servico = app.get(AdmissoesService, { strict: false });
    const consulta = Object.assign(new BuscarAdmissoesDto(), {
      termo: '',
      limite: 20,
      pagina: 1,
    });
    expect((await servico.buscar(A, consulta, 1)).limitado).toBe(true);
    expect((await servico.buscar(A, consulta, 2)).limitado).toBe(true);
    expect((await servico.buscar(A, consulta, 3)).limitado).toBe(false);
  });
});

describe('termo buscado nao vaza para log nem auditoria', () => {
  it('o termo nao aparece em stdout/stderr nem na tabela de auditoria', async () => {
    const capturado: string[] = [];
    const espias = [
      jest
        .spyOn(process.stdout, 'write')
        .mockImplementation((parte: string | Uint8Array) => {
          capturado.push(String(parte));
          return true;
        }),
      jest
        .spyOn(process.stderr, 'write')
        .mockImplementation((parte: string | Uint8Array) => {
          capturado.push(String(parte));
          return true;
        }),
    ];
    try {
      await buscar(sessaoAdm, { termo: TERMO_SECRETO }).expect(200);
    } finally {
      espias.forEach((e) => e.mockRestore());
    }
    expect(capturado.join('')).not.toContain(TERMO_SECRETO);
    const trilha = await tenant.run(A, (tx) => tx.auditoria.findMany());
    expect(JSON.stringify(trilha)).not.toContain(TERMO_SECRETO);
  });
});

describe('paginacao, teto e aparo do termo', () => {
  it('pagina 0 e limite 51 devolvem 400', async () => {
    await buscar(sessaoAdm, { termo: '', pagina: 0 }).expect(400);
    await buscar(sessaoAdm, { termo: '', limite: 51 }).expect(400);
  });

  it('120 caracteres com espacos nas pontas passam; 121 sem espacos falha', async () => {
    await buscar(sessaoAdm, { termo: `   ${'x'.repeat(120)}   ` }).expect(200);
    await buscar(sessaoAdm, { termo: 'x'.repeat(121) }).expect(400);
  });

  it('pagina 2 do filtrado devolve o segundo achado, com total do filtrado', async () => {
    const r = await buscar(sessaoAdm, {
      termo: 'acme',
      limite: 1,
      pagina: 2,
    }).expect(200);
    expect(corpoDe(r).total).toBe(2);
    expect(ITENS(r).map((i) => i.pessoaNome)).toEqual(['José Silva']);
  });

  it('com teto injetado menor que o total, a busca ve so as mais recentes', async () => {
    const servico = app.get(AdmissoesService, { strict: false });
    const consulta = Object.assign(new BuscarAdmissoesDto(), {
      termo: '',
      limite: 20,
      pagina: 1,
    });
    const resultado = await servico.buscar(A, consulta, 1);
    expect(resultado.total).toBe(1);
    expect(resultado.itens.map((i) => i.pessoaNome)).toEqual(['Maria Teste']);
    expect(resultado.limitado).toBe(true);
  });
});

describe('limite de buscas por usuario', () => {
  const emailLia = `lia-${sufixo}@escritorio.com`;
  let sessaoLia: Sessao;

  beforeAll(async () => {
    await criarUsuario(A, { nome: 'Lia A', email: emailLia });
    sessaoLia = await sessaoDe(emailLia);
  });

  it('61a busca do mesmo usuario no minuto: 429 com Retry-After e a mensagem padrao', async () => {
    for (let i = 0; i < 60; i++) {
      await buscar(sessaoLia, { termo: 'jose' }).expect(200);
    }
    const r = await buscar(sessaoLia, { termo: 'jose' }).expect(429);
    expect(Number(r.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(corpoDe(r).message).toBe('Muitas tentativas. Tente mais tarde.');
  });

  it('outro usuario do mesmo escritorio nao e afetado', async () => {
    await buscar(sessaoAna, { termo: 'maria' }).expect(200);
  });
});

describe('modulo ADMISSAO desligado', () => {
  it('POST /admissoes/buscar: 403 com a mensagem do modulo', async () => {
    await tenant.run(
      A,
      (tx) =>
        modulos.desligar(
          tx,
          { escritorioId: A, usuarioId: admA.id },
          'ADMISSAO',
        ),
      { usuarioId: admA.id },
    );
    try {
      const r = await buscar(sessaoAdm, { termo: 'jose' }).expect(403);
      expect(r.body).toEqual({
        statusCode: 403,
        message: 'Modulo nao contratado',
      });
    } finally {
      await tenant.run(
        A,
        (tx) =>
          modulos.ligar(
            tx,
            { escritorioId: A, usuarioId: admA.id },
            'ADMISSAO',
          ),
        { usuarioId: admA.id },
      );
    }
  });
});
