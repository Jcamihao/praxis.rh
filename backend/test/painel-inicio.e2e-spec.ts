import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { LIMITE_VINCULOS } from '../src/ponto/ponto-leitura';
import { somarDias } from '../src/ponto/regras/dias';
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
  type UsuarioTeste,
} from './auth-fixtures';

// HTTP real do painel de pessoas (GET /pessoas/painel) e do inicio (GET /inicio): rotas, papel, modulos,
// filtros, validacoes, gestor, isolamento entre escritorios e teto de vinculos.
const sufixo = randomUUID().slice(0, 8);
const modulos = new ModulosService(new AuditoriaService());
const CNPJ_1 = '11222333000181';
const CNPJ_2 = '45723174000110';

let A: string;
let B: string;
let D: string;
let C: string;
let admA: UsuarioTeste;
let admB: UsuarioTeste;
let admC: UsuarioTeste;
let empresa1A: string;
let empresa2A: string;
let empresaB: string;
let vAna: string;
let vBruno: string;
let vCarla: string;
let vDiego: string;
let vOutroB: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const hoje = hojeEmSaoPaulo();
// Dia de semana (segunda a sexta = dia de trabalho na jornada padrao). Fim de semana: AUSENTE nao aparece.
const diaUtil = [1, 2, 3, 4, 5].includes(
  new Date(`${hoje}T12:00:00Z`).getUTCDay(),
);

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

const enviar = (
  metodo: 'post' | 'patch',
  s: Sessao,
  caminho: string,
  corpo?: unknown,
) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

async function criarPessoa(s: Sessao, nome: string): Promise<string> {
  const r = await enviar('post', s, '/pessoas', { nome }).expect(201);
  return (r.body as { id: string }).id;
}

async function criarVinculo(
  s: Sessao,
  pessoaId: string,
  dados: {
    empresaClienteId: string;
    cargo: string;
    dataAdmissao: string;
    area?: string;
  },
): Promise<string> {
  const r = await enviar(
    'post',
    s,
    `/pessoas/${pessoaId}/vinculos`,
    dados,
  ).expect(201);
  return (r.body as { id: string }).id;
}

const empresa = (escritorioId: string, nome: string, cnpj: string) => {
  const id = randomUUID();
  return tenant
    .run(escritorioId, (tx) =>
      tx.empresaCliente.create({ data: { id, escritorioId, nome, cnpj } }),
    )
    .then(() => id);
};

