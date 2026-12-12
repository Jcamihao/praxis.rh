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

// HTTP real do modulo FERIAS: rotas, papel, CSRF, modulo, isolamento, erros do contrato, idempotencia,
// observacao cifrada e rastro de leitura. Datas FIXAS: o resultado nao depende do dia em que o teste roda.
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana-f-${sufixo}@escritorio.com`;
const emailAdm = `adm-f-${sufixo}@escritorio.com`;
const emailAdmB = `adm-fb-${sufixo}@escritorio.com`;
const emailAdmC = `adm-fc-${sufixo}@escritorio.com`;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHAVES_DTO = [
  'abonoDias',
  'criadoEm',
  'decididoEm',
  'dias',
  'especie',
  'fim',
  'id',
  'inicio',
  'observacao',
  'origem',
  'situacao',
  'tipo',
  'vinculoId',
];
const CNPJ = '11222333000181';
const modulos = new ModulosService(new AuditoriaService());

let A: string;
let B: string;
let C: string;
let admA: string;
let admB: string;
let admC: string;
let empresaA: string;
let empresaB: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
type Dto = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: string;
  fim: string;
  dias: number;
  situacao: string;
  observacao: string | null;
  criadoEm: string;
};
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'patch',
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

// Vinculo de teste criado direto no banco (como o app), sob o contexto do escritorio.
async function criarVinculo(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  dados: { dataAdmissao: string; dataDesligamento?: string },
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'Pessoa de teste' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId,
          cargo: 'Analista',
          dataAdmissao: new Date(`${dados.dataAdmissao}T00:00:00Z`),
          dataDesligamento: dados.dataDesligamento
            ? new Date(`${dados.dataDesligamento}T00:00:00Z`)
            : null,
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

// Vinculo ativo de 2024-01-15: periodos aquisitivos 0 (2024-01-15..2025-01-14), 1 (2025-01-15..2026-01-14), ...
let vinculoA: string; // ativo, admitido em 2024-01-15
let vinculoAdesl: string; // desligado em 2025-06-30
let vinculoARecente: string; // admitido em 2026-09-01 (ainda sem 12 meses em 2026)
let vinculoB: string; // do escritorio B

beforeAll(async () => {
  A = await criarEscritorio(`FA-${sufixo}`);
  B = await criarEscritorio(`FB-${sufixo}`);
  C = await criarEscritorio(`FC-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdm, papel: 'ADMIN' })
  ).id;
  admB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  admC = (
    await criarUsuario(C, { nome: 'Adm C', email: emailAdmC, papel: 'ADMIN' })
  ).id;
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'EB', cnpj: CNPJ },
    }),
  );
  // Modulos: A e B com PESSOAS + FERIAS. C so com PESSOAS (para o 403 de modulo).
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'FERIAS']],
    [B, admB, ['PESSOAS', 'FERIAS']],
    [C, admC, ['PESSOAS']],
  ] as const) {
    await tenant.run(
      esc,
      async (tx) => {
        for (const m of mods) {
          await modulos.ligar(tx, { escritorioId: esc, usuarioId: usu }, m);
        }
      },
      { usuarioId: usu },
    );
  }
  vinculoA = await criarVinculo(A, admA, empresaA, {
    dataAdmissao: '2024-01-15',
  });
  vinculoAdesl = await criarVinculo(A, admA, empresaA, {
    dataAdmissao: '2024-01-15',
    dataDesligamento: '2025-06-30',
  });
  vinculoARecente = await criarVinculo(A, admA, empresaA, {
    dataAdmissao: '2026-09-01',
  });
  vinculoB = await criarVinculo(B, admB, empresaB, {
    dataAdmissao: '2024-01-15',
  });
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

const criarAusencia = async (
  s: Sessao,
  corpo: Record<string, unknown>,
  esperado = 201,
): Promise<Dto> => {
  const r = await enviar('post', s, '/ausencias', corpo).expect(esperado);
  return r.body as Dto;
};

