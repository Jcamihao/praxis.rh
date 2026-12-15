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

// HTTP real: conferencia (aprovar, ilegivel), leitura do arquivo, cancelamento, CSRF e isolamento.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `conf-adm-${sufixo}@escritorio.com`;
const emailAna = `conf-ana-${sufixo}@escritorio.com`;
const emailAdmB = `conf-adm-b-${sufixo}@escritorio.com`;
const emailAdmD = `conf-adm-d-${sufixo}@escritorio.com`;
const CNPJ = '11.222.333/0001-81';
const DADOS = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const OBRIGATORIOS = [
  'RG_CNH',
  'CPF',
  'COMPROVANTE_RESIDENCIA',
  'CTPS',
  'CERTIDAO',
];
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 0),
]);

let A: string;
let B: string;
let D: string;
let app: NestExpressApplication;
let admB: UsuarioTeste;
let anaA: UsuarioTeste;
let empresaA: string;
let sAdm: Sessao;
let sAna: Sessao;
let sAdmB: Sessao;
let sAdmD: Sessao;

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
type Documento = {
  id: string;
  tipo: string;
  status: string;
  obrigatorio: boolean;
};
const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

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

const enviar = (token: string, tipo: string, conteudo: Buffer) =>
  publico('put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    conteudo,
    { filename: 'documento.pdf', contentType: 'application/pdf' },
  );

// Corpo binario: o supertest devolve o arquivo como Buffer.
const binario = (
  res: NodeJS.ReadableStream,
  cb: (erro: Error | null, dados: Buffer) => void,
) => {
  const pedacos: Buffer[] = [];
  res.on('data', (pedaco: Buffer) => pedacos.push(pedaco));
  res.on('end', () => cb(null, Buffer.concat(pedacos)));
};

async function novaAdmissao(): Promise<{ id: string; token: string }> {
  const pessoa = await escrever(sAna, '/pessoas')
    .send({ nome: `Candidato ${randomUUID().slice(0, 6)}` })
    .expect(201);
  const criada = await escrever(sAna, '/admissoes')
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

// Admissao em EM_CONFERENCIA: dados preenchidos e os cinco obrigatorios enviados.
async function admissaoEmConferencia(): Promise<{ id: string; token: string }> {
  const adm = await novaAdmissao();
  await publico('put', '/publico/admissao/dados', adm.token)
    .send(DADOS)
    .expect(200);
  for (const tipo of OBRIGATORIOS) {
    await enviar(adm.token, tipo, PDF).expect(200);
  }
  return adm;
}

const documentosDe = async (
  s: Sessao,
  admissaoId: string,
): Promise<Documento[]> =>
  corpo(await ler(s, `/admissoes/${admissaoId}`).expect(200))
    .documentos as Documento[];

const docDe = async (s: Sessao, admissaoId: string, tipo: string) =>
  (await documentosDe(s, admissaoId)).find((d) => d.tipo === tipo) as Documento;

const statusDe = async (s: Sessao, admissaoId: string) =>
  corpo(await ler(s, `/admissoes/${admissaoId}`).expect(200)).status;

const auditoriaDe = (escritorioId: string, admissaoId: string, acao: string) =>
  comoOwner(
    (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId, acao, alvo: `Admissao:${admissaoId}` },
      }),
    escritorioId,
  );

beforeAll(async () => {
  A = await criarEscritorio(`CA-${sufixo}`);
  B = await criarEscritorio(`CB-${sufixo}`);
  D = await criarEscritorio(`CD-${sufixo}`);
  const admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdm,
    papel: 'ADMIN',
  });
  anaA = await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  await criarUsuario(D, { nome: 'Adm D', email: emailAdmD, papel: 'ADMIN' });
  for (const [escritorio, admin] of [
    [A, admA],
    [B, admB],
  ] as const) {
    for (const nome of ['PESSOAS', 'ADMISSAO'] as const) {
      await tenant.run(
        escritorio,
        (tx) =>
          modulos.ligar(
            tx,
            { escritorioId: escritorio, usuarioId: admin.id },
            nome,
          ),
        { usuarioId: admin.id },
      );
    }
  }
  app = await criarApp();
  sAdm = await sessaoDe(emailAdm);
  sAna = await sessaoDe(emailAna);
  sAdmB = await sessaoDe(emailAdmB);
  sAdmD = await sessaoDe(emailAdmD);
  empresaA = corpo(
    await escrever(sAdm, '/empresas')
      .send({ nome: 'Empresa Conferencia', cnpj: CNPJ })
      .expect(201),
  ).id as string;
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, D]);
  await prisma.$disconnect();
});

