import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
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

// Fixtures da exportacao CSV: cenario com escritorios A, B e C, e helpers HTTP e de banco.
// Usado pelos e2e paralelo (exportacao.e2e-spec.ts) e pelos seriais (falha de auditoria e trava).
export type Sessao = { cookie: string; csrf: string };
export type Corpo = Record<string, unknown>;
export type Adm = { id: string; token: string; cpf: string; endereco: string };
export type Documento = { id: string; tipo: string; status: string };
export type Papel = 'adminA' | 'anaA' | 'anaLimite' | 'adminB' | 'semModulos';

export type Cenario = {
  app: NestExpressApplication;
  A: string;
  B: string;
  C: string;
  sufixo: string;
  empresaA: string;
  usuarios: Record<Papel, UsuarioTeste>;
  sessoes: Record<Papel, Sessao>;
};

export const CNPJ = '11.222.333/0001-81';
export const OBRIGATORIOS = ['RG_CNH', 'CPF'] as const;
export const MODELO = OBRIGATORIOS.map((tipo) => ({ tipo, obrigatorio: true }));
export const DADOS_BASE = {
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  telefone: '(11) 99999-0000',
};
export const CABECALHO_CSV =
  'empresa,nome,cpf,rg,nascimento,endereco,telefone,cargo,dataInicio';
export const PDF = Buffer.concat([
  Buffer.from('%PDF-1.4\n'),
  Buffer.alloc(200, 0x20),
]);
export const BOM = String.fromCharCode(0xfeff);

// CPFs com digito verificador valido (o app recusa os demais com 422 cpf invalido).
export const CPFS_VALIDOS = [
  '11144477735',
  '12345678909',
  '98765432100',
  '52998224725',
  '11122233396',
  '20000000027',
  '30000000035',
  '30000000116',
];

const modulos = new ModulosService(new AuditoriaService());

export const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;
export const csvDe = (r: request.Response): string =>
  (r.body as Buffer).toString('utf8');

// Erros voltam como JSON, mas o parser binario os entrega como Buffer.
export function mensagemDe(r: request.Response): unknown {
  const corpoJson: unknown = Buffer.isBuffer(r.body)
    ? JSON.parse(r.body.toString('utf8'))
    : r.body;
  return (corpoJson as Corpo).message;
}

