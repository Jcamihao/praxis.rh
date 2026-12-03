import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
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

// Fluxo R1 ponta a ponta por HTTP, em dois escritorios: A percorre tudo; B nao enxerga nada de A.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const CNPJ = '11.222.333/0001-81';
const DADOS = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const MODELO = [
  { tipo: 'RG_CNH', obrigatorio: true },
  { tipo: 'CPF', obrigatorio: true },
  { tipo: 'FOTO_3X4', obrigatorio: false },
];
const OBRIGATORIOS = ['RG_CNH', 'CPF'];
const ACOES_DO_FLUXO = [
  'CRIOU',
  'GEROU_LINK',
  'SALVOU_DADOS',
  'ENVIOU_DOCUMENTO',
  'APROVOU',
  'MARCOU_ILEGIVEL',
  'LEU_DOCUMENTO',
];
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 0),
]);

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Documento = { id: string; tipo: string; status: string };
type Fluxo = {
  admissaoId: string;
  token: string;
  rgId: string;
  cpfId: string;
  lidoRg: Buffer;
  lidoCpf: Buffer;
  statusFinal: string;
};

let A: string;
let B: string;
let app: NestExpressApplication;
let empresaA: string;
let sAdmA: Sessao;
let sAnaA: Sessao;
let sAdmB: Sessao;
let fluxo: Fluxo;
const respostasVistas: string[] = [];

const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

function registrar<T extends { body: unknown }>(r: T): T {
  respostasVistas.push(JSON.stringify(r.body));
  return r;
}

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return {
    cookie: cookiesSessao(res),
    csrf: csrfDe(res),
  };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

const escrever = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

const publico = (metodo: 'get' | 'put', caminho: string, token: string) =>
  request(app.getHttpServer())[metodo](caminho).set('x-link-token', token);

const enviar = (token: string, tipo: string, conteudo: Buffer) =>
  publico('put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    conteudo,
    { filename: 'documento', contentType: 'application/octet-stream' },
  );

// Corpo binario: o supertest entrega o arquivo como Buffer.
const binario = (
  res: NodeJS.ReadableStream,
  cb: (erro: Error | null, dados: Buffer) => void,
) => {
  const pedacos: Buffer[] = [];
  res.on('data', (pedaco: Buffer) => pedacos.push(pedaco));
  res.on('end', () => cb(null, Buffer.concat(pedacos)));
};

async function criarUsuarioComModulos(
  escritorioId: string,
  nome: string,
  papel: 'ADMIN' | 'ANALISTA',
): Promise<UsuarioTeste> {
  const usuario = await criarUsuario(escritorioId, {
    nome,
    email: `fluxo-${nome.replace(/\s/g, '-').toLowerCase()}-${sufixo}@escritorio.com`,
    papel,
  });
  for (const modulo of ['PESSOAS', 'ADMISSAO'] as const) {
    await tenant.run(
      escritorioId,
      (tx) =>
        modulos.ligar(tx, { escritorioId, usuarioId: usuario.id }, modulo),
      { usuarioId: usuario.id },
    );
  }
  return usuario;
}