describe('autenticacao, CSRF e cabecalhos', () => {
  it('sem cookie: 401', async () => {
    await request(app.getHttpServer()).post('/ausencias').send({}).expect(401);
  });

  it('POST sem CSRF: 403', async () => {
    const s = await sessaoDe(emailAna);
    await request(app.getHttpServer())
      .post('/ausencias')
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send({})
      .expect(403);
  });

  it('escritas trazem Cache-Control no-store (criar, PATCH, registrar e cancelar)', async () => {
    const s = await sessaoDe(emailAna);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2024-01-15',
    });
    const criada = await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'LICENCA',
      inicio: '2030-01-10',
      fim: '2030-01-12',
    }).expect(201);
    expect(criada.headers['cache-control']).toBe('no-store');
    const id = (criada.body as Dto).id;
    const caminhos: [string, string, Record<string, unknown>][] = [
      ['patch', `/ausencias/${id}`, { observacao: 'x' }],
      ['post', `/ausencias/${id}/registrar`, {}],
      ['post', `/ausencias/${id}/cancelar`, {}],
    ];
    for (const [metodo, caminho, corpo] of caminhos) {
      const r = await enviar(metodo as 'post', s, caminho, corpo).expect(200);
      expect(r.headers['cache-control']).toBe('no-store');
    }
  });

  it('respostas trazem Cache-Control no-store (lista, calendario e saldo)', async () => {
    const s = await sessaoDe(emailAna);
    for (const caminho of [
      '/ausencias',
      '/ausencias/calendario?mes=2025-02',
      `/vinculos/${vinculoA}/saldo-ferias`,
    ]) {
      const r = await ler(s, caminho).expect(200);
      expect(r.headers['cache-control']).toBe('no-store');
    }
  });
});

describe('modulo FERIAS', () => {
  it('escritorio sem FERIAS: 403 com a mensagem do modulo', async () => {
    const s = await sessaoDe(emailAdmC);
    const r = await ler(s, '/ausencias').expect(403);
    expect(corpoDe(r).message).toBe('Modulo nao contratado');
  });

  it('escritorio sem FERIAS: saldo-ferias tambem responde 403', async () => {
    const s = await sessaoDe(emailAdmC);
    const r = await ler(s, `/vinculos/${randomUUID()}/saldo-ferias`).expect(
      403,
    );
    expect(corpoDe(r).message).toBe('Modulo nao contratado');
  });

  it('desligar PESSOAS com FERIAS ligado: 409; depois de desligar FERIAS, desliga', async () => {
    const ator = { escritorioId: B, usuarioId: admB };
    const opc = { usuarioId: admB };
    await tenant.run(
      B,
      async (tx) => {
        await expect(modulos.desligar(tx, ator, 'PESSOAS')).rejects.toThrow(
          'PESSOAS nao pode ser desligado com FERIAS ligado',
        );
      },
      opc,
    );
    await tenant.run(B, (tx) => modulos.desligar(tx, ator, 'FERIAS'), opc);
    await tenant.run(B, (tx) => modulos.desligar(tx, ator, 'PESSOAS'), opc);
    await tenant.run(B, (tx) => modulos.ligar(tx, ator, 'PESSOAS'), opc);
    await tenant.run(B, (tx) => modulos.ligar(tx, ator, 'FERIAS'), opc);
  });
});