describe('fluxo completo de conferencia', () => {
  it('analista aprova tudo: admissao vira COMPLETA, o link deixa de escrever e a auditoria grava APROVOU', async () => {
    const adm = await admissaoEmConferencia();
    for (const tipo of OBRIGATORIOS) {
      const r = await escrever(
        sAna,
        `/admissoes/${adm.id}/documentos/${(await docDe(sAna, adm.id, tipo)).id}/aprovar`,
      ).expect(200);
      expect(corpo(r).id).toBe(adm.id);
    }
    expect(await statusDe(sAdm, adm.id)).toBe('COMPLETA');
    const lido = await publico('get', '/publico/admissao', adm.token).expect(
      200,
    );
    expect(corpo(lido).aberta).toBe(false);
    await publico('put', '/publico/admissao/dados', adm.token)
      .send(DADOS)
      .expect(409);
    expect(
      corpo(
        await publico('put', '/publico/admissao/dados', adm.token).send(DADOS),
      ).message,
    ).toBe('admissao fechada');
    expect(await auditoriaDe(A, adm.id, 'APROVOU')).toHaveLength(
      OBRIGATORIOS.length,
    );
  });

  it('resposta de aprovar traz o detalhe atualizado com o documento APROVADO e a conferencia gravada', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    const r = await escrever(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(200);
    const aprovado = (corpo(r).documentos as Documento[]).find(
      (d) => d.id === doc.id,
    );
    expect(aprovado?.status).toBe('APROVADO');
    expect(corpo(r).status).toBe('EM_CONFERENCIA');
    expect(JSON.stringify(r.body)).not.toMatch(
      /conferidoPor|conferidoEm|arquivoId|hashToken|hash/,
    );
  });

  it('grava conferidoPor (usuario do token) e conferidoEm no documento aprovado', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    await escrever(
      sAna,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(200);
    const gravado = await comoOwner(
      (tx) => tx.documentoEnviado.findUnique({ where: { id: doc.id } }),
      A,
    );
    expect(gravado?.conferidoPor).toBe(anaA.id);
    expect(gravado?.conferidoEm).toBeInstanceOf(Date);
  });
});

describe('CSRF, modulo e isolamento', () => {
  it('sem x-csrf-token: 403 e nada aprovado', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    await request(app.getHttpServer())
      .post(`/admissoes/${adm.id}/documentos/${doc.id}/aprovar`)
      .set('Cookie', sAdm.cookie)
      .set('Origin', ORIGEM_TESTE)
      .expect(403);
    expect((await docDe(sAdm, adm.id, 'CPF')).status).toBe('ENVIADO');
  });

  it('escritorio sem modulo ADMISSAO: 403 nas quatro acoes', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    const rotas = [
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
      `/admissoes/${adm.id}/documentos/${doc.id}/ilegivel`,
      `/admissoes/${adm.id}/cancelar`,
    ];
    for (const rota of rotas) {
      const r = await escrever(sAdmD, rota).expect(403);
      expect(corpo(r).message).toBe('Modulo nao contratado');
    }
    await ler(
      sAdmD,
      `/admissoes/${adm.id}/documentos/${doc.id}/arquivo`,
    ).expect(403);
  });

  it('escritorio B: 404 para admissao e documento de A, nada muda em A', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    await escrever(
      sAdmB,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(404);
    await escrever(sAdmB, `/admissoes/${adm.id}/cancelar`).expect(404);
    await ler(
      sAdmB,
      `/admissoes/${adm.id}/documentos/${doc.id}/arquivo`,
    ).expect(404);
    expect((await docDe(sAdm, adm.id, 'CPF')).status).toBe('ENVIADO');
    expect(await statusDe(sAdm, adm.id)).toBe('EM_CONFERENCIA');
  });

  it('documento de outra admissao do mesmo escritorio: 404', async () => {
    const admissaoUm = await admissaoEmConferencia();
    const admissaoDois = await admissaoEmConferencia();
    const docDaOutra = await docDe(sAdm, admissaoDois.id, 'CPF');
    await escrever(
      sAdm,
      `/admissoes/${admissaoUm.id}/documentos/${docDaOutra.id}/aprovar`,
    ).expect(404);
    await ler(
      sAdm,
      `/admissoes/${admissaoUm.id}/documentos/${docDaOutra.id}/arquivo`,
    ).expect(404);
    expect((await docDe(sAdm, admissaoDois.id, 'CPF')).status).toBe('ENVIADO');
  });
});