export const formatado = (d: string): string =>
  `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;

async function sessaoDe(
  app: NestExpressApplication,
  email: string,
): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

async function criarComModulos(
  escritorioId: string,
  sufixo: string,
  nome: string,
  papel: 'ADMIN' | 'ANALISTA' = 'ANALISTA',
): Promise<UsuarioTeste> {
  const slug = nome.replace(/\s/g, '-').toLowerCase();
  const usuario = await criarUsuario(escritorioId, {
    nome,
    email: `exp-${slug}-${sufixo}@escritorio.com`,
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

async function criarEmpresaComModelo(c: Cenario): Promise<string> {
  const empresa = await escrever(c, 'adminA', '/empresas')
    .send({ nome: 'Empresa Fluxo', cnpj: CNPJ })
    .expect(201);
  const id = corpo(empresa).id as string;
  await alterar(c, 'adminA', `/empresas/${id}/modelo`)
    .send({ itens: MODELO })
    .expect(200);
  return id;
}

export async function prepararCenario(sufixo: string): Promise<Cenario> {
  const A = await criarEscritorio(`EA-${sufixo}`);
  const B = await criarEscritorio(`EB-${sufixo}`);
  const C = await criarEscritorio(`EC-${sufixo}`);
  const usuarios: Record<Papel, UsuarioTeste> = {
    adminA: await criarComModulos(A, sufixo, 'Adm A', 'ADMIN'),
    anaA: await criarComModulos(A, sufixo, 'Ana A'),
    anaLimite: await criarComModulos(A, sufixo, 'Ana Limite'),
    adminB: await criarComModulos(B, sufixo, 'Adm B', 'ADMIN'),
    semModulos: await criarUsuario(C, {
      nome: 'Sem Modulos',
      email: `exp-sem-modulos-${sufixo}@escritorio.com`,
    }),
  };
  const app = await criarApp();
  const sessoes = {} as Record<Papel, Sessao>;
  for (const papel of Object.keys(usuarios) as Papel[]) {
    sessoes[papel] = await sessaoDe(app, usuarios[papel].email);
  }
  const c: Cenario = { app, A, B, C, sufixo, empresaA: '', usuarios, sessoes };
  c.empresaA = await criarEmpresaComModelo(c);
  return c;
}

export async function encerrarCenario(c: Cenario): Promise<void> {
  await c.app.close();
  await apagarEscritorios([c.A, c.B, c.C]);
  await prisma.$disconnect();
}

export const ler = (c: Cenario, papel: Papel, caminho: string) =>
  request(c.app.getHttpServer())
    .get(caminho)
    .set('Cookie', c.sessoes[papel].cookie);

export const escrever = (c: Cenario, papel: Papel, caminho: string) => {
  const s = c.sessoes[papel];
  return request(c.app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);
};

export const alterar = (c: Cenario, papel: Papel, caminho: string) => {
  const s = c.sessoes[papel];
  return request(c.app.getHttpServer())
    .put(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);
};

export const publico = (
  c: Cenario,
  metodo: 'get' | 'put',
  caminho: string,
  token: string,
) => request(c.app.getHttpServer())[metodo](caminho).set('x-link-token', token);

export const enviar = (c: Cenario, token: string, tipo: string) =>
  publico(c, 'put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    PDF,
    {
      filename: 'documento',
      contentType: 'application/octet-stream',
    },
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

export const exportar = (c: Cenario, papel: Papel, id: string) =>
  escrever(c, papel, `/admissoes/${id}/exportar`).buffer(true).parse(binario);

// Admissao aberta: pessoa, admissao e link. Ainda nao COMPLETA.
export async function criarAdmissao(
  c: Cenario,
  nome: string,
  semente: number,
  endereco = 'Rua Exemplo, 100, Centro',
): Promise<Adm> {
  const pessoa = await escrever(c, 'anaA', '/pessoas')
    .send({ nome })
    .expect(201);
  const criada = await escrever(c, 'anaA', '/admissoes')
    .send({
      empresaClienteId: c.empresaA,
      pessoaId: corpo(pessoa).id,
      cargo: 'Auxiliar administrativo',
      dataInicio: '2026-12-15',
    })
    .expect(201);
  return {
    id: corpo(criada).id as string,
    token: corpo(criada).token as string,
    cpf: CPFS_VALIDOS[semente - 1],
    endereco,
  };
}

export async function detalheDe(
  c: Cenario,
  papel: Papel,
  id: string,
): Promise<Corpo> {
  return corpo(await ler(c, papel, `/admissoes/${id}`).expect(200));
}

export async function documentoDe(
  c: Cenario,
  id: string,
  tipo: string,
): Promise<Documento> {
  const docs = (await detalheDe(c, 'anaA', id)).documentos as Documento[];
  return docs.find((d) => d.tipo === tipo) as Documento;
}

// Candidato envia os dados e os obrigatorios; o analista aprova. Ao fim: COMPLETA.
export async function completar(c: Cenario, adm: Adm): Promise<void> {
  await publico(c, 'put', '/publico/admissao/dados', adm.token)
    .send({ ...DADOS_BASE, cpf: formatado(adm.cpf), endereco: adm.endereco })
    .expect(200);
  for (const tipo of OBRIGATORIOS) {
    await enviar(c, adm.token, tipo).expect(200);
  }
  for (const tipo of OBRIGATORIOS) {
    const doc = await documentoDe(c, adm.id, tipo);
    await escrever(
      c,
      'anaA',
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(200);
  }
  expect((await detalheDe(c, 'anaA', adm.id)).status).toBe('COMPLETA');
}

export const ownerAdmissao = (c: Cenario, id: string) =>
  comoOwner(
    (tx) =>
      tx.admissao.findFirst({
        where: { id, escritorioId: c.A },
        select: { status: true, exportadoEm: true, exportadoPorId: true },
      }),
    c.A,
  );

export const exportacoesAuditadas = (c: Cenario, id: string) =>
  comoOwner(
    (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: c.A, acao: 'EXPOROU', alvo: `Admissao:${id}` },
        select: { usuarioId: true },
      }),
    c.A,
  );

export const alterarGrantAuditoria = (sql: string) =>
  comoOwner((tx) => tx.$executeRawUnsafe(sql));

export const RESTAURAR_GRANT_AUDITORIA =
  'GRANT SELECT, INSERT ON "Auditoria" TO praxis_rh_app';
