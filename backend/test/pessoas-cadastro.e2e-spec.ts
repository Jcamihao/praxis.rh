import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { ModulosService } from '../src/modulos/modulos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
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

// HTTP real do cadastro de pessoas e dos vinculos: listagem, detalhe (LEU), correcao (ALTEROU),
// vinculos (CRIOU/ALTEROU), erros do contrato, isolamento entre escritorios e idempotencia.
const modulos = new ModulosService(new AuditoriaService());
const pessoas = new PessoasService(
  tenant,
  new AuditoriaService(),
  new CriptografiaService(),
);
const sufixo = randomUUID().slice(0, 8);
const CNPJ = '11222333000181';
const CPF = '52998224725';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let A: string;
let B: string;
let D: string;
let admA: UsuarioTeste;
let anaA: UsuarioTeste;
let admB: UsuarioTeste;
let app: NestExpressApplication;
let cookie: string;
let csrf: string;
let cookieB: string;
let csrfB: string;
let carla: string;
let bruno: string;
let erica: string;
let empresa1: string;
let empresa2: string;
let empresaB: string;
let pessoaB: string;
let admissaoCarlaEmp2: string;
let admissaoOutro: string;

type Sessao = { cookie: string; csrf: string };
type Erro = { statusCode?: number; message: string };
type Vin = {
  id: string;
  pessoaId: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
  situacao: string;
  admissaoId: string | null;
};
type Detalhe = {
  id: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  telefone: string | null;
  vinculos: Vin[];
  admissoes: {
    id: string;
    cargo: string;
    status: string;
    dataInicio: string;
  }[];
};
type Lista = {
  itens: { id: string; nome: string }[];
  total: number;
  pagina: number;
};
// Corpo JSON da resposta com o tipo declarado no ponto de uso (o supertest devolve any).
const resposta = <T>(r: { body: unknown }): T => r.body as T;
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
  s: Sessao,
  metodo: 'post' | 'patch',
  caminho: string,
  corpo?: unknown,
) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

const ligar = (escritorioId: string, admin: UsuarioTeste) =>
  tenant.run(
    escritorioId,
    (tx) => modulos.ligar(tx, { escritorioId, usuarioId: admin.id }, 'PESSOAS'),
    {
      usuarioId: admin.id,
    },
  );

const CNPJ_OK = CNPJ;
async function criarEmpresa(
  escritorioId: string,
  nome: string,
  cnpj = CNPJ_OK,
): Promise<string> {
  const id = randomUUID();
  await tenant.run(escritorioId, (tx) =>
    tx.empresaCliente.create({ data: { id, escritorioId, nome, cnpj } }),
  );
  return id;
}

async function criarPessoa(
  escritorioId: string,
  usuarioId: string,
  nome: string,
): Promise<string> {
  return (await pessoas.criar(escritorioId, usuarioId, nome)).id;
}

// Vinculo direto no banco (fixture): pula a regra de um-ativo para montar cenarios de DESLIGADO.
async function vinculoDireto(
  escritorioId: string,
  usuarioId: string,
  pessoaId: string,
  empresaId: string,
  dados: {
    dataAdmissao: string;
    dataDesligamento?: string | null;
    admissaoId?: string;
  },
) {
  await tenant.run(escritorioId, (tx) =>
    tx.vinculo.create({
      data: {
        id: randomUUID(),
        escritorioId,
        pessoaId,
        empresaClienteId: empresaId,
        cargo: 'Analista',
        dataAdmissao: new Date(`${dados.dataAdmissao}T00:00:00Z`),
        dataDesligamento: dados.dataDesligamento
          ? new Date(`${dados.dataDesligamento}T00:00:00Z`)
          : null,
        admissaoId: dados.admissaoId ?? null,
        criadoPorId: usuarioId,
      },
    }),
  );
}

async function admissaoDireta(
  escritorioId: string,
  usuarioId: string,
  pessoaId: string,
  empresaId: string,
): Promise<string> {
  const id = randomUUID();
  await tenant.run(escritorioId, (tx) =>
    tx.admissao.create({
      data: {
        id,
        escritorioId,
        empresaClienteId: empresaId,
        pessoaId,
        cargo: 'Analista',
        dataInicio: new Date('2027-01-04T00:00:00Z'),
        status: 'AGUARDANDO_CANDIDATO',
        criadoPorId: usuarioId,
      },
    }),
  );
  return id;
}