describe('POST /ausencias', () => {
  it('ferias: 201 com exatamente as chaves do DTO, situacao PREVISTA, dias corridos e sem observacao', async () => {
    const s = await sessaoDe(emailAna);
    const dto = await criarAusencia(s, {
      vinculoId: vinculoA,
      tipo: 'FERIAS',
      inicio: '2025-02-03',
      fim: '2025-02-16',
    });
    expect(Object.keys(dto).sort()).toEqual(CHAVES_DTO);
    expect(dto.id).toMatch(UUID_RE);
    expect(dto.situacao).toBe('PREVISTA');
    expect(dto.dias).toBe(14);
    expect(dto.observacao).toBeNull();
    expect(JSON.stringify(dto)).not.toContain(emailAna);
  });

  it('atestado com observacao: 201 REGISTRADA; a observacao volta clara na resposta', async () => {
    const s = await sessaoDe(emailAna);
    const dto = await criarAusencia(s, {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2025-03-10',
      fim: '2025-03-11',
      observacao: '  repouso de 2 dias  ',
    });
    expect(dto.situacao).toBe('REGISTRADA');
    expect(dto.observacao).toBe('repouso de 2 dias');
  });

  it('observacao fica cifrada no banco (v1..., sem o texto em claro)', async () => {
    const s = await sessaoDe(emailAna);
    const dto = await criarAusencia(s, {
      vinculoId: vinculoA,
      tipo: 'FALTA',
      inicio: '2025-04-01',
      fim: '2025-04-01',
      observacao: 'texto-sensivel-xyz',
    });
    const linha = await tenant.run(A, (tx) =>
      tx.ausencia.findUnique({ where: { id: dto.id } }),
    );
    expect(linha?.observacao).toMatch(/^v1\./);
    expect(linha?.observacao).not.toContain('texto-sensivel-xyz');
  });

  it('validacao: fim antes do inicio, data inexistente, tipo fora da lista, campo a mais: 400', async () => {
    const s = await sessaoDe(emailAna);
    const base = {
      vinculoId: vinculoA,
      tipo: 'FALTA',
      inicio: '2025-05-10',
      fim: '2025-05-10',
    };
    const fimAntes = await enviar('post', s, '/ausencias', {
      ...base,
      fim: '2025-05-09',
    }).expect(400);
    expect(corpoDe(fimAntes).message).toBe('fim anterior ao inicio');
    await enviar('post', s, '/ausencias', {
      ...base,
      inicio: '2025-02-30',
    }).expect(400);
    await enviar('post', s, '/ausencias', { ...base, tipo: 'CID' }).expect(400);
    await enviar('post', s, '/ausencias', { ...base, escritorioId: B }).expect(
      400,
    );
  });

  it('observacao com 501 caracteres: 400', async () => {
    const s = await sessaoDe(emailAna);
    await enviar('post', s, '/ausencias', {
      vinculoId: vinculoA,
      tipo: 'FALTA',
      inicio: '2025-05-20',
      fim: '2025-05-20',
      observacao: 'x'.repeat(501),
    }).expect(400);
  });

  it('vinculo de outro escritorio: 404 generico', async () => {
    const s = await sessaoDe(emailAna);
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vinculoB,
      tipo: 'FALTA',
      inicio: '2025-05-01',
      fim: '2025-05-01',
    }).expect(404);
    expect(corpoDe(r).message).toBe('nao encontrado');
  });

  it('ferias antes de completar 12 meses de vinculo: 400', async () => {
    const s = await sessaoDe(emailAna);
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vinculoARecente,
      tipo: 'FERIAS',
      inicio: '2026-10-01',
      fim: '2026-10-14',
    }).expect(400);
    expect(corpoDe(r).message).toBe('ferias so apos 12 meses de vinculo');
  });

  it('ausencia antes da admissao: 400 "periodo fora do vinculo"', async () => {
    const s = await sessaoDe(emailAna);
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2023-12-01',
      fim: '2023-12-02',
    }).expect(400);
    expect(corpoDe(r).message).toBe('periodo fora do vinculo');
  });

  it('ferias de vinculo desligado: 400; atestado no periodo do vinculo desligado: 201 (retroativa)', async () => {
    const s = await sessaoDe(emailAna);
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vinculoAdesl,
      tipo: 'FERIAS',
      inicio: '2025-02-03',
      fim: '2025-02-10',
    }).expect(400);
    expect(corpoDe(r).message).toBe('ferias so para vinculo ativo');
    await criarAusencia(s, {
      vinculoId: vinculoAdesl,
      tipo: 'ATESTADO',
      inicio: '2025-02-03',
      fim: '2025-02-04',
    });
  });

  it('sobreposicao com ausencia do mesmo vinculo: 409', async () => {
    const s = await sessaoDe(emailAna);
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vinculoA,
      tipo: 'ATESTADO',
      inicio: '2025-02-10',
      fim: '2025-02-12',
    }).expect(409);
    expect(corpoDe(r).message).toBe('periodo sobrepoe outra ausencia');
  });

  it('fracionamento: 14 + 5 + 5 no mesmo periodo: 201; quarta fracao: 400', async () => {
    const s = await sessaoDe(emailAdm);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-02-01',
      fim: '2021-02-14',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-09-01',
      fim: '2021-09-05',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-10-01',
      fim: '2021-10-05',
    });
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-11-01',
      fim: '2021-11-02',
    }).expect(400);
    expect(corpoDe(r).message).toBe('ferias em mais de 3 periodos');
  });

  it('fracao de 4 dias: 400 (minimo de 5)', async () => {
    const s = await sessaoDe(emailAdm);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-02-01',
      fim: '2021-02-04',
    }).expect(400);
  });

  it('total acima de 30 dias no periodo: 400', async () => {
    const s = await sessaoDe(emailAdm);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-02-01',
      fim: '2021-02-20',
    });
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-06-01',
      fim: '2021-06-12',
    }).expect(400);
    expect(corpoDe(r).message).toBe(
      'ferias excedem 30 dias do periodo aquisitivo',
    );
  });
});