describe('aprovar', () => {
  it('documento ainda PENDENTE: 409 documento nao esta para conferir', async () => {
    const adm = await admissaoEmConferencia();
    const pendente = await docDe(sAdm, adm.id, 'FOTO_3X4');
    expect(pendente.status).toBe('PENDENTE');
    const r = await escrever(
      sAdm,
      `/admissoes/${adm.id}/documentos/${pendente.id}/aprovar`,
    ).expect(409);
    expect(corpo(r).message).toBe('documento nao esta para conferir');
  });

  it('segundo aprovar do mesmo documento: 409 documento ja aprovado', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    await escrever(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(200);
    const r = await escrever(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(409);
    expect(corpo(r).message).toBe('documento ja aprovado');
  });

  it('dois aprovar simultaneos do mesmo documento: um 200 e o outro 409', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    const caminho = `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`;
    const [primeiro, segundo] = await Promise.all([
      escrever(sAdm, caminho),
      escrever(sAdm, caminho),
    ]);
    expect([primeiro.status, segundo.status].sort()).toEqual([200, 409]);
    expect(await auditoriaDe(A, adm.id, 'APROVOU')).toHaveLength(1);
  });
});

describe('ilegivel', () => {
  it('APROVADO vira ILEGIVEL: admissao volta a AGUARDANDO_CANDIDATO e o candidato ve ILEGIVEL', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'RG_CNH');
    await escrever(
      sAna,
      `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
    ).expect(200);
    const r = await escrever(
      sAna,
      `/admissoes/${adm.id}/documentos/${doc.id}/ilegivel`,
    ).expect(200);
    expect(corpo(r).status).toBe('AGUARDANDO_CANDIDATO');
    const publica = await publico('get', '/publico/admissao', adm.token).expect(
      200,
    );
    const situacao = (
      corpo(publica).documentos as { tipo: string; situacao: string }[]
    ).find((d) => d.tipo === 'RG_CNH');
    expect(situacao?.situacao).toBe('ILEGIVEL');
    expect(await auditoriaDe(A, adm.id, 'MARCOU_ILEGIVEL')).toHaveLength(1);
  });

  it('reenvio do candidato apos ILEGIVEL volta a admissao para EM_CONFERENCIA', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    await escrever(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/ilegivel`,
    ).expect(200);
    expect(await statusDe(sAdm, adm.id)).toBe('AGUARDANDO_CANDIDATO');
    await enviar(adm.token, 'CPF', PNG).expect(200);
    expect(await statusDe(sAdm, adm.id)).toBe('EM_CONFERENCIA');
  });

  it('admissao COMPLETA: 409 admissao fechada', async () => {
    const adm = await admissaoEmConferencia();
    for (const tipo of OBRIGATORIOS) {
      const doc = await docDe(sAdm, adm.id, tipo);
      await escrever(
        sAdm,
        `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
      ).expect(200);
    }
    const doc = await docDe(sAdm, adm.id, 'CPF');
    const r = await escrever(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/ilegivel`,
    ).expect(409);
    expect(corpo(r).message).toBe('admissao fechada');
  });
});