async function criarEmpresaComModelo(): Promise<string> {
  const empresa = await escrever(sAdmA, '/empresas')
    .send({ nome: 'Empresa Fluxo', cnpj: CNPJ })
    .expect(201);
  const id = corpo(empresa).id as string;
  await request(app.getHttpServer())
    .put(`/empresas/${id}/modelo`)
    .set('Cookie', sAdmA.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', sAdmA.csrf)
    .send({ itens: MODELO })
    .expect(200);
  return id;
}

async function criarAdmissaoDeA(): Promise<{ id: string; token: string }> {
  const pessoa = await escrever(sAnaA, '/pessoas')
    .send({ nome: 'Candidato Fluxo' })
    .expect(201);
  const criada = await escrever(sAnaA, '/admissoes')
    .send({
      empresaClienteId: empresaA,
      pessoaId: corpo(pessoa).id,
      cargo: 'Auxiliar administrativo',
      dataInicio: '2026-12-15',
    })
    .expect(201);
  return {
    id: corpo(criada).id as string,
    token: corpo(criada).token as string,
  };
}

const documentosDe = async (s: Sessao, admissaoId: string) =>
  corpo(await ler(s, `/admissoes/${admissaoId}`).expect(200))
    .documentos as Documento[];

const docDe = async (s: Sessao, admissaoId: string, tipo: string) =>
  (await documentosDe(s, admissaoId)).find((d) => d.tipo === tipo) as Documento;

const statusDe = async (s: Sessao, admissaoId: string) =>
  corpo(await ler(s, `/admissoes/${admissaoId}`).expect(200)).status;

async function aprovarDoc(admissaoId: string, docId: string) {
  return registrar(
    await escrever(
      sAnaA,
      `/admissoes/${admissaoId}/documentos/${docId}/aprovar`,
    ).expect(200),
  );
}

async function candidatoEnviaObrigatorios(token: string) {
  registrar(
    await publico('put', '/publico/admissao/dados', token)
      .send(DADOS)
      .expect(200),
  );
  for (const tipo of OBRIGATORIOS) {
    registrar(await enviar(token, tipo, PDF).expect(200));
  }
}

async function percorrerFluxo(): Promise<Fluxo> {
  const adm = await criarAdmissaoDeA();
  await candidatoEnviaObrigatorios(adm.token);
  const rg = await docDe(sAnaA, adm.id, 'RG_CNH');
  const cpf = await docDe(sAnaA, adm.id, 'CPF');
  await aprovarDoc(adm.id, rg.id);
  registrar(
    await escrever(
      sAnaA,
      `/admissoes/${adm.id}/documentos/${cpf.id}/ilegivel`,
    ).expect(200),
  );
  const candidato = registrar(
    await publico('get', '/publico/admissao', adm.token).expect(200),
  );
  expect(
    (corpo(candidato).documentos as { tipo: string; situacao: string }[]).find(
      (d) => d.tipo === 'CPF',
    )?.situacao,
  ).toBe('ILEGIVEL');
  await enviar(adm.token, 'CPF', PNG).expect(200);
  await aprovarDoc(adm.id, cpf.id);
  const lidoRg = await ler(
    sAnaA,
    `/admissoes/${adm.id}/documentos/${rg.id}/arquivo`,
  )
    .buffer(true)
    .parse(binario)
    .expect(200);
  const lidoCpf = await ler(
    sAnaA,
    `/admissoes/${adm.id}/documentos/${cpf.id}/arquivo`,
  )
    .buffer(true)
    .parse(binario)
    .expect(200);
  return {
    admissaoId: adm.id,
    token: adm.token,
    rgId: rg.id,
    cpfId: cpf.id,
    lidoRg: lidoRg.body as Buffer,
    lidoCpf: lidoCpf.body as Buffer,
    statusFinal: await statusDe(sAdmA, adm.id),
  };
}

const auditoriaDe = (escritorioId: string, acoes: string[]) =>
  comoOwner(
    (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId, acao: { in: acoes } },
        select: { acao: true },
      }),
    escritorioId,
  );

const contagemDe = async (escritorioId: string, acao: string) =>
  (await auditoriaDe(escritorioId, [acao])).length;