describe('GET /ausencias e calendario', () => {
  it('lista so do proprio escritorio; B nao ve as ausencias de A', async () => {
    const sA = await sessaoDe(emailAna);
    const criada = await criarAusencia(sA, {
      vinculoId: vinculoA,
      tipo: 'LICENCA',
      inicio: '2025-07-01',
      fim: '2025-07-03',
    });
    const sB = await sessaoDe(emailAdmB);
    const r = await ler(sB, `/ausencias?vinculoId=${vinculoA}`).expect(200);
    expect((corpoDe(r).itens as Dto[]).map((i) => i.id)).not.toContain(
      criada.id,
    );
    const rA = await ler(
      sA,
      `/ausencias?vinculoId=${vinculoA}&tipo=LICENCA`,
    ).expect(200);
    expect((corpoDe(rA).itens as Dto[]).map((i) => i.id)).toContain(criada.id);
  });

  it('janela [de, ate]: traz a ausencia que cruza a janela, ordenada por inicio', async () => {
    const s = await sessaoDe(emailAna);
    const r = await ler(
      s,
      `/ausencias?vinculoId=${vinculoA}&de=2025-02-15&ate=2025-02-20`,
    ).expect(200);
    const itens = corpoDe(r).itens as Dto[];
    expect(itens.map((i) => i.tipo)).toEqual(['FERIAS']);
    const todas = await ler(s, `/ausencias?vinculoId=${vinculoA}`).expect(200);
    const inicios = (corpoDe(todas).itens as Dto[]).map((i) => i.inicio);
    expect([...inicios].sort()).toEqual(inicios);
  });

  it('filtro invalido: situacao fora da lista e de maior que ate: 400', async () => {
    const s = await sessaoDe(emailAna);
    await ler(s, '/ausencias?situacao=QUALQUER').expect(400);
    await ler(s, '/ausencias?de=2025-03-10&ate=2025-03-01').expect(400);
  });

  it('listar deixa rastro LEU quando devolve observacao', async () => {
    const s = await sessaoDe(emailAna);
    await ler(s, `/ausencias?vinculoId=${vinculoA}&tipo=ATESTADO`).expect(200);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: A, acao: 'LEU', alvo: 'Ausencia' },
      }),
    );
    expect(trilha.length).toBeGreaterThan(0);
  });

  it('GET /ausencias/calendario e rota fixa (200, nao 400 de UUID): dias do mes e ausentes', async () => {
    const s = await sessaoDe(emailAna);
    const r = await ler(s, '/ausencias/calendario?mes=2025-02').expect(200);
    const corpo = corpoDe(r);
    expect(Object.keys(corpo).sort()).toEqual(['dias', 'itens']);
    const dias = corpo.dias as { data: string; ausentes: number }[];
    expect(dias).toHaveLength(28);
    expect(
      dias.find((d) => d.data === '2025-02-05')?.ausentes,
    ).toBeGreaterThanOrEqual(1);
    expect(dias.find((d) => d.data === '2025-02-27')?.ausentes).toBe(0);
  });

  it('calendario com mes invalido: 400; filtro por empresa sem resultado: dias zerados', async () => {
    const s = await sessaoDe(emailAna);
    await ler(s, '/ausencias/calendario?mes=2025-13').expect(400);
    const r = await ler(
      s,
      `/ausencias/calendario?mes=2025-02&empresaClienteId=${randomUUID()}`,
    ).expect(200);
    const dias = corpoDe(r).dias as { ausentes: number }[];
    expect(dias.every((d) => d.ausentes === 0)).toBe(true);
  });
});