describe('GET arquivo', () => {
  it('devolve os mesmos bytes com os quatro cabecalhos e audita LEU_DOCUMENTO', async () => {
    const adm = await admissaoEmConferencia();
    const doc = await docDe(sAna, adm.id, 'CPF');
    const r = await ler(
      sAna,
      `/admissoes/${adm.id}/documentos/${doc.id}/arquivo`,
    )
      .buffer(true)
      .parse(binario)
      .expect(200);
    expect(r.body).toEqual(PDF);
    expect(r.headers['content-type']).toMatch(/^application\/pdf/);
    expect(r.headers['content-disposition']).toBe('attachment');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(await auditoriaDe(A, adm.id, 'LEU_DOCUMENTO')).toHaveLength(1);
  });

  it('PNG enviado com nome .pdf volta como image/png', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'CPF', PNG).expect(200);
    const doc = await docDe(sAdm, adm.id, 'CPF');
    const r = await ler(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/arquivo`,
    )
      .buffer(true)
      .parse(binario)
      .expect(200);
    expect(r.headers['content-type']).toMatch(/^image\/png/);
    expect(r.body).toEqual(PNG);
  });

  it('documento sem arquivo: 404', async () => {
    const adm = await novaAdmissao();
    const doc = await docDe(sAdm, adm.id, 'CPF');
    const r = await ler(
      sAdm,
      `/admissoes/${adm.id}/documentos/${doc.id}/arquivo`,
    ).expect(404);
    expect(corpo(r).message).toBe('nao encontrado');
  });
});

describe('cancelar', () => {
  it('cancela, revoga o link (candidato recebe link invalido) e audita CANCELOU', async () => {
    const adm = await novaAdmissao();
    const r = await escrever(sAdm, `/admissoes/${adm.id}/cancelar`).expect(200);
    expect(corpo(r).status).toBe('CANCELADA');
    const links = await comoOwner(
      (tx) => tx.linkCandidato.findMany({ where: { admissaoId: adm.id } }),
      A,
    );
    expect(links.every((l) => l.revogadoEm !== null)).toBe(true);
    const publica = await publico('get', '/publico/admissao', adm.token).expect(
      404,
    );
    expect(corpo(publica).message).toBe('link invalido');
    expect(await auditoriaDe(A, adm.id, 'CANCELOU')).toHaveLength(1);
  });

  it('cancelar de novo: 409 admissao fechada', async () => {
    const adm = await novaAdmissao();
    await escrever(sAdm, `/admissoes/${adm.id}/cancelar`).expect(200);
    const r = await escrever(sAdm, `/admissoes/${adm.id}/cancelar`).expect(409);
    expect(corpo(r).message).toBe('admissao fechada');
  });

  it('admissao COMPLETA: 409 admissao fechada', async () => {
    const adm = await admissaoEmConferencia();
    for (const tipo of OBRIGATORIOS) {
      const doc = await docDe(sAdm, adm.id, tipo);
      await escrever(
        sAdm,
        `/admissoes/${adm.id}/documentos/${doc.id}/aprovar`,
      ).expect(200);
    }
    await escrever(sAdm, `/admissoes/${adm.id}/cancelar`).expect(409);
  });

  it('admissao de outro escritorio: 404 e a admissao segue aberta', async () => {
    const adm = await novaAdmissao();
    await escrever(sAdmB, `/admissoes/${adm.id}/cancelar`).expect(404);
    expect(await statusDe(sAdm, adm.id)).toBe('AGUARDANDO_CANDIDATO');
  });
});

describe('corrida do FOR NO KEY UPDATE: cancelar x aprovar do ultimo documento', () => {
  it('um 200 e um 409; o banco fecha com o vencedor e o perdedor nao da efeito', async () => {
    const adm = await admissaoEmConferencia();
    for (const tipo of OBRIGATORIOS.slice(0, -1)) {
      await escrever(
        sAna,
        `/admissoes/${adm.id}/documentos/${(await docDe(sAna, adm.id, tipo)).id}/aprovar`,
      ).expect(200);
    }
    const ultimo = (
      await docDe(sAna, adm.id, OBRIGATORIOS[OBRIGATORIOS.length - 1])
    ).id;
    const [aprovar, cancelar] = await Promise.all([
      escrever(sAna, `/admissoes/${adm.id}/documentos/${ultimo}/aprovar`),
      escrever(sAdm, `/admissoes/${adm.id}/cancelar`),
    ]);
    expect([aprovar.status, cancelar.status].sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    // O perdedor e 409 pelo unico motivo honesto: a admissao ja estava fechada.
    const perdedor = aprovar.status === 200 ? cancelar : aprovar;
    expect(corpo(perdedor).message).toBe('admissao fechada');
    const venceuAprovacao = aprovar.status === 200;
    expect(await statusDe(sAdm, adm.id)).toBe(
      venceuAprovacao ? 'COMPLETA' : 'CANCELADA',
    );
    // O perdedor nao escreveu efeito nenhum: a auditoria so conta quem passou pelo lock,
    // e o link so e revogado se foi o cancelar que venceu a trava. Se as duas requests
    // serializarem no agendador, o teste passa igual: prova a trava, nao a janela.
    expect(await auditoriaDe(A, adm.id, 'APROVOU')).toHaveLength(
      venceuAprovacao ? OBRIGATORIOS.length : OBRIGATORIOS.length - 1,
    );
    expect(await auditoriaDe(A, adm.id, 'CANCELOU')).toHaveLength(
      venceuAprovacao ? 0 : 1,
    );
    const linksAtivos = await comoOwner(
      (tx) =>
        tx.linkCandidato.count({
          where: { admissaoId: adm.id, revogadoEm: null },
        }),
      A,
    );
    expect(linksAtivos).toBe(venceuAprovacao ? 1 : 0);
  });
});
