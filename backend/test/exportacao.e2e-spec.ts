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

// Exportacao CSV por HTTP, com banco real. A e B sao escritorios com modulo ADMISSAO; C nao tem modulo nenhum.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const CNPJ = '11.222.333/0001-81';
const OBRIGATORIOS = ['RG_CNH', 'CPF'] as const;
const MODELO = OBRIGATORIOS.map((tipo) => ({ tipo, obrigatorio: true }));
const DADOS_BASE = {
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  telefone: '(11) 99999-0000',
};
const CABECALHO_CSV =
  'empresa,nome,cpf,rg,nascimento,endereco,telefone,cargo,dataInicio';
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const BOM = String.fromCharCode(0xfeff);

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Adm = { id: string; token: string; cpf: string; endereco: string };
type Documento = { id: string; tipo: string; status: string };

let A: string;
let B: string;
let C: string;
let app: NestExpressApplication;
let empresaA: string;
let adminA: UsuarioTeste;
let anaA: UsuarioTeste;
let anaLimite: UsuarioTeste;
let sAdmA: Sessao;
let sAnaA: Sessao;
let sAnaLimite: Sessao;
let sAdmB: Sessao;
let sSemModulos: Sessao;
let principal: Adm;
let primeira: request.Response;
let baixarDeNovo: request.Response;
let porAdmin: request.Response;
let exportadoEmAntes: Date | null;
const vistas: string[] = [];

const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