// Dia civil de Sao Paulo de dois dias atras: passado, sem depender do dia em que o teste roda.
const dataPassada = hojeEmSaoPaulo(
  new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
);

beforeAll(async () => {
  A = await criarEscritorio(`CA-${sufixo}`);
  B = await criarEscritorio(`CB-${sufixo}`);
  D = await criarEscritorio(`CD-${sufixo}`);
  anaA = await criarUsuario(A, {
    nome: 'Ana A',
    email: `cana-${sufixo}@escritorio.com`,
  });
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: `cadm-a-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: `cadm-b-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(D, {
    nome: 'Adm D',
    email: `cadm-d-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await ligar(A, admA);
  await ligar(B, admB);
  app = await criarApp();

  const s = await sessaoDe(anaA.email);
  cookie = s.cookie;
  csrf = s.csrf;
  const sB = await sessaoDe(admB.email);
  cookieB = sB.cookie;
  csrfB = sB.csrf;

  empresa1 = await criarEmpresa(A, 'Empresa Um');
  // CNPJ unico por escritorio: a segunda empresa do A usa outro digito verificador valido.
  empresa2 = await criarEmpresa(A, 'Empresa Dois', '11444777000161');
  empresaB = await criarEmpresa(B, 'Empresa de B');
  carla = await criarPessoa(A, anaA.id, 'Carla Lima');
  bruno = await criarPessoa(A, anaA.id, 'Bruno Alves');
  erica = await criarPessoa(A, anaA.id, 'Érica Dias');
  pessoaB = await criarPessoa(B, admB.id, 'Pessoa de B');
  await tenant.run(A, (tx) =>
    pessoas.salvarDados(tx, A, carla, {
      cpf: CPF,
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100, Centro',
      telefone: '11999990000',
    }),
  );
  admissaoCarlaEmp2 = await admissaoDireta(A, anaA.id, carla, empresa2);
  admissaoOutro = await admissaoDireta(A, anaA.id, erica, empresa2);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, D]);
  await prisma.$disconnect();
});

const sessaoA = (): Sessao => ({ cookie, csrf });
const sessaoB = (): Sessao => ({ cookie: cookieB, csrf: csrfB });

describe('autenticacao e modulo', () => {
  it('sem cookie: 401 na listagem e no detalhe', async () => {
    await request(app.getHttpServer()).get('/pessoas').expect(401);
    await request(app.getHttpServer()).get(`/pessoas/${carla}`).expect(401);
  });

  it('escritorio sem modulo PESSOAS: 403 nas rotas novas', async () => {
    const sD = await sessaoDe(`cadm-d-${sufixo}@escritorio.com`);
    const r = await ler(sD, '/pessoas').expect(403);
    expect(resposta<Erro>(r)).toEqual({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
  });
});

describe('GET /pessoas', () => {
  it('lista so id e nome, ordenados por nome, sem dado cifrado', async () => {
    const r = await ler(sessaoA(), '/pessoas').expect(200);
    expect(resposta<Lista>(r).total).toBe(3);
    expect(resposta<Lista>(r).pagina).toBe(1);
    expect(
      resposta<Lista>(r).itens.map((p: { nome: string }) => p.nome),
    ).toEqual(['Bruno Alves', 'Carla Lima', 'Érica Dias']);
    for (const item of resposta<Lista>(r).itens)
      expect(Object.keys(item).sort()).toEqual(['id', 'nome']);
    expect(JSON.stringify(resposta<unknown>(r))).not.toContain('v1.');
    expect(JSON.stringify(resposta<unknown>(r))).not.toContain(CPF);
  });

  it('busca sem acento e sem caixa', async () => {
    const r = await ler(sessaoA(), '/pessoas?busca=erica').expect(200);
    expect(resposta<Lista>(r).itens).toEqual([
      { id: erica, nome: 'Érica Dias' },
    ]);
  });

  it('nao acha pessoa de outro escritorio', async () => {
    const r = await ler(sessaoA(), '/pessoas?busca=pessoa%20de%20b').expect(
      200,
    );
    expect(resposta<Lista>(r).total).toBe(0);
  });

  it('situacao e empresa: ATIVO e DESLIGADO dependem dos vinculos', async () => {
    const semVinculo = await ler(sessaoA(), '/pessoas?situacao=ATIVO').expect(
      200,
    );
    expect(resposta<Lista>(semVinculo).total).toBe(0);
    await vinculoDireto(A, anaA.id, bruno, empresa2, {
      dataAdmissao: '2026-01-05',
      dataDesligamento: '2026-03-01',
    });
    await vinculoDireto(A, anaA.id, carla, empresa1, {
      dataAdmissao: '2026-02-01',
    });
    const desligadas = await ler(
      sessaoA(),
      '/pessoas?situacao=DESLIGADO',
    ).expect(200);
    expect(resposta<Lista>(desligadas).itens).toEqual([
      { id: bruno, nome: 'Bruno Alves' },
    ]);
    const ativas = await ler(sessaoA(), '/pessoas?situacao=ATIVO').expect(200);
    expect(resposta<Lista>(ativas).itens).toEqual([
      { id: carla, nome: 'Carla Lima' },
    ]);
    const porEmpresa = await ler(
      sessaoA(),
      `/pessoas?empresaClienteId=${empresa1}`,
    ).expect(200);
    expect(resposta<Lista>(porEmpresa).itens).toEqual([
      { id: carla, nome: 'Carla Lima' },
    ]);
  });

  it('parametros invalidos = 400', async () => {
    await ler(sessaoA(), '/pessoas?pagina=0').expect(400);
    await ler(sessaoA(), '/pessoas?pagina=abc').expect(400);
    await ler(sessaoA(), '/pessoas?situacao=X').expect(400);
    await ler(sessaoA(), '/pessoas?empresaClienteId=nao-uuid').expect(400);
  });
});

describe('GET /pessoas/:id', () => {
  it('detalhe com dados decifrados, vinculos e admissoes, e grava LEU', async () => {
    const r = await ler(sessaoA(), `/pessoas/${carla}`).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const lista = await ler(sessaoA(), '/pessoas').expect(200);
    expect(lista.headers['cache-control']).toBe('no-store');
    expect(resposta<Detalhe>(r)).toEqual(
      expect.objectContaining({
        id: carla,
        nome: 'Carla Lima',
        cpf: CPF,
        rg: '12.345.678-9',
        nascimento: '1990-05-17',
        telefone: '11999990000',
      }),
    );
    expect(resposta<Detalhe>(r).vinculos.length).toBeGreaterThan(0);
    expect(resposta<Detalhe>(r).admissoes).toEqual([
      expect.objectContaining({
        id: admissaoCarlaEmp2,
        cargo: 'Analista',
        status: 'AGUARDANDO_CANDIDATO',
        dataInicio: '2027-01-04',
      }),
    ]);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { alvo: `Pessoa:${carla}`, acao: 'LEU' },
      }),
    );
    expect(trilha.length).toBeGreaterThan(0);
  });

  it('id de outro escritorio = 404 generico, sem vazar', async () => {
    const r = await ler(sessaoA(), `/pessoas/${pessoaB}`).expect(404);
    expect(resposta<Erro>(r).message).toBe('nao encontrado');
    expect(JSON.stringify(resposta<unknown>(r))).not.toContain('Pessoa de B');
  });

  it('id que nao e UUID = 400', async () => {
    await ler(sessaoA(), '/pessoas/nao-uuid').expect(400);
  });
});

describe('PATCH /pessoas/:id', () => {
  it('corrige o telefone; a mesma chamada de novo devolve o mesmo resultado', async () => {
    const corpo = { telefone: '(11) 90000-1111' };
    const primeira = await enviar(
      sessaoA(),
      'patch',
      `/pessoas/${carla}`,
      corpo,
    ).expect(200);
    expect(resposta<Detalhe>(primeira).telefone).toBe('11900001111');
    const segunda = await enviar(
      sessaoA(),
      'patch',
      `/pessoas/${carla}`,
      corpo,
    ).expect(200);
    expect(resposta<Detalhe>(segunda)).toEqual(resposta<Detalhe>(primeira));
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { alvo: `Pessoa:${carla}`, acao: 'ALTEROU' },
      }),
    );
    expect(trilha.length).toBeGreaterThanOrEqual(2);
  });

  it('corrige o nome', async () => {
    const r = await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      nome: 'Carla Lima Souza',
    }).expect(200);
    expect(resposta<Detalhe>(r).nome).toBe('Carla Lima Souza');
  });

  it('corpo vazio, campo a mais ou de outro escritorio = 400', async () => {
    await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {}).expect(400);
    await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      nome: 'X',
      escritorioId: B,
    }).expect(400);
  });

  it('null explicito limpa o campo salvo; null no nome = 400', async () => {
    await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      telefone: '11900001111',
    }).expect(200);
    const limpo = await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      telefone: null,
    }).expect(200);
    expect(resposta<Detalhe>(limpo).telefone).toBeNull();
    const conferido = await ler(sessaoA(), `/pessoas/${carla}`);
    expect(resposta<Detalhe>(conferido).telefone).toBeNull();
    await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      nome: null,
    }).expect(400);
  });

  it('data de nascimento futura = 422; CPF com digito errado = 422', async () => {
    await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      nascimento: '2999-01-01',
    }).expect(422);
    await enviar(sessaoA(), 'patch', `/pessoas/${carla}`, {
      cpf: '111.111.111-11',
    }).expect(422);
  });

  it('pessoa de outro escritorio = 404', async () => {
    await enviar(sessaoA(), 'patch', `/pessoas/${pessoaB}`, {
      nome: 'Invasor',
    }).expect(404);
    const confere = await tenant.run(B, (tx) =>
      tx.pessoa.findUnique({ where: { id: pessoaB } }),
    );
    expect(confere).not.toBeNull();
  });

  it('o escritorio B nao ve a pessoa do A', async () => {
    await ler(sessaoB(), `/pessoas/${carla}`).expect(404);
  });
});

describe('POST /pessoas/:id/vinculos', () => {
  it('cria com situacao ATIVO e grava CRIOU Vinculo', async () => {
    const r = await enviar(sessaoA(), 'post', `/pessoas/${erica}/vinculos`, {
      empresaClienteId: empresa1,
      cargo: '  Auxiliar  ',
      dataAdmissao: '2026-06-01',
    }).expect(201);
    expect(resposta<Vin>(r)).toEqual(
      expect.objectContaining({
        pessoaId: erica,
        empresaClienteId: empresa1,
        cargo: 'Auxiliar',
        dataAdmissao: '2026-06-01',
        dataDesligamento: null,
        situacao: 'ATIVO',
      }),
    );
    expect(resposta<Vin>(r).id).toMatch(UUID_RE);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { alvo: `Vinculo:${resposta<Vin>(r).id}`, acao: 'CRIOU' },
      }),
    );
    expect(trilha.length).toBe(1);
  });

  it('segundo vinculo ativo na mesma empresa = 409', async () => {
    const r = await enviar(sessaoA(), 'post', `/pessoas/${erica}/vinculos`, {
      empresaClienteId: empresa1,
      cargo: 'Auxiliar',
      dataAdmissao: '2026-07-01',
    }).expect(409);
    expect(resposta<Erro>(r).message).toBe(
      'ja existe vinculo ativo nesta empresa',
    );
  });

  it('data inexistente = 400; empresa ou pessoa de outro escritorio = 404', async () => {
    await enviar(sessaoA(), 'post', `/pessoas/${erica}/vinculos`, {
      empresaClienteId: empresa2,
      cargo: 'Auxiliar',
      dataAdmissao: '2026-02-30',
    }).expect(400);
    await enviar(sessaoA(), 'post', `/pessoas/${erica}/vinculos`, {
      empresaClienteId: empresaB,
      cargo: 'Auxiliar',
      dataAdmissao: '2026-06-01',
    }).expect(404);
    await enviar(sessaoA(), 'post', `/pessoas/${pessoaB}/vinculos`, {
      empresaClienteId: empresa1,
      cargo: 'Auxiliar',
      dataAdmissao: '2026-06-01',
    }).expect(404);
  });

  it('admissao de outra pessoa = 422; admissao que ja gerou vinculo = 409', async () => {
    await enviar(sessaoA(), 'post', `/pessoas/${bruno}/vinculos`, {
      empresaClienteId: empresa2,
      cargo: 'Auxiliar',
      dataAdmissao: '2026-06-01',
      admissaoId: admissaoCarlaEmp2,
    }).expect(422);
    await enviar(sessaoA(), 'post', `/pessoas/${carla}/vinculos`, {
      empresaClienteId: empresa2,
      cargo: 'Analista',
      dataAdmissao: '2027-01-04',
      admissaoId: admissaoCarlaEmp2,
    }).expect(201);
    await enviar(sessaoA(), 'post', `/pessoas/${carla}/vinculos`, {
      empresaClienteId: empresa2,
      cargo: 'Analista',
      dataAdmissao: '2027-01-04',
      admissaoId: admissaoCarlaEmp2,
    }).expect(409);
  });

  it('admissao de outro escritorio = 404', async () => {
    const admissaoDeB = await admissaoDireta(B, admB.id, pessoaB, empresaB);
    await enviar(sessaoA(), 'post', `/pessoas/${erica}/vinculos`, {
      empresaClienteId: empresa2,
      cargo: 'Auxiliar',
      dataAdmissao: '2026-06-01',
      admissaoId: admissaoDeB,
    }).expect(404);
    expect(admissaoOutro).toMatch(UUID_RE);
  });
});

describe('PATCH /vinculos/:id', () => {
  it('desliga com data passada = DESLIGADO; repetir o mesmo corpo devolve o mesmo resultado', async () => {
    const lista = await ler(sessaoA(), `/pessoas/${erica}`).expect(200);
    const vinculo = resposta<Detalhe>(lista).vinculos.find(
      (v: { empresaClienteId: string }) => v.empresaClienteId === empresa1,
    );
    const corpo = { dataDesligamento: dataPassada };
    const primeira = await enviar(
      sessaoA(),
      'patch',
      `/vinculos/${vinculo.id}`,
      corpo,
    ).expect(200);
    expect(resposta<Vin>(primeira).situacao).toBe('DESLIGADO');
    const segunda = await enviar(
      sessaoA(),
      'patch',
      `/vinculos/${vinculo.id}`,
      corpo,
    ).expect(200);
    expect(resposta<Vin>(segunda)).toEqual(resposta<Vin>(primeira));
  });

  it('desligamento antes da admissao = 422; corpo vazio = 400', async () => {
    const lista = await ler(sessaoA(), `/pessoas/${erica}`).expect(200);
    const vinculo = resposta<Detalhe>(lista).vinculos[0];
    await enviar(sessaoA(), 'patch', `/vinculos/${vinculo.id}`, {
      dataDesligamento: '2025-01-01',
    }).expect(422);
    await enviar(sessaoA(), 'patch', `/vinculos/${vinculo.id}`, {}).expect(400);
  });

  it('reativar com outro ativo na mesma empresa = 409; sem outro, reativar = ATIVO', async () => {
    const lista = await ler(sessaoA(), `/pessoas/${erica}`).expect(200);
    const desligado = resposta<Detalhe>(lista).vinculos.find(
      (v: { empresaClienteId: string; situacao: string }) =>
        v.empresaClienteId === empresa1 && v.situacao === 'DESLIGADO',
    );
    const criado = await enviar(
      sessaoA(),
      'post',
      `/pessoas/${erica}/vinculos`,
      {
        empresaClienteId: empresa1,
        cargo: 'Auxiliar',
        dataAdmissao: '2026-06-01',
      },
    ).expect(201);
    await enviar(sessaoA(), 'patch', `/vinculos/${desligado.id}`, {
      dataDesligamento: null,
    }).expect(409);
    // Sem outro ativo: desliga o novo e reativa o antigo (null apaga o desligamento).
    await enviar(
      sessaoA(),
      'patch',
      `/vinculos/${resposta<{ id: string }>(criado).id}`,
      { dataDesligamento: '2026-06-02' },
    ).expect(200);
    const reativado = await enviar(
      sessaoA(),
      'patch',
      `/vinculos/${desligado.id}`,
      {
        dataDesligamento: null,
      },
    ).expect(200);
    expect(
      resposta<{ situacao: string; dataDesligamento: string | null }>(
        reativado,
      ),
    ).toEqual(
      expect.objectContaining({ situacao: 'ATIVO', dataDesligamento: null }),
    );
  });

  it('vinculo de outro escritorio = 404', async () => {
    const lista = await ler(sessaoA(), `/pessoas/${erica}`).expect(200);
    const vinculo = resposta<Detalhe>(lista).vinculos[0];
    await enviar(sessaoB(), 'patch', `/vinculos/${vinculo.id}`, {
      cargo: 'Invasor',
    }).expect(404);
  });
});

describe('isolamento', () => {
  it('a listagem do escritorio B nao mostra as pessoas do A', async () => {
    const r = await ler(sessaoB(), '/pessoas').expect(200);
    expect(
      resposta<Lista>(r).itens.map((p: { id: string }) => p.id),
    ).not.toContain(carla);
    expect(resposta<Lista>(r).itens.map((p: { id: string }) => p.id)).toContain(
      pessoaB,
    );
  });
});