describe('saldo de ferias', () => {
  it('saldo do vinculo de A: periodo 0 soma ferias do proprio vinculo; B recebe 404', async () => {
    const s = await sessaoDe(emailAna);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2024-01-15',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2025-02-03',
      fim: '2025-02-16',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2025-09-01',
      fim: '2025-09-05',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2025-10-01',
      fim: '2025-10-05',
    });
    const r = await ler(s, `/vinculos/${vin}/saldo-ferias`).expect(200);
    const periodos = corpoDe(r).periodos as Record<string, unknown>[];
    expect(periodos[0]).toEqual({
      aquisitivoInicio: '2024-01-15',
      aquisitivoFim: '2025-01-14',
      direito: 30,
      usado: 0,
      previsto: 24,
      saldo: 6,
      fracoes: 3,
    });
    const sB = await sessaoDe(emailAdmB);
    await ler(sB, `/vinculos/${vin}/saldo-ferias`).expect(404);
  });

  it('ao registrar uma fracao, ela passa de previsto para usado', async () => {
    const s = await sessaoDe(emailAdm);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2024-01-15',
    });
    const f = await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2025-02-03',
      fim: '2025-02-16',
    });
    await enviar('post', s, `/ausencias/${f.id}/registrar`).expect(200);
    const r = await ler(s, `/vinculos/${vin}/saldo-ferias`).expect(200);
    const p0 = (corpoDe(r).periodos as Record<string, unknown>[])[0];
    expect(p0).toMatchObject({ usado: 14, previsto: 0, saldo: 16, fracoes: 1 });
  });
});

describe('PATCH, registrar e cancelar', () => {
  it('PATCH: corpo vazio 400; datas que cruzam outra ausencia 409; observacao null limpa', async () => {
    const s = await sessaoDe(emailAna);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    const a1 = await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'ATESTADO',
      inicio: '2021-03-01',
      fim: '2021-03-02',
      observacao: 'algo',
    });
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'ATESTADO',
      inicio: '2021-03-10',
      fim: '2021-03-11',
    });
    await enviar('patch', s, `/ausencias/${a1.id}`, {}).expect(400);
    await enviar('patch', s, `/ausencias/${a1.id}`, {
      fim: '2021-03-10',
    }).expect(409);
    const limpa = await enviar('patch', s, `/ausencias/${a1.id}`, {
      observacao: null,
    }).expect(200);
    expect(corpoDe(limpa).observacao).toBeNull();
    const nova = await enviar('patch', s, `/ausencias/${a1.id}`, {
      fim: '2021-03-04',
    }).expect(200);
    expect(corpoDe(nova).dias).toBe(4);
  });

  it('registrar: PREVISTA vira REGISTRADA; de novo e idempotente (200)', async () => {
    const s = await sessaoDe(emailAdm);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2024-01-15',
    });
    const f = await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2025-02-03',
      fim: '2025-02-16',
    });
    const primeira = await enviar(
      'post',
      s,
      `/ausencias/${f.id}/registrar`,
    ).expect(200);
    expect(corpoDe(primeira).situacao).toBe('REGISTRADA');
    const segunda = await enviar(
      'post',
      s,
      `/ausencias/${f.id}/registrar`,
    ).expect(200);
    expect(corpoDe(segunda).situacao).toBe('REGISTRADA');
  });

  it('cancelar: 200 CANCELADA, de novo idempotente, nao apaga; cancelada nao bloqueia novo periodo; cancelada nao se altera', async () => {
    const s = await sessaoDe(emailAdm);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    const a = await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FALTA',
      inicio: '2021-05-01',
      fim: '2021-05-01',
    });
    const c1 = await enviar('post', s, `/ausencias/${a.id}/cancelar`).expect(
      200,
    );
    expect(corpoDe(c1).situacao).toBe('CANCELADA');
    await enviar('post', s, `/ausencias/${a.id}/cancelar`).expect(200);
    await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FALTA',
      inicio: '2021-05-01',
      fim: '2021-05-01',
    });
    await enviar('patch', s, `/ausencias/${a.id}`, { observacao: 'x' }).expect(
      409,
    );
    await enviar('post', s, `/ausencias/${a.id}/registrar`).expect(409);
    const lista = await ler(
      s,
      `/ausencias?vinculoId=${vin}&situacao=CANCELADA`,
    ).expect(200);
    expect((corpoDe(lista).itens as Dto[]).map((i) => i.id)).toContain(a.id);
  });

  it('acao sobre ausencia de outro escritorio: 404 para registrar, cancelar e PATCH; saldo tambem', async () => {
    const sA = await sessaoDe(emailAna);
    const a = await criarAusencia(sA, {
      vinculoId: vinculoA,
      tipo: 'FALTA',
      inicio: '2025-08-01',
      fim: '2025-08-01',
    });
    const sB = await sessaoDe(emailAdmB);
    await enviar('post', sB, `/ausencias/${a.id}/registrar`).expect(404);
    await enviar('post', sB, `/ausencias/${a.id}/cancelar`).expect(404);
    await enviar('patch', sB, `/ausencias/${a.id}`, { observacao: 'x' }).expect(
      404,
    );
    await enviar('post', sB, `/ausencias/${randomUUID()}/cancelar`).expect(404);
    await ler(sB, `/vinculos/${vinculoA}/saldo-ferias`).expect(404);
  });
});