function registrar(r: { body: unknown }): void {
  vistas.push(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
}

// CPFs com digito verificador valido (o app recusa os demais com 422 cpf invalido).
const CPFS_VALIDOS = [
  '11144477735',
  '12345678909',
  '98765432100',
  '52998224725',
  '11122233396',
  '20000000027',
];

function cpfValido(semente: number): string {
  return CPFS_VALIDOS[semente - 1];
}

const formatado = (d: string): string =>
  `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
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

const enviar = (token: string, tipo: string) =>
  publico('put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    PDF,
    { filename: 'documento', contentType: 'application/octet-stream' },
  );

// Corpo binario (CSV): o supertest entrega o arquivo como Buffer.
const binario = (
  res: NodeJS.ReadableStream,
  cb: (erro: Error | null, dados: Buffer) => void,
) => {
  const pedacos: Buffer[] = [];
  res.on('data', (pedaco: Buffer) => pedacos.push(pedaco));
  res.on('end', () => cb(null, Buffer.concat(pedacos)));
};

const exportar = (s: Sessao, id: string) =>
  escrever(s, `/admissoes/${id}/exportar`).buffer(true).parse(binario);

const csvDe = (r: request.Response): string =>
  (r.body as Buffer).toString('utf8');

// Erros voltam como JSON, mas o parser binario os entrega como Buffer.
const mensagemDe = (r: request.Response): unknown => {
  const corpoJson: unknown = Buffer.isBuffer(r.body)
    ? JSON.parse(r.body.toString('utf8'))
    : r.body;
  return (corpoJson as Corpo).message;
};

async function detalheDe(s: Sessao, id: string): Promise<Corpo> {
  const res = await ler(s, `/admissoes/${id}`).expect(200);
  registrar(res);
  return corpo(res);
}

async function documentoDe(id: string, tipo: string): Promise<Documento> {
  const docs = (await detalheDe(sAnaA, id)).documentos as Documento[];
  return docs.find((d) => d.tipo === tipo) as Documento;
}

async function criarUsuarioComModulos(
  escritorioId: string,
  nome: string,
  papel: 'ADMIN' | 'ANALISTA' = 'ANALISTA',
): Promise<UsuarioTeste> {
  const usuario = await criarUsuario(escritorioId, {
    nome,
    email: `exp-${nome.replace(/\s/g, '-').toLowerCase()}-${sufixo}@escritorio.com`,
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

// Admissao aberta: pessoa, admissao e link. Ainda nao COMPLETA.
async function criarAdmissao(
  nome: string,
  semente: number,
  endereco = 'Rua Exemplo, 100, Centro',
): Promise<Adm> {
  const pessoa = await escrever(sAnaA, '/pessoas').send({ nome }).expect(201);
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
    cpf: cpfValido(semente),
    endereco,
  };
}

// Candidato envia os dados e os obrigatorios; o analista aprova. Ao fim: COMPLETA.
async function completar(adm: Adm): Promise<void> {
  await publico('put', '/publico/admissao/dados', adm.token)
    .send({
      ...DADOS_BASE,
      cpf: formatado(adm.cpf),
      endereco: adm.endereco,
    })
    .expect(200);
  for (const tipo of OBRIGATORIOS) {
    await enviar(adm.token, tipo).expect(200);
  }
  for (const tipo of OBRIGATORIOS) {
    const doc = await documentoDe(adm.id, tipo);
    await escrever(
      sAnaA,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(200);
  }
  const detalhe = await detalheDe(sAnaA, adm.id);
  expect(detalhe.status).toBe('COMPLETA');
}

const ownerAdmissao = (id: string) =>
  comoOwner(
    (tx) =>
      tx.admissao.findFirst({
        where: { id, escritorioId: A },
        select: { status: true, exportadoEm: true, exportadoPorId: true },
      }),
    A,
  );

const exportacoesAuditadas = (id: string) =>
  comoOwner(
    (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: A, acao: 'EXPOROU', alvo: `Admissao:${id}` },
        select: { usuarioId: true },
      }),
    A,
  );

const alterarGrantAuditoria = (sql: string) =>
  comoOwner((tx) => tx.$executeRawUnsafe(sql));

beforeAll(async () => {
  A = await criarEscritorio(`EA-${sufixo}`);
  B = await criarEscritorio(`EB-${sufixo}`);
  C = await criarEscritorio(`EC-${sufixo}`);
  adminA = await criarUsuarioComModulos(A, 'Adm A', 'ADMIN');
  anaA = await criarUsuarioComModulos(A, 'Ana A');
  anaLimite = await criarUsuarioComModulos(A, 'Ana Limite');
  await criarUsuarioComModulos(B, 'Adm B', 'ADMIN');
  const semModulos = await criarUsuario(C, {
    nome: 'Sem Modulos',
    email: `exp-sem-modulos-${sufixo}@escritorio.com`,
  });
  app = await criarApp();
  sAdmA = await sessaoDe(`exp-adm-a-${sufixo}@escritorio.com`);
  sAnaA = await sessaoDe(anaA.email);
  sAnaLimite = await sessaoDe(anaLimite.email);
  sAdmB = await sessaoDe(`exp-adm-b-${sufixo}@escritorio.com`);
  sSemModulos = await sessaoDe(semModulos.email);
  empresaA = await criarEmpresaComModelo();

  principal = await criarAdmissao('Candidato Principal', 1);
  // Novo link revoga o anterior: o candidato passa a usar o token devolvido aqui.
  const novoLink = await escrever(
    sAnaA,
    `/admissoes/${principal.id}/link`,
  ).expect(201);
  principal.token = corpo(novoLink).token as string;
  await completar(principal);
  exportadoEmAntes = null;
  primeira = await exportar(sAnaA, principal.id).expect(200);
  exportadoEmAntes = (await ownerAdmissao(principal.id))?.exportadoEm ?? null;
  baixarDeNovo = await exportar(sAnaA, principal.id).expect(200);
  porAdmin = await exportar(sAdmA, principal.id).expect(200);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('primeira exportacao de admissao COMPLETA', () => {
  it('devolve CSV com BOM, cabecalho fixo e a linha do candidato', () => {
    const csv = csvDe(primeira);
    expect(csv.startsWith(BOM + CABECALHO_CSV + '\r\n')).toBe(true);
    expect(csv).toContain(
      `Empresa Fluxo,Candidato Principal,${principal.cpf},12.345.678-9,1990-05-17,"Rua Exemplo, 100, Centro",11999990000,Auxiliar administrativo,2026-12-15`,
    );
  });

  it('cabecalhos reais: text/csv, anexo com nome, no-store e nosniff', () => {
    expect(primeira.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(primeira.headers['content-disposition']).toBe(
      `attachment; filename="admissao-${principal.id}.csv"`,
    );
    expect(primeira.headers['cache-control']).toBe('no-store');
    expect(primeira.headers['x-content-type-options']).toBe('nosniff');
  });

  it('muda o estado para EXPORTADA com data e usuario do token', async () => {
    const linha = await ownerAdmissao(principal.id);
    expect(linha?.status).toBe('EXPORTADA');
    expect(linha?.exportadoEm).toBeInstanceOf(Date);
    expect(linha?.exportadoPorId).toBe(anaA.id);
  });

  it('audita um EXPOROU por download bem-sucedido, com o usuario do token', async () => {
    const auditadas = await exportacoesAuditadas(principal.id);
    expect(auditadas.map((a) => a.usuarioId).sort()).toEqual(
      [anaA.id, anaA.id, adminA.id].sort(),
    );
  });
});

describe('baixar de novo e ADMIN', () => {
  it('segundo download: 200, mesmo CSV, mesmo estado e exportadoEm intacto', async () => {
    expect(csvDe(baixarDeNovo)).toBe(csvDe(primeira));
    const linha = await ownerAdmissao(principal.id);
    expect(linha?.status).toBe('EXPORTADA');
    expect(linha?.exportadoEm?.getTime()).toBe(exportadoEmAntes?.getTime());
    expect(linha?.exportadoPorId).toBe(anaA.id);
  });

  it('ADMIN tambem exporta (200) e o EXPOROU sai com o proprio id', async () => {
    expect(csvDe(porAdmin)).toBe(csvDe(primeira));
    const auditadas = await exportacoesAuditadas(principal.id);
    expect(auditadas.filter((a) => a.usuarioId === adminA.id)).toHaveLength(1);
  });
});

describe('estado EXPORTADA depois da exportacao', () => {
  it('detalhe mostra EXPORTADA, exportadoEm do banco e linksGerados 2', async () => {
    const detalhe = await detalheDe(sAdmA, principal.id);
    const linha = await ownerAdmissao(principal.id);
    expect(detalhe.status).toBe('EXPORTADA');
    expect(detalhe.exportadoEm).toBe(linha?.exportadoEm?.toISOString());
    expect(detalhe.linksGerados).toBe(2);
    expect(detalhe).not.toHaveProperty('exportadoPorId');
  });

  it('listagem com status=EXPORTADA traz a admissao e so admissoes exportadas', async () => {
    const res = await ler(sAdmA, '/admissoes?status=EXPORTADA').expect(200);
    registrar(res);
    const itens = corpo(res).itens as Corpo[];
    expect(itens.map((i) => i.id)).toContain(principal.id);
    expect(itens.every((i) => i.status === 'EXPORTADA')).toBe(true);
  });

  it('aprovar, marcar ilegivel e cancelar devolvem 409 admissao fechada', async () => {
    const rg = await documentoDe(principal.id, 'RG_CNH');
    const aprovar = await escrever(
      sAnaA,
      `/admissoes/${principal.id}/documentos/${rg.id}/aprovar`,
    ).expect(409);
    const ilegivel = await escrever(
      sAnaA,
      `/admissoes/${principal.id}/documentos/${rg.id}/ilegivel`,
    ).expect(409);
    const cancelar = await escrever(
      sAnaA,
      `/admissoes/${principal.id}/cancelar`,
    ).expect(409);
    for (const r of [aprovar, ilegivel, cancelar]) {
      expect(corpo(r).message).toBe('admissao fechada');
    }
    expect((await ownerAdmissao(principal.id))?.status).toBe('EXPORTADA');
  });

  it('gerar novo link em EXPORTADA: 409 admissao fechada', async () => {
    const res = await escrever(sAnaA, `/admissoes/${principal.id}/link`).expect(
      409,
    );
    expect(mensagemDe(res)).toBe('admissao fechada');
  });

  it('link do candidato: aberta=false e escrita de dados devolve 409', async () => {
    const leitura = await publico(
      'get',
      '/publico/admissao',
      principal.token,
    ).expect(200);
    registrar(leitura);
    expect(corpo(leitura).aberta).toBe(false);
    const escrita = await publico(
      'put',
      '/publico/admissao/dados',
      principal.token,
    )
      .send({
        ...DADOS_BASE,
        cpf: formatado(principal.cpf),
        endereco: principal.endereco,
      })
      .expect(409);
    expect(corpo(escrita).message).toBe('admissao fechada');
  });
});

describe('concorrencia: duas exportacoes simultaneas da mesma COMPLETA', () => {
  let concorrente: Adm;
  let respostas: request.Response[];

  beforeAll(async () => {
    concorrente = await criarAdmissao('Candidato Concorrente', 2);
    await completar(concorrente);
    respostas = await Promise.all([
      exportar(sAnaA, concorrente.id),
      exportar(sAdmA, concorrente.id),
    ]);
  });

  it('as duas respondem 200 com o mesmo CSV', () => {
    expect(respostas.map((r) => r.status)).toEqual([200, 200]);
    expect(csvDe(respostas[0])).toBe(csvDe(respostas[1]));
  });

  it('uma so transicao: estado EXPORTADA e dois registros EXPOROU', async () => {
    const linha = await ownerAdmissao(concorrente.id);
    expect(linha?.status).toBe('EXPORTADA');
    expect(await exportacoesAuditadas(concorrente.id)).toHaveLength(2);
  });
});

describe('falha da auditoria dentro da transacao real', () => {
  let falhou: Adm;

  beforeAll(async () => {
    falhou = await criarAdmissao('Candidato Falha Auditoria', 3);
    await completar(falhou);
  });

  it('sem permissao de INSERT na Auditoria: falha, nada marcado, nenhum CSV', async () => {
    await alterarGrantAuditoria(
      'REVOKE INSERT ON "Auditoria" FROM praxis_rh_app',
    );
    let resposta: request.Response;
    try {
      resposta = await exportar(sAnaA, falhou.id);
    } finally {
      await alterarGrantAuditoria(
        'GRANT SELECT, INSERT ON "Auditoria" TO praxis_rh_app',
      );
    }
    expect(resposta.status).toBe(500);
    expect(resposta.headers['content-type'] ?? '').not.toContain('text/csv');
    const linha = await ownerAdmissao(falhou.id);
    expect(linha?.status).toBe('COMPLETA');
    expect(linha?.exportadoEm).toBeNull();
    expect(linha?.exportadoPorId).toBeNull();
    expect(await exportacoesAuditadas(falhou.id)).toHaveLength(0);
  });

  it('com a permissao de volta, a mesma admissao exporta normalmente', async () => {
    const res = await exportar(sAnaA, falhou.id).expect(200);
    expect(csvDe(res)).toContain(falhou.cpf);
    expect((await ownerAdmissao(falhou.id))?.status).toBe('EXPORTADA');
  });
});

describe('erros de entrada e de acesso', () => {
  let pendente: Adm;
  let cancelada: Adm;

  beforeAll(async () => {
    pendente = await criarAdmissao('Candidato Pendente', 4);
    cancelada = await criarAdmissao('Candidato Cancelado', 5);
    await escrever(sAnaA, `/admissoes/${cancelada.id}/cancelar`).expect(200);
  });

  it('id que nao e UUID: 400', async () => {
    const res = await escrever(sAnaA, '/admissoes/nao-e-uuid/exportar').expect(
      400,
    );
    expect(mensagemDe(res)).toBe('Validation failed (uuid is expected)');
  });

  it('sem sessao: 401', async () => {
    await request(app.getHttpServer())
      .post(`/admissoes/${principal.id}/exportar`)
      .set('Origin', ORIGEM_TESTE)
      .expect(401);
  });

  it('escritorio sem modulo: 403 "Modulo nao contratado"', async () => {
    const res = await escrever(
      sSemModulos,
      `/admissoes/${principal.id}/exportar`,
    ).expect(403);
    expect(mensagemDe(res)).toBe('Modulo nao contratado');
  });

  it('admissao de outro escritorio: 404 nao encontrado', async () => {
    const res = await exportar(sAdmB, principal.id).expect(404);
    expect(mensagemDe(res)).toBe('nao encontrado');
  });

  it('admissao em aberto: 409 admissao nao esta completa', async () => {
    const res = await exportar(sAnaA, pendente.id).expect(409);
    expect(mensagemDe(res)).toBe('admissao nao esta completa');
    expect((await ownerAdmissao(pendente.id))?.status).toBe(
      'AGUARDANDO_CANDIDATO',
    );
  });

  it('admissao CANCELADA: 409 admissao nao esta completa', async () => {
    const res = await exportar(sAnaA, cancelada.id).expect(409);
    expect(mensagemDe(res)).toBe('admissao nao esta completa');
  });
});

describe('limite de 30 exportacoes por hora', () => {
  it('31a exportacao do mesmo usuario: 429 com Retry-After e mensagem fixa', async () => {
    for (let i = 0; i < 30; i++) {
      await exportar(sAnaLimite, principal.id).expect(200);
    }
    const res = await exportar(sAnaLimite, principal.id).expect(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(mensagemDe(res)).toBe('Muitas tentativas. Tente mais tarde.');
  });
});

describe('formula no endereco', () => {
  it('celula que comeca com = sai com apostrofo e aspas por causa da virgula', async () => {
    const formula = await criarAdmissao('Candidato Formula', 6, '=1+1, Centro');
    await completar(formula);
    const res = await exportar(sAnaA, formula.id).expect(200);
    expect(csvDe(res)).toContain(`"'=1+1, Centro"`);
  });
});

describe('vazamento nas respostas', () => {
  it('nenhuma resposta traz hashToken, valor v1. nem o token cru', () => {
    vistas.push(csvDe(primeira), csvDe(baixarDeNovo));
    const juntas = vistas.join('\n');
    expect(juntas).not.toMatch(/hashToken|v1\./);
    expect(juntas).not.toContain(principal.token);
  });
});
