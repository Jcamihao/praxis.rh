import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import {
  aadDe,
  CriptografiaService,
} from '../src/criptografia/criptografia.service';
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

// HTTP real do mestre de folha: modulo (403), isolamento entre escritorios (404), PUT idempotente,
// historico de salario por vigencia, cifragem real no banco (nada de numero/nome puro) e auditoria.
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana-m-${sufixo}@escritorio.com`;
const emailAdm = `adm-m-${sufixo}@escritorio.com`;
const emailAdmB = `adm-mb-${sufixo}@escritorio.com`;
const emailAdmC = `adm-mc-${sufixo}@escritorio.com`;
const CNPJ = '11222333000182';
const modulos = new ModulosService(new AuditoriaService());

let A: string;
let B: string;
let C: string;
let admA: string;
let admB: string;
let admC: string;
let empresaA: string;
let vinculoA: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;
// expect.any devolve any; escondemos em unknown para os linters de tipo.
const QUALQUER_ID = expect.any(String) as unknown;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'put' | 'post',
  s: Sessao,
  caminho: string,
  corpo: unknown,
) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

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

async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  dataAdmissao: string,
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
          dataAdmissao: new Date(`${dataAdmissao}T00:00:00Z`),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

beforeAll(async () => {
  A = await criarEscritorio(`MA-${sufixo}`);
  B = await criarEscritorio(`MB-${sufixo}`);
  C = await criarEscritorio(`MC-${sufixo}`);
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
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ },
    }),
  );
  // A e B tem FOLHA ligada (isolamento tem que dar 404, nao 403); C nao tem (403).
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'FOLHA']],
    [B, admB, ['PESSOAS', 'FOLHA']],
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
  // Admitido ha 90 dias: salario "desde" de 40 dias atras e valido.
  vinculoA = await vinculoDe(A, admA, empresaA, diaMais(-90));
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('Folha: mestre por vinculo (HTTP)', () => {
  let ana: Sessao;
  const rota = () => `/folha/mestres/${vinculoA}`;
  const PUT_BASE = () => ({
    cbo: '415105',
    salario: { valorCentavos: 500000, desde: diaMais(-40) },
  });

  beforeAll(async () => {
    ana = await sessaoDe(emailAna);
  });

  it('sem mestre no vinculo: GET 404', async () => {
    const r = await ler(ana, rota()).expect(404);
    expect(corpoDe(r).message).toBe('mestre nao encontrado');
  });

  it('PUT cria mestre com salario, pencao, banco e dependente; GET devolve tudo decifrado', async () => {
    const corpo = {
      cbo: '415105',
      sindicato: 'Sindempr',
      salario: { valorCentavos: 500000, desde: diaMais(-40) },
      pencao: { tipo: 'PERCENTUAL', percentualBps: 1000 },
      dadosBancarios: { banco: '001', agencia: '1234', conta: '56789-0' },
      dependentes: [
        {
          nome: 'Pedro Filho',
          cpf: '11111111111',
          paraSalarioFamilia: true,
          desde: diaMais(-40),
        },
      ],
    };
    await enviar('put', ana, rota(), corpo).expect(200);

    const r = await ler(ana, rota()).expect(200);
    const saida = corpoDe(r);
    expect(saida.cbo).toBe('415105');
    expect(saida.sindicato).toBe('Sindempr');
    expect(saida.salarios).toEqual([
      {
        id: QUALQUER_ID,
        desde: diaMais(-40),
        ate: null,
        valorCentavos: 500000,
      },
    ]);
    expect(saida.pencao).toEqual({ tipo: 'PERCENTUAL', percentualBps: 1000 });
    expect(saida.dadosBancarios).toEqual({
      banco: '001',
      agencia: '1234',
      conta: '56789-0',
    });
    expect(saida.dependentes).toEqual([
      {
        id: QUALQUER_ID,
        nome: 'Pedro Filho',
        cpf: '11111111111',
        paraIrrf: true,
        paraSalarioFamilia: true,
        desde: diaMais(-40),
        ate: null,
      },
    ]);
    // dado salarial cifrado nao pode ser cacheado:
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('banco só vê cifra: salário, bancário e dependente nunca puros', async () => {
    await tenant.run(A, async (tx) => {
      const mestre = await tx.mestreFolha.findUnique({
        where: {
          vinculoId_escritorioId: { vinculoId: vinculoA, escritorioId: A },
        },
        include: { salarios: true, dependentes: true },
      });
      expect(mestre).not.toBeNull();
      expect(mestre!.dadosBancarios).toMatch(/^v1\./);
      expect(mestre!.dadosBancarios).not.toContain('56789');
      expect(mestre!.pencao).toMatch(/^v1\./);
      expect(mestre!.salarios).toHaveLength(1);
      expect(mestre!.salarios[0].valorCifrado).toMatch(/^v1\./);
      expect(mestre!.salarios[0].valorCifrado).not.toContain('500000');
      expect(mestre!.dependentes[0].nomeCifrado).not.toContain('Pedro');
      expect(mestre!.dependentes[0].cpfCifrado).not.toContain('11111111111');
    });
  });

  it('PUT repetido é idempotente: mesma vigência, sem linha nova', async () => {
    await enviar('put', ana, rota(), PUT_BASE()).expect(200);
    const r = await ler(ana, rota()).expect(200);
    const salarios = corpoDe(r).salarios as unknown[];
    expect(salarios).toHaveLength(1);
  });

  it('novo salário fecha a vigência anterior no dia anterior à nova data', async () => {
    await enviar('put', ana, rota(), {
      cbo: '415105',
      salario: { valorCentavos: 550000, desde: diaMais(-10) },
    }).expect(200);
    const r = await ler(ana, rota()).expect(200);
    const salarios = corpoDe(r).salarios as {
      desde: string;
      ate: string | null;
      valorCentavos: number;
    }[];
    expect(salarios).toHaveLength(2);
    expect(salarios[0]).toMatchObject({
      desde: diaMais(-40),
      valorCentavos: 500000,
    });
    expect(salarios[0].ate).not.toBeNull();
    expect(salarios[1]).toMatchObject({
      desde: diaMais(-10),
      ate: null,
      valorCentavos: 550000,
    });
  });

  it('salário antes da admissão: 422; cbo malformado: 400', async () => {
    const r = await enviar('put', ana, rota(), {
      cbo: '415105',
      salario: { valorCentavos: 500000, desde: diaMais(-120) },
    }).expect(422);
    expect(corpoDe(r).message).toBe('salario desde anterior a admissao');
    await enviar('put', ana, rota(), { cbo: '4151' }).expect(400);
  });

  it('teto mensal de HE: inteiro 0..44640 volta no GET; fora da faixa = 400', async () => {
    await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      tetoHeMensalMinutos: 2400,
    }).expect(200);
    const saida = corpoDe(await ler(ana, rota()).expect(200));
    expect(saida.tetoHeMensalMinutos).toBe(2400);
    await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      tetoHeMensalMinutos: -1,
    }).expect(400);
    await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      tetoHeMensalMinutos: 50000,
    }).expect(400);
  });

  it('teto nulo volta como null no GET (nao vira 0)', async () => {
    await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      tetoHeMensalMinutos: 2400,
    }).expect(200);
    await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      tetoHeMensalMinutos: null,
    }).expect(200);
    const saida = corpoDe(await ler(ana, rota()).expect(200));
    expect(saida.tetoHeMensalMinutos).toBeNull();
  });

  it('escritório B não vê o mestre do vínculo de A (404, não 403)', async () => {
    const admB2 = await sessaoDe(emailAdmB);
    await ler(admB2, `/folha/mestres/${vinculoA}`).expect(404);
    await enviar('put', admB2, `/folha/mestres/${vinculoA}`, PUT_BASE()).expect(
      404,
    );
  });

  it('sem o módulo FOLHA ligado (escritório C): 403', async () => {
    const admC2 = await sessaoDe(emailAdmC);
    await ler(admC2, `/folha/mestres/${randomUUID()}`).expect(403);
    await ler(admC2, '/folha/convencoes').expect(403);
  });

  it('chave de destino: grava cifrada, volta no GET, 400 sem repetir o valor', async () => {
    const chave = '52998224725';
    const bancario = { banco: '001', agencia: '1234', conta: '56789-0' };
    await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      dadosBancarios: { ...bancario, chavePix: { tipo: 'CPF', valor: chave } },
    }).expect(200);

    const saida = corpoDe(await ler(ana, rota()).expect(200));
    expect(saida.dadosBancarios).toEqual({
      ...bancario,
      chavePix: { tipo: 'CPF', valor: chave },
    });
    await tenant.run(A, async (tx) => {
      const mestre = await tx.mestreFolha.findUnique({
        where: {
          vinculoId_escritorioId: { vinculoId: vinculoA, escritorioId: A },
        },
      });
      expect(mestre!.dadosBancarios).toMatch(/^v1\./);
      expect(mestre!.dadosBancarios).not.toContain(chave);
    });

    await tenant.run(A, async (tx) => {
      const trilha = await tx.auditoria.findMany({
        where: { escritorioId: A },
        select: { alvo: true, acao: true },
      });
      expect(trilha.length).toBeGreaterThan(0);
      expect(JSON.stringify(trilha)).not.toContain(chave);
    });

    const recusado = await enviar('put', ana, rota(), {
      ...PUT_BASE(),
      dadosBancarios: {
        ...bancario,
        chavePix: { tipo: 'CPF', valor: '529.982.247-24' },
      },
    }).expect(400);
    expect(JSON.stringify(recusado.body)).not.toContain('529.982.247-24');
  });

  it('auditoria: CRIOU, ALTEROU e LEU com recurso MestreFolha', async () => {
    await tenant.run(A, async (tx) => {
      const acoes = await tx.auditoria.findMany({
        where: { escritorioId: A, alvo: { startsWith: 'MestreFolha' } },
        orderBy: { em: 'asc' },
      });
      const sequencia = acoes.map((a) => a.acao);
      expect(sequencia).toContain('CRIOU');
      expect(sequencia).toContain('ALTEROU');
      expect(sequencia).toContain('LEU');
      // auditoria não pode conter dado sensível: só "MestreFolha:<uuid>"
      for (const a of acoes) {
        expect(a.alvo).toMatch(/^MestreFolha:[0-9a-f-]{36}$/);
      }
    });
  });
});

describe('Folha: convenções coletivas (HTTP)', () => {
  let ana: Sessao;
  const CCT = () => ({
    empresaClienteId: empresaA,
    nome: 'CCT Empregados',
    de: diaMais(-200),
    parametros: { adicionalHe50Bps: 6000, pisoSalarialCentavos: 170000 },
  });

  beforeAll(async () => {
    ana = await sessaoDe(emailAna);
  });

  it('POST valida os parametros fechado: chave inventada = 422', async () => {
    const r = await enviar('post', ana, '/folha/convencoes', {
      ...CCT(),
      parametros: { adicionalHe50Bps: 6000, bonusLivre: 1 },
    }).expect(422);
    expect(corpoDe(r).message).toBe('parametros da convencao invalidos');
  });

  it('POST cria, lista mostra, PUT editar vale, sobreposição e 404 nos erros', async () => {
    const criado = corpoDe(
      await enviar('post', ana, '/folha/convencoes', CCT()).expect(201),
    );
    expect(criado.id).toEqual(expect.any(String));
    expect(criado.parametros).toEqual({
      adicionalHe50Bps: 6000,
      pisoSalarialCentavos: 170000,
    });

    const lista = corpoDe(await ler(ana, '/folha/convencoes').expect(200));
    expect(lista).toHaveLength(1);

    // sobreposta (mesma empresa, periodo aberto): 422.
    await enviar('post', ana, '/folha/convencoes', {
      ...CCT(),
      nome: 'CCT Sobreposta',
      de: diaMais(-100),
    }).expect(422);

    // PUT troca os parametros (a propria vigencia nao colide consigo mesma; empresa nao muda).
    const editada = corpoDe(
      await enviar('put', ana, `/folha/convencoes/${criado.id as string}`, {
        nome: 'CCT Empregados rev1',
        de: diaMais(-200),
        parametros: { adicionalHe50Bps: 6500 },
      }).expect(200),
    );
    expect(editada.parametros).toEqual({ adicionalHe50Bps: 6500 });

    // GET individual devolve a versao editada (e audita LEU).
    const lida = corpoDe(
      await ler(ana, `/folha/convencoes/${criado.id as string}`).expect(200),
    );
    expect(lida.nome).toBe('CCT Empregados rev1');

    await ler(ana, `/folha/convencoes/${randomUUID()}`).expect(404);
    await enviar('post', ana, '/folha/convencoes', {
      ...CCT(),
      empresaClienteId: randomUUID(),
    }).expect(404);
  });

  it('mestre pode escolher a convencao da sua empresa; empresa errada = 422', async () => {
    // fecha a CCT aberta da suite antes (senao tudo cola nela):
    const lista = corpoDe(
      await ler(ana, '/folha/convencoes').expect(200),
    ) as unknown;
    const primeira = (lista as { id: string }[])[0];
    await enviar('put', ana, `/folha/convencoes/${primeira.id}`, {
      nome: 'CCT Empregados',
      de: diaMais(-200),
      ate: diaMais(-60),
      parametros: { adicionalHe50Bps: 6500 },
    }).expect(200);
    const conv = corpoDe(
      await enviar('post', ana, '/folha/convencoes', {
        ...CCT(),
        nome: 'CCT do Mestre',
        de: diaMais(-50),
      }).expect(201),
    );
    // ainda sem mestre no vinculo deste describe: PUT no mestre da CCT do dono do vinculo.
    // cria o mestre ja com a ponte:
    const m = corpoDe(
      await enviar('put', ana, `/folha/mestres/${vinculoA}`, {
        cbo: '415105',
        salario: { valorCentavos: 600000, desde: diaMais(-40) },
        convencaoFolhaId: conv.id as string,
      }).expect(200),
    );
    expect(m.convencaoFolhaId).toBe(conv.id);

    // convenio de outra empresa (escritório B cria a sua e tenta usar no vinculo de A — 404 no
    // POST de B primeiro; a ponte so aceita convenio da propria empresa/escritorio):
    await enviar('put', ana, `/folha/mestres/${vinculoA}`, {
      cbo: '415105',
      convencaoFolhaId: randomUUID(),
    }).expect(422);

    // null limpa a ponte:
    const limpo = corpoDe(
      await enviar('put', ana, `/folha/mestres/${vinculoA}`, {
        cbo: '415105',
        convencaoFolhaId: null,
      }).expect(200),
    );
    expect(limpo.convencaoFolhaId).toBeNull();
  });

  it('auditoria: CRIOU/ALTEROU/LEU com recurso ConvencaoFolha', async () => {
    await tenant.run(A, async (tx) => {
      const acoes = await tx.auditoria.findMany({
        where: { escritorioId: A, alvo: { startsWith: 'ConvencaoFolha' } },
        orderBy: { em: 'asc' },
      });
      const sequencia = acoes.map((a) => a.acao);
      expect(sequencia).toContain('CRIOU');
      expect(sequencia).toContain('ALTEROU');
      expect(sequencia).toContain('LEU');
      for (const a of acoes) {
        expect(a.alvo).toMatch(/^ConvencaoFolha:[0-9a-f-]{36}$/);
      }
    });
  });
});

describe('Descontos cadastrados no mestre (HTTP e PostgreSQL)', () => {
  let ana: Sessao;
  let endereco: string;

  beforeAll(async () => {
    ana = await sessaoDe(emailAna);
    endereco = `/folha/mestres/${await vinculoDe(A, admA, empresaA, diaMais(-90))}`;
  });

  it('serializa primeiras gravações, persiste cifras autenticadas e lê os campos do recibo', async () => {
    const [vt, beneficio] = await Promise.all([
      enviar('put', ana, endereco, {
        cbo: '415105',
        vtValorCentavos: 27_891,
      }).expect(200),
      enviar('put', ana, endereco, {
        cbo: '415105',
        beneficioValorCentavos: 9_876,
      }).expect(200),
    ]);
    const id = corpoDe(vt).id as string;
    expect(corpoDe(beneficio).id).toBe(id);
    const resposta = await ler(ana, endereco).expect(200);
    expect(resposta.headers['cache-control']).toBe('no-store');
    expect(corpoDe(resposta)).toMatchObject({
      id,
      vtValorCentavos: 27_891,
      beneficioValorCentavos: 9_876,
    });
    const linha = await tenant.run(A, (tx) =>
      tx.mestreFolha.findUniqueOrThrow({ where: { id } }),
    );
    const cripto = app.get(CriptografiaService);
    expect(linha.vtValorCentavos).toMatch(/^v1\./);
    expect(linha.beneficioValorCentavos).toMatch(/^v1\./);
    expect(
      cripto.decifrar(
        A,
        linha.vtValorCentavos!,
        aadDe('MestreFolha', 'vtValorCentavos', id, A),
      ),
    ).toBe('27891');
    expect(
      cripto.decifrar(
        A,
        linha.beneficioValorCentavos!,
        aadDe('MestreFolha', 'beneficioValorCentavos', id, A),
      ),
    ).toBe('9876');
    expect(() =>
      cripto.decifrar(
        A,
        linha.vtValorCentavos!,
        aadDe('MestreFolha', 'beneficioValorCentavos', id, A),
      ),
    ).toThrow();
    expect(() =>
      cripto.decifrar(
        A,
        linha.vtValorCentavos!,
        aadDe('MestreFolha', 'vtValorCentavos', randomUUID(), A),
      ),
    ).toThrow();

    const outro = await sessaoDe(emailAdmB);
    await ler(outro, endereco).expect(404);
    await enviar('put', outro, endereco, {
      cbo: '415105',
      vtValorCentavos: 1,
    }).expect(404);
    await tenant.run(B, async (tx) => {
      const invisivel = await tx.mestreFolha.findUnique({ where: { id } });
      expect(invisivel).toBeNull();
    });
    await expect(
      tenant.run(A, (tx) =>
        tx.mestreFolha.update({ where: { id }, data: { criadoPorId: admA } }),
      ),
    ).rejects.toThrow();
  });

  it('omite sem sobrescrever, limpa com null e valida valores estritamente', async () => {
    await enviar('put', ana, endereco, {
      cbo: '415105',
      vtValorCentavos: '100',
    }).expect(400);
    await enviar('put', ana, endereco, {
      cbo: '415105',
      beneficioValorCentavos: 1.5,
    }).expect(400);
    const semCampos = await enviar('put', ana, endereco, {
      cbo: '415105',
    }).expect(200);
    expect(corpoDe(semCampos)).toMatchObject({
      vtValorCentavos: 27_891,
      beneficioValorCentavos: 9_876,
    });
    const limpo = await enviar('put', ana, endereco, {
      cbo: '415105',
      vtValorCentavos: null,
    }).expect(200);
    expect(corpoDe(limpo)).toMatchObject({
      vtValorCentavos: null,
      beneficioValorCentavos: 9_876,
    });
  });

  it('recusa campo desconhecido, como o antigo vtDescontoManual', async () => {
    await enviar('put', ana, endereco, {
      cbo: '415105',
      vtDescontoManual: true,
    }).expect(400);
  });

  it('desfaz as cifras e a auditoria quando falha dentro da transação', async () => {
    const antes = await ler(ana, endereco).expect(200);
    const id = corpoDe(antes).id as string;
    const alvo = `MestreFolha:${id}`;
    const contar = () =>
      tenant.run(A, (tx) =>
        tx.auditoria.count({ where: { alvo, acao: 'ALTEROU' } }),
      );
    const trilhaAntes = await contar();
    const auditoria = app.get(AuditoriaService);
    const registrar = auditoria.registrar.bind(auditoria);
    const falha = jest
      .spyOn(auditoria, 'registrar')
      .mockImplementationOnce(async (...args) => {
        await registrar(...args);
        throw new Error('falha de teste apos auditoria');
      });
    try {
      const erro = await enviar('put', ana, endereco, {
        cbo: '415105',
        beneficioValorCentavos: 2,
      }).expect(500);
      expect(corpoDe(erro).message).toBe('gravacao nao realizada');
    } finally {
      falha.mockRestore();
    }
    expect(await contar()).toBe(trilhaAntes);
    expect(corpoDe(await ler(ana, endereco).expect(200))).toEqual(
      corpoDe(antes),
    );
  });
});