beforeAll(async () => {
  A = await criarEscritorio(`PIA-${sufixo}`);
  B = await criarEscritorio(`PIB-${sufixo}`);
  D = await criarEscritorio(`PID-${sufixo}`);
  C = await criarEscritorio(`PIC-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: `adm-a-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(A, {
    nome: 'Ana A',
    email: `ana-a-${sufixo}@escritorio.com`,
  });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: `adm-b-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(D, {
    nome: 'Adm D',
    email: `adm-d-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  admC = await criarUsuario(C, {
    nome: 'Adm C',
    email: `adm-c-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await tenant.run(
    A,
    (tx) =>
      modulos.ligar(tx, { escritorioId: A, usuarioId: admA.id }, 'PESSOAS'),
    { usuarioId: admA.id },
  );
  await tenant.run(
    A,
    (tx) =>
      modulos.ligar(tx, { escritorioId: A, usuarioId: admA.id }, 'FERIAS'),
    { usuarioId: admA.id },
  );
  await tenant.run(
    A,
    (tx) => modulos.ligar(tx, { escritorioId: A, usuarioId: admA.id }, 'PONTO'),
    { usuarioId: admA.id },
  );
  await tenant.run(
    B,
    (tx) =>
      modulos.ligar(tx, { escritorioId: B, usuarioId: admB.id }, 'PESSOAS'),
    { usuarioId: admB.id },
  );
  await tenant.run(
    C,
    (tx) =>
      modulos.ligar(tx, { escritorioId: C, usuarioId: admC.id }, 'PESSOAS'),
    { usuarioId: admC.id },
  );
  empresa1A = await empresa(A, 'Empresa 1', CNPJ_1);
  empresa2A = await empresa(A, 'Empresa 2', CNPJ_2);
  empresaB = await empresa(B, 'Empresa B', CNPJ_1);
  app = await criarApp();

  const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
  const sB = await sessaoDe(`adm-b-${sufixo}@escritorio.com`);
  const ana = await criarPessoa(s, 'Ana Souza');
  const bruno = await criarPessoa(s, 'Bruno Lima');
  const carla = await criarPessoa(s, 'Carla Dias');
  const diego = await criarPessoa(s, 'Diego Rocha');
  const admissao = '2024-03-04';
  vAna = await criarVinculo(s, ana, {
    empresaClienteId: empresa1A,
    cargo: 'Analista',
    dataAdmissao: admissao,
  });
  vBruno = await criarVinculo(s, bruno, {
    empresaClienteId: empresa1A,
    cargo: 'Gerente',
    dataAdmissao: admissao,
  });
  vCarla = await criarVinculo(s, carla, {
    empresaClienteId: empresa1A,
    cargo: 'Assistente',
    dataAdmissao: admissao,
  });
  vDiego = await criarVinculo(s, diego, {
    empresaClienteId: empresa2A,
    cargo: 'Fiscal',
    dataAdmissao: admissao,
  });
  const outro = await criarPessoa(sB, 'Outra Pessoa');
  vOutroB = await criarVinculo(sB, outro, {
    empresaClienteId: empresaB,
    cargo: 'Auxiliar',
    dataAdmissao: admissao,
  });

  // Area: Ana e Bruno em Contabil; Diego em Fiscal; Carla sem area.
  await enviar('patch', s, `/vinculos/${vAna}`, { area: 'Contábil' }).expect(
    200,
  );
  await enviar('patch', s, `/vinculos/${vBruno}`, { area: 'Contábil' }).expect(
    200,
  );
  await enviar('patch', s, `/vinculos/${vDiego}`, { area: 'Fiscal' }).expect(
    200,
  );

  // Ponto de hoje: Ana chega 09:30 (atrasada), Bruno 08:50 (no horario). Carla e Diego sem marcacao.
  await request(app.getHttpServer())
    .put(`/ponto/${vAna}/${hoje}`)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send({ entrada: '09:30' })
    .expect(200);
  await request(app.getHttpServer())
    .put(`/ponto/${vBruno}/${hoje}`)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send({ entrada: '08:50' })
    .expect(200);

  // Pedido de ferias da Carla (PEDIDA), com motivo: o inicio devolve o motivo decifrado.
  const inicio = somarDias(hoje, 40);
  await enviar('post', s, '/ausencias/pedidos', {
    vinculoId: vCarla,
    tipo: 'FERIAS',
    inicio,
    fim: somarDias(inicio, 4),
    observacao: 'consulta medica',
  }).expect(201);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C, D]);
  await prisma.$disconnect();
});

describe('GET /pessoas/painel', () => {
  it('sem sessao: 401', async () => {
    await request(app.getHttpServer()).get('/pessoas/painel').expect(401);
  });

  it('escritorio sem modulo PESSOAS: 403', async () => {
    await ler(
      await sessaoDe(`adm-d-${sufixo}@escritorio.com`),
      '/pessoas/painel',
    ).expect(403);
  });

  it('admin: 200, sem cache, contadores, areas em ordem e so o escritorio do token', async () => {
    const r = await ler(
      await sessaoDe(`adm-a-${sufixo}@escritorio.com`),
      '/pessoas/painel',
    ).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const corpo = r.body as {
      data: string;
      contadores: Record<string, number | null>;
      areas: {
        area: string | null;
        total: number;
        itens: { nome: string; vinculoId: string }[];
      }[];
    };
    expect(corpo.data).toBe(hoje);
    expect(corpo.contadores).toEqual({
      todos: 4,
      naEmpresa: 2,
      atrasados: 1,
      ausentes: diaUtil ? 2 : 0,
      emFerias: 0,
    });
    expect(corpo.areas.map((a) => a.area)).toEqual([
      'Contábil',
      'Fiscal',
      null,
    ]);
    expect(corpo.areas[0].itens.map((i) => i.nome)).toEqual([
      'Ana Souza',
      'Bruno Lima',
    ]);
    expect(JSON.stringify(corpo)).not.toContain('Outra Pessoa');
  });

  it('item: situacao do dia, entrada, saldo de ferias, banco e gestor (nulo quando nao ha)', async () => {
    const r = await ler(
      await sessaoDe(`adm-a-${sufixo}@escritorio.com`),
      '/pessoas/painel',
    ).expect(200);
    const areas = (r.body as { areas: { itens: Record<string, unknown>[] }[] })
      .areas;
    const ana = areas[0].itens[0];
    expect(ana).toMatchObject({
      vinculoId: vAna,
      nome: 'Ana Souza',
      cargo: 'Analista',
      situacaoDia: 'ATRASADO',
      entrada: '09:30',
      atrasoMin: 30,
      dataAdmissao: '2024-03-04',
      gestor: null,
    });
    expect(typeof ana.saldoFeriasDias).toBe('number');
    expect(typeof ana.bancoHorasMin).toBe('number');
    expect(Object.keys(ana).sort()).toEqual(
      [
        'area',
        'atrasoMin',
        'bancoHorasMin',
        'cargo',
        'dataAdmissao',
        'entrada',
        'gestor',
        'nome',
        'pessoaId',
        'saldoFeriasDias',
        'situacaoDia',
        'vinculoId',
      ].sort(),
    );
    // Nada de CPF, RG, telefone ou endereco no painel.
    expect(JSON.stringify(r.body)).not.toMatch(/cpf|rg"|telefone|endereco/i);
  });

  it('gestor aparece com o nome decifrado', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    await enviar('patch', s, `/vinculos/${vAna}`, {
      gestorVinculoId: vBruno,
    }).expect(200);
    const r = await ler(s, '/pessoas/painel').expect(200);
    const ana = (
      r.body as { areas: { itens: { vinculoId: string; gestor: unknown }[] }[] }
    ).areas[0].itens[0];
    expect(ana.gestor).toEqual({ vinculoId: vBruno, nome: 'Bruno Lima' });
  });

  it('filtro de situacao: NA_EMPRESA (presentes e atrasados), ATRASADO; contadores nao mudam', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const naEmpresa = await ler(
      s,
      '/pessoas/painel?situacao=NA_EMPRESA',
    ).expect(200);
    const nomesNa = (
      naEmpresa.body as { areas: { itens: { nome: string }[] }[] }
    ).areas.flatMap((a) => a.itens.map((i) => i.nome));
    expect(nomesNa.sort()).toEqual(['Ana Souza', 'Bruno Lima']);
    expect(
      (naEmpresa.body as { contadores: { todos: number } }).contadores.todos,
    ).toBe(4);
    const atrasado = await ler(s, '/pessoas/painel?situacao=ATRASADO').expect(
      200,
    );
    const nomesAt = (
      atrasado.body as { areas: { itens: { nome: string }[] }[] }
    ).areas.flatMap((a) => a.itens.map((i) => i.nome));
    expect(nomesAt).toEqual(['Ana Souza']);
  });

  it('busca sem acento e sem caixa, por nome e por cargo; contadores continuam os mesmos', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const porNome = await ler(s, '/pessoas/painel?busca=SOUZA').expect(200);
    const nomes = (
      porNome.body as { areas: { itens: { nome: string }[] }[] }
    ).areas.flatMap((a) => a.itens.map((i) => i.nome));
    expect(nomes).toEqual(['Ana Souza']);
    expect(
      (porNome.body as { contadores: { todos: number } }).contadores.todos,
    ).toBe(4);
    const porCargo = await ler(s, '/pessoas/painel?busca=gerente').expect(200);
    const cargos = (
      porCargo.body as { areas: { itens: { nome: string }[] }[] }
    ).areas.flatMap((a) => a.itens.map((i) => i.nome));
    expect(cargos).toEqual(['Bruno Lima']);
  });

  it('empresa de outro escritorio: 404 generico; uuid invalido e filtros invalidos: 400', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const outraEmpresa = await empresa(B, 'Empresa B2', '45723174000110');
    const alheia = await ler(
      s,
      `/pessoas/painel?empresaClienteId=${outraEmpresa}`,
    ).expect(404);
    expect(alheia.body).not.toHaveProperty('areas');
    await ler(s, '/pessoas/painel?empresaClienteId=nao-e-uuid').expect(400);
    const situacao = await ler(s, '/pessoas/painel?situacao=INVENTADO').expect(
      400,
    );
    expect(JSON.stringify(situacao.body)).not.toContain('INVENTADO');
    await ler(s, `/pessoas/painel?busca=${'x'.repeat(121)}`).expect(400);
  });

  it('isolamento: escritorio B so ve a propria pessoa e, sem ponto, campos de ponto e ferias vem nulos', async () => {
    const r = await ler(
      await sessaoDe(`adm-b-${sufixo}@escritorio.com`),
      '/pessoas/painel',
    ).expect(200);
    const corpo = r.body as {
      contadores: Record<string, number | null>;
      areas: {
        itens: {
          nome: string;
          situacaoDia: unknown;
          entrada: unknown;
          saldoFeriasDias: unknown;
          bancoHorasMin: unknown;
        }[];
      }[];
    };
    expect(corpo.contadores).toEqual({
      todos: 1,
      naEmpresa: null,
      atrasados: null,
      ausentes: null,
      emFerias: null,
    });
    const item = corpo.areas[0].itens[0];
    expect(item.nome).toBe('Outra Pessoa');
    expect(item).toMatchObject({
      situacaoDia: null,
      entrada: null,
      saldoFeriasDias: null,
      bancoHorasMin: null,
    });
  });

  it('um acima do teto de vinculos ativos: 422 antes de decifrar qualquer nome', async () => {
    const s = await sessaoDe(`adm-c-${sufixo}@escritorio.com`);
    const empresaC = await empresa(C, 'Empresa C', CNPJ_1);
    await tenant.run(C, async (tx) => {
      const pessoas = Array.from({ length: LIMITE_VINCULOS + 1 }, () =>
        randomUUID(),
      );
      await tx.pessoa.createMany({
        data: pessoas.map((id) => ({ id, escritorioId: C, nome: 'x' })),
      });
      await tx.vinculo.createMany({
        data: pessoas.map((pessoaId) => ({
          id: randomUUID(),
          escritorioId: C,
          pessoaId,
          empresaClienteId: empresaC,
          cargo: 'Teste',
          dataAdmissao: new Date('2024-01-02T00:00:00Z'),
          criadoPorId: admC.id,
        })),
      });
    });
    await ler(s, '/pessoas/painel').expect(422);
  });
});

describe('PATCH /vinculos: area e gestor', () => {
  it('area vazia ou com 61 caracteres: 400', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    await enviar('patch', s, `/vinculos/${vCarla}`, { area: '   ' }).expect(
      400,
    );
    await enviar('patch', s, `/vinculos/${vCarla}`, {
      area: 'a'.repeat(61),
    }).expect(400);
  });

  it('gestor igual ao proprio vinculo: 422', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    await enviar('patch', s, `/vinculos/${vCarla}`, {
      gestorVinculoId: vCarla,
    }).expect(422);
  });

  it('ciclo de dois niveis (Bruno gestor de Ana, que ja e gestora de Bruno): 422', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    await enviar('patch', s, `/vinculos/${vBruno}`, {
      gestorVinculoId: vAna,
    }).expect(422);
  });

  it('gestor de outra empresa-cliente: 422', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    await enviar('patch', s, `/vinculos/${vDiego}`, {
      gestorVinculoId: vCarla,
    }).expect(422);
  });

  it('gestor de outro escritorio: 404 generico', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const r = await enviar('patch', s, `/vinculos/${vCarla}`, {
      gestorVinculoId: vOutroB,
    }).expect(404);
    expect(JSON.stringify(r.body)).not.toContain(vOutroB);
  });

  it('null limpa a area e o gestor', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    await enviar('patch', s, `/vinculos/${vAna}`, {
      gestorVinculoId: null,
      area: null,
    }).expect(200);
    const r = await ler(s, '/pessoas/painel?busca=souza').expect(200);
    const ana = (
      r.body as { areas: { area: unknown; itens: { gestor: unknown }[] }[] }
    ).areas[0];
    expect(ana.area).toBeNull();
    expect(ana.itens[0].gestor).toBeNull();
    await enviar('patch', s, `/vinculos/${vAna}`, {
      gestorVinculoId: vBruno,
      area: 'Contábil',
    }).expect(200);
  });
});

describe('restricoes de banco (como praxis_rh_app)', () => {
  it('gestor de outro escritorio e barrado pela FK composta; gestor proprio, pelo CHECK', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Vinculo" SET "gestorVinculoId" = ${vOutroB} WHERE "id" = ${vCarla} AND "escritorioId" = ${A}`,
      ),
    ).rejects.toThrow();
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Vinculo" SET "gestorVinculoId" = ${vCarla} WHERE "id" = ${vCarla} AND "escritorioId" = ${A}`,
      ),
    ).rejects.toThrow();
  });
});