describe('abono de ferias e especie de licenca (campos da folha)', () => {
  it('ferias aceita abono de 0 a 10 e devolve o campo; licenca aceita especie e devolve o campo', async () => {
    const s = await sessaoDe(emailAna);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    const ferias = await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-02-08',
      fim: '2021-02-21',
      abonoDias: 2,
    });
    expect(ferias.abonoDias).toBe(2);
    expect(ferias.especie).toBeNull();
    const licenca = await criarAusencia(s, {
      vinculoId: vin,
      tipo: 'LICENCA',
      inicio: '2021-03-01',
      fim: '2021-03-02',
      especie: 'AUXILIO_DOENCA',
    });
    expect(licenca.especie).toBe('AUXILIO_DOENCA');
    expect(licenca.abonoDias).toBeNull();
  });

  it('recusa abono fora de tipo FERIAS e especie fora de LICENCA, com texto fixo', async () => {
    const s = await sessaoDe(emailAna);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    const falta = await criarAusencia(
      s,
      {
        vinculoId: vin,
        tipo: 'FALTA',
        inicio: '2021-03-01',
        fim: '2021-03-01',
      },
      201,
    );
    const r1 = await enviar('patch', s, `/ausencias/${falta.id}`, {
      abonoDias: 1,
    }).expect(400);
    expect(JSON.stringify(r1.body)).toContain('abono so vale para ferias');
    const r2 = await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-04-01',
      fim: '2021-04-03',
      especie: 'OUTRA',
    }).expect(400);
    expect(JSON.stringify(r2.body)).toContain('especie so vale para licenca');
    expect(JSON.stringify(r2.body)).not.toContain('OUTRA');
  });

  it('recusa abono acima de 10 e especie fora da lista, sem ecoar o valor', async () => {
    const s = await sessaoDe(emailAna);
    const vin = await criarVinculo(A, admA, empresaA, {
      dataAdmissao: '2020-01-10',
    });
    const r = await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'FERIAS',
      inicio: '2021-05-03',
      fim: '2021-05-05',
      abonoDias: 11,
    }).expect(400);
    expect(JSON.stringify(r.body)).toContain('abonoDias invalido');
    expect(JSON.stringify(r.body)).not.toContain('11');
    await enviar('post', s, '/ausencias', {
      vinculoId: vin,
      tipo: 'LICENCA',
      inicio: '2021-06-01',
      fim: '2021-06-02',
      especie: 'FERIAS_EXTRA',
    }).expect(400);
  });
});