beforeAll(async () => {
  A = await criarEscritorio(`FA-${sufixo}`);
  B = await criarEscritorio(`FB-${sufixo}`);
  const admA = await criarUsuarioComModulos(A, 'Adm A', 'ADMIN');
  const anaA = await criarUsuarioComModulos(A, 'Ana A', 'ANALISTA');
  await criarUsuarioComModulos(B, 'Adm B', 'ADMIN');
  app = await criarApp();
  sAdmA = await sessaoDe(admA.email);
  sAnaA = await sessaoDe(anaA.email);
  sAdmB = await sessaoDe(`fluxo-adm-b-${sufixo}@escritorio.com`);
  empresaA = await criarEmpresaComModelo();
  fluxo = await percorrerFluxo();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('fluxo completo no escritorio A', () => {
  it('admissao chega a COMPLETA depois do reenvio e da aprovacao de tudo', () => {
    expect(fluxo.statusFinal).toBe('COMPLETA');
  });

  it('leitura devolve os mesmos bytes enviados (PDF do RG e PNG do reenvio do CPF)', () => {
    expect(fluxo.lidoRg.equals(PDF)).toBe(true);
    expect(fluxo.lidoCpf.equals(PNG)).toBe(true);
  });

  it('link depois de COMPLETA: escrita pelo painel e dados do candidato devolvem 409 admissao fechada', async () => {
    const painel = await escrever(
      sAnaA,
      `/admissoes/${fluxo.admissaoId}/link`,
    ).expect(409);
    expect(corpo(painel).message).toBe('admissao fechada');
    const candidato = await publico(
      'put',
      '/publico/admissao/dados',
      fluxo.token,
    )
      .send(DADOS)
      .expect(409);
    expect(corpo(candidato).message).toBe('admissao fechada');
  });

  it('auditoria de A tem exatamente as acoes do fluxo, com a contagem de cada uma', async () => {
    const linhas = await auditoriaDe(A, ACOES_DO_FLUXO);
    const achadas = new Set(linhas.map((l) => l.acao));
    expect([...achadas].sort()).toEqual([...ACOES_DO_FLUXO].sort());
    // Cada acao do fluxo aconteceu exatamente as vezes do roteiro:
    // 1 dados salvos, 3 envios (RG, CPF ilegivel, CPF reenviado), 1 ilegivel,
    // 2 aprovacoes (RG, CPF), 2 leituras de arquivo, 1 link gerado.
    expect(await contagemDe(A, 'GEROU_LINK')).toBe(1);
    expect(await contagemDe(A, 'SALVOU_DADOS')).toBe(1);
    expect(await contagemDe(A, 'ENVIOU_DOCUMENTO')).toBe(3);
    expect(await contagemDe(A, 'MARCOU_ILEGIVEL')).toBe(1);
    expect(await contagemDe(A, 'APROVOU')).toBe(2);
    expect(await contagemDe(A, 'LEU_DOCUMENTO')).toBe(2);
  });

  it('painel ve os dados que o candidato salvou (dados cifrados, recibo decifrado)', async () => {
    const detalhe = registrar(
      await ler(sAnaA, `/admissoes/${fluxo.admissaoId}`).expect(200),
    );
    const pessoa = corpo(detalhe).pessoa as Corpo;
    expect(pessoa.cpf).toBe('52998224725');
    expect(pessoa.telefone).toBe('11999990000');
  });

  it('pos-COMPLETA pelo link vigente: leitura passa e escrita devolve 409 admissao fechada', async () => {
    const leitura = await publico(
      'get',
      '/publico/admissao',
      fluxo.token,
    ).expect(200);
    expect((corpo(leitura).documentos as Corpo[]).length).toBe(MODELO.length);
    await enviar(fluxo.token, 'FOTO_3X4', PDF).expect(409);
  });
});

describe('isolamento: escritorio B', () => {
  it('admin de B recebe 404 em admissao, documento, arquivo, empresa, modelo e link de A', async () => {
    const caminhos = [
      `/admissoes/${fluxo.admissaoId}`,
      `/admissoes/${fluxo.admissaoId}/documentos/${fluxo.cpfId}/arquivo`,
      `/empresas/${empresaA}`,
      `/empresas/${empresaA}/modelo`,
    ];
    for (const caminho of caminhos) {
      await ler(sAdmB, caminho).expect(404);
    }
    await escrever(
      sAdmB,
      `/admissoes/${fluxo.admissaoId}/documentos/${fluxo.cpfId}/aprovar`,
    ).expect(404);
    await escrever(
      sAdmB,
      `/admissoes/${fluxo.admissaoId}/documentos/${fluxo.cpfId}/ilegivel`,
    ).expect(404);
    await escrever(sAdmB, `/admissoes/${fluxo.admissaoId}/cancelar`).expect(
      404,
    );
    await escrever(sAdmB, `/admissoes/${fluxo.admissaoId}/link`).expect(404);
    expect(await statusDe(sAdmA, fluxo.admissaoId)).toBe('COMPLETA');
  });

  it('listagens do admin de B vem vazias (nada de A aparece)', async () => {
    const lista = registrar(await ler(sAdmB, '/admissoes').expect(200));
    expect(corpo(lista).total).toBe(0);
    expect(corpo(lista).itens).toEqual([]);
    // Pessoa nao tem rota de leitura por id: a busca e a unica porta. O termo
    // exato do candidato de A nao pode devolver nada em B.
    const busca = registrar(
      await escrever(sAdmB, '/pessoas/buscar')
        .send({ termo: 'Candidato Fluxo' })
        .expect(200),
    );
    expect(busca.body).toEqual([]);
    const empresas = registrar(await ler(sAdmB, '/empresas').expect(200));
    expect(corpo(empresas).itens).toEqual([]);
  });

  it('auditoria de B nao tem nenhuma acao do fluxo de admissao, em alvo nenhum, nem cita a admissao de A', async () => {
    // CRIOU fica fora da checagem sem filtro: o criarEscritorio de B grava a sua.
    const acoesExclusivasDoFluxo = ACOES_DO_FLUXO.filter(
      (acao) => acao !== 'CRIOU',
    );
    const linhas = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: { escritorioId: B, acao: { in: acoesExclusivasDoFluxo } },
          select: { acao: true },
        }),
      B,
    );
    expect(linhas).toHaveLength(0);
    const citandoA = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: { escritorioId: B, alvo: { contains: fluxo.admissaoId } },
        }),
      B,
    );
    expect(citandoA).toHaveLength(0);
  });
});

describe('vazamento nas respostas do painel e do publico', () => {
  it('nenhuma resposta traz hashToken, escritorioId, valor v1. nem o token cru da criacao', async () => {
    registrar(await ler(sAdmA, `/admissoes/${fluxo.admissaoId}`).expect(200));
    registrar(await ler(sAnaA, '/admissoes').expect(200));
    const juntas = respostasVistas.join('\n');
    expect(juntas).not.toMatch(/hashToken|escritorioId|v1\./);
    expect(juntas).not.toContain(fluxo.token);
  });

  it('nenhuma resposta que cita a admissao de A traz o id de algum escritorio', () => {
    const respostasDeA = respostasVistas.filter((r) =>
      r.includes(fluxo.admissaoId),
    );
    expect(respostasDeA.length).toBeGreaterThan(0);
    for (const resposta of respostasDeA) {
      expect(resposta).not.toContain(B);
      expect(resposta).not.toContain(A);
    }
  });
});

describe('admissao cancelada', () => {
  it('link devolve 404 link invalido depois do cancelamento', async () => {
    const adm = await criarAdmissaoDeA();
    const cancelada = await escrever(
      sAdmA,
      `/admissoes/${adm.id}/cancelar`,
    ).expect(200);
    expect(corpo(cancelada).status).toBe('CANCELADA');
    const candidato = await publico(
      'get',
      '/publico/admissao',
      adm.token,
    ).expect(404);
    expect(corpo(candidato).message).toBe('link invalido');
  });
});