describe('GET /inicio', () => {
  it('sem sessao: 401; escritorio sem PESSOAS: 403', async () => {
    await request(app.getHttpServer()).get('/inicio').expect(401);
    await ler(
      await sessaoDe(`adm-d-${sufixo}@escritorio.com`),
      '/inicio',
    ).expect(403);
  });

  it('escritorio com modulos: formato, sem cache, chegadas, pedidos (motivo decifrado), pendencias e lembretes', async () => {
    const r = await ler(
      await sessaoDe(`adm-a-${sufixo}@escritorio.com`),
      '/inicio',
    ).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const corpo = r.body as Record<string, unknown> & {
      data: string;
      naEmpresa: { presentes: number; total: number };
      atrasos: number;
      ausentes: number;
      pedidos: number;
      chegadas: {
        nome: string;
        iniciais: string;
        entrada: string;
        atrasado: boolean;
      }[];
      pedidosPendentes: {
        nome: string;
        motivo: string | null;
        dias: number;
        tipo: string;
      }[];
      pendenciasPonto: { descricao: string; nome: string }[];
      lembretes: { atrasados: number; hoje: number; proximos7Dias: number };
    };
    expect(corpo.data).toBe(hoje);
    expect(corpo.naEmpresa).toEqual({ presentes: 2, total: 4 });
    expect(corpo.atrasos).toBe(1);
    expect(corpo.ausentes).toBe(diaUtil ? 2 : 0);
    expect(corpo.pedidos).toBe(1);
    expect(
      corpo.chegadas.map((c) => [c.nome, c.iniciais, c.entrada, c.atrasado]),
    ).toEqual([
      ['Bruno Lima', 'BL', '08:50', false],
      ['Ana Souza', 'AS', '09:30', true],
    ]);
    expect(corpo.pedidosPendentes).toHaveLength(1);
    expect(corpo.pedidosPendentes[0]).toMatchObject({
      nome: 'Carla Dias',
      motivo: 'consulta medica',
      tipo: 'FERIAS',
      dias: 5,
    });
    expect(corpo.pendenciasPonto.length).toBeGreaterThan(0);
    expect(corpo.pendenciasPonto.length).toBeLessThanOrEqual(10);
    expect(
      corpo.pendenciasPonto.every((p) => p.descricao === 'Sem registro'),
    ).toBe(true);
    expect(typeof corpo.lembretes.atrasados).toBe('number');
    expect(typeof corpo.lembretes.hoje).toBe('number');
    expect(typeof corpo.lembretes.proximos7Dias).toBe('number');
    expect(JSON.stringify(corpo)).not.toContain('Outra Pessoa');
  });

  it('escritorio sem PONTO e FERIAS: campos vem nulos ou vazios, sem erro', async () => {
    const r = await ler(
      await sessaoDe(`adm-b-${sufixo}@escritorio.com`),
      '/inicio',
    ).expect(200);
    expect(r.body).toMatchObject({
      naEmpresa: null,
      atrasos: null,
      ausentes: null,
      pedidos: null,
      chegadas: [],
      pedidosPendentes: [],
      pendenciasPonto: [],
    });
    expect(r.body).toHaveProperty('lembretes');
  });
});

describe('vinculos fora de hoje nao entram', () => {
  it('desligado ontem e admitido amanha ficam fora do painel e do total do inicio', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const antiga = await criarPessoa(s, 'Eva Desligada');
    const futuro = await criarPessoa(s, 'Fabio Futuro');
    const vAntiga = await criarVinculo(s, antiga, {
      empresaClienteId: empresa1A,
      cargo: 'Auxiliar',
      dataAdmissao: '2024-03-04',
    });
    await enviar('patch', s, `/vinculos/${vAntiga}`, {
      dataDesligamento: somarDias(hoje, -1),
    }).expect(200);
    await criarVinculo(s, futuro, {
      empresaClienteId: empresa1A,
      cargo: 'Auxiliar',
      dataAdmissao: somarDias(hoje, 1),
    });
    const painel = await ler(s, '/pessoas/painel').expect(200);
    const corpo = painel.body as { contadores: { todos: number } };
    expect(corpo.contadores.todos).toBe(4);
    expect(JSON.stringify(painel.body)).not.toMatch(/Eva|Fabio/);
    const inicio = await ler(s, '/inicio').expect(200);
    expect(
      (inicio.body as { naEmpresa: { total: number } }).naEmpresa.total,
    ).toBe(4);
  });
});

describe('auditoria de leitura', () => {
  const leituras = () =>
    tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { acao: 'LEU' },
        select: { alvo: true, usuarioId: true },
      }),
    );

  it('GET /pessoas/painel nao grava LEU (so decifra o nome)', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const antes = (await leituras()).length;
    await ler(s, '/pessoas/painel').expect(200);
    expect((await leituras()).length).toBe(antes);
  });

  it('GET /inicio grava um LEU de Ausencia (motivo devolvido), so com ids, sem dado pessoal', async () => {
    const s = await sessaoDe(`adm-a-${sufixo}@escritorio.com`);
    const antes = (await leituras()).length;
    await ler(s, '/inicio').expect(200);
    const depois = await leituras();
    expect(depois.length).toBe(antes + 1);
    expect(depois.every((l) => ['Ausencia', 'Pessoa'].includes(l.alvo))).toBe(
      true,
    );
    const linha = await tenant.run(A, (tx) =>
      tx.auditoria.findFirst({
        where: { acao: 'LEU', alvo: 'Ausencia' },
        orderBy: { em: 'desc' },
      }),
    );
    expect(Object.keys(linha ?? {}).sort()).toEqual(
      ['acao', 'alvo', 'em', 'escritorioId', 'id', 'usuarioId'].sort(),
    );
    expect(JSON.stringify(linha)).not.toMatch(/consulta|Ana|Bruno|Carla/);
  });
});
