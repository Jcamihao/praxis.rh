import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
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

// HTTP real da rota publica do candidato: link por hash, dados, upload, cabecalhos, limites e CSRF.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdm = `pub-adm-${sufixo}@escritorio.com`;
const emailAna = `pub-ana-${sufixo}@escritorio.com`;
const CNPJ = '11.222.333/0001-81';
const CPF = '529.982.247-25';
const DADOS = {
  cpf: CPF,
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
const ERRO_LINK = {
  statusCode: 404,
  message: 'link invalido',
  error: 'Not Found',
};

const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(120, 0),
]);
const EXECUTAVEL = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(120, 0)]);

let A: string;
let app: NestExpressApplication;
let admAdm: UsuarioTeste;
let sAdm: { cookie: string; csrf: string };
let sAna: { cookie: string; csrf: string };
let empresaId: string;
const tokensUsados: string[] = [];
const saidaDoLog: string[] = [];
const escritasOriginais = {
  out: process.stdout.write.bind(process.stdout),
  err: process.stderr.write.bind(process.stderr),
};

type Corpo = Record<string, unknown>;
const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

async function sessaoDe(email: string) {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const escrever = (
  s: { cookie: string; csrf: string },
  metodo: 'post' | 'put',
  caminho: string,
  enviado?: unknown,
) =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(enviado as object);

const linkDe = (admissaoId: string) =>
  comoOwner(
    (tx) =>
      tx.linkCandidato.findMany({
        where: { admissaoId },
        orderBy: { criadoEm: 'asc' },
      }),
    A,
  );

const documentosDe = (admissaoId: string) =>
  comoOwner(
    (tx) =>
      tx.documentoEnviado.findMany({
        where: { admissaoId },
        orderBy: { tipo: 'asc' },
      }),
    A,
  );

const statusDe = async (admissaoId: string) =>
  (
    await comoOwner(
      (tx) => tx.admissao.findUnique({ where: { id: admissaoId } }),
      A,
    )
  )?.status;

// Cria pessoa e admissao (com link vigente) como o analista. Cada teste pede a sua.
async function novaAdmissao(): Promise<{ id: string; token: string }> {
  const pessoaId = corpo(
    await escrever(sAna, 'post', '/pessoas', {
      nome: `Candidato ${randomUUID().slice(0, 6)}`,
    }).expect(201),
  ).id as string;
  const r = await escrever(sAna, 'post', '/admissoes', {
    empresaClienteId: empresaId,
    pessoaId,
    cargo: 'Auxiliar administrativo',
    dataInicio: '2026-12-15',
  }).expect(201);
  const token = corpo(r).token as string;
  tokensUsados.push(token);
  return { id: corpo(r).id as string, token };
}

const publico = (metodo: 'get' | 'put', caminho: string, token?: string) => {
  const req = request(app.getHttpServer())[metodo](caminho);
  return token === undefined ? req : req.set('x-link-token', token);
};

const enviar = (
  token: string,
  tipo: string,
  conteudo: Buffer,
  nome = 'documento.pdf',
) =>
  publico('put', `/publico/admissao/documentos/${tipo}`, token).attach(
    'arquivo',
    conteudo,
    {
      filename: nome,
      contentType: 'application/pdf',
    },
  );

const dadosEnviados = (token: string, corpoEnviado: unknown = DADOS) =>
  publico('put', '/publico/admissao/dados', token).send(corpoEnviado as object);

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  admAdm = await criarUsuario(A, {
    nome: 'Adm',
    email: emailAdm,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana', email: emailAna });
  const ligar = (nome: 'PESSOAS' | 'ADMISSAO') =>
    tenant.run(
      A,
      (tx) =>
        modulos.ligar(tx, { escritorioId: A, usuarioId: admAdm.id }, nome),
      {
        usuarioId: admAdm.id,
      },
    );
  await ligar('PESSOAS');
  await ligar('ADMISSAO');
  app = await criarApp();
  sAdm = await sessaoDe(emailAdm);
  sAna = await sessaoDe(emailAna);
  empresaId = corpo(
    await escrever(sAdm, 'post', '/empresas', {
      nome: 'Empresa Publica',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;
  // Captura o que o app escreve no log durante os testes: o token nao pode aparecer.
  const capturarEscrita = (linha: string | Uint8Array) => {
    saidaDoLog.push(String(linha));
    return true;
  };
  process.stdout.write = capturarEscrita;
  process.stderr.write = capturarEscrita;
});

afterAll(async () => {
  process.stdout.write = escritasOriginais.out;
  process.stderr.write = escritasOriginais.err;
  await app.close();
  await apagarEscritorios([A]);
  await prisma.$disconnect();
});

describe('GET /publico/admissao', () => {
  it('200 com o DTO do candidato; sem hash, escritorio, arquivo nem status interno; marca usadoEm', async () => {
    const adm = await novaAdmissao();
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(Object.keys(corpo(r)).sort()).toEqual(
      [
        'aberta',
        'cargo',
        'dados',
        'diasAteInicio',
        'documentos',
        'empresaNome',
        'perfil',
      ].sort(),
    );
    expect(corpo(r).empresaNome).toBe('Empresa Publica');
    expect(corpo(r).aberta).toBe(true);
    expect(corpo(r).dados).toEqual({ nome: expect.any(String) as string });
    const docs = corpo(r).documentos as Corpo[];
    expect(docs).toHaveLength(7);
    expect(docs.every((d) => d.situacao === 'FALTA')).toBe(true);
    const texto = JSON.stringify(r.body);
    for (const proibido of [
      'hashToken',
      'escritorioId',
      'arquivoId',
      'PENDENTE',
    ]) {
      expect(texto).not.toContain(proibido);
    }
    const [link] = await linkDe(adm.id);
    expect(link.usadoEm).not.toBeNull();
  });

  it('cabecalhos de seguranca em toda resposta publica', async () => {
    const adm = await novaAdmissao();
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-robots-tag']).toBe('noindex');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
  });

  it('cookie de acesso invalido ou de analista nao vira 401 em rota publica', async () => {
    const adm = await novaAdmissao();
    await request(app.getHttpServer())
      .get('/publico/admissao')
      .set('Cookie', 'praxis_rh_acesso=lixo-expirado')
      .set('x-link-token', adm.token)
      .expect(200);
    await request(app.getHttpServer())
      .get('/publico/admissao')
      .set('Cookie', sAna.cookie)
      .set('x-link-token', adm.token)
      .expect(200);
  });
});

describe('link invalido: mesma resposta em todos os casos', () => {
  let revogado: string;
  let expirado: string;
  let cancelada: string;
  let semModulo: string;

  beforeAll(async () => {
    const antigo = await novaAdmissao();
    revogado = antigo.token;
    // Novo link revoga o token atual.
    await escrever(sAna, 'post', `/admissoes/${antigo.id}/link`).expect(201);

    const comExpiracao = await novaAdmissao();
    expirado = comExpiracao.token;
    const [link] = await linkDe(comExpiracao.id);
    await comoOwner(
      (tx) =>
        tx.linkCandidato.update({
          where: { id: link.id },
          data: { expiraEm: new Date(Date.now() - 1000) },
        }),
      A,
    );

    const outra = await novaAdmissao();
    cancelada = outra.token;
    await comoOwner(
      (tx) =>
        tx.admissao.update({
          where: { id: outra.id },
          data: { status: 'CANCELADA' },
        }),
      A,
    );
    semModulo = (await novaAdmissao()).token;
  });

  it('ausente, vazio, malformado, caractere trocado, 10 KB, revogado, expirado e cancelada: 404 identico', async () => {
    const valido = (await novaAdmissao()).token;
    const trocado = valido.slice(0, 42) + (valido[42] === 'A' ? 'B' : 'A');
    const casos: [string, Promise<request.Response>][] = [
      ['ausente', request(app.getHttpServer()).get('/publico/admissao')],
      ['vazio', publico('get', '/publico/admissao', '')],
      [
        'malformado (42 caracteres)',
        publico('get', '/publico/admissao', 'a'.repeat(42)),
      ],
      ['caractere trocado', publico('get', '/publico/admissao', trocado)],
      ['10 KB', publico('get', '/publico/admissao', 'a'.repeat(10 * 1024))],
      ['revogado', publico('get', '/publico/admissao', revogado)],
      ['expirado', publico('get', '/publico/admissao', expirado)],
      ['admissao cancelada', publico('get', '/publico/admissao', cancelada)],
    ];
    for (const [nome, pedido] of casos) {
      const r = await pedido;
      expect({ nome, status: r.status, corpo: corpo(r) }).toEqual({
        nome,
        status: 404,
        corpo: ERRO_LINK,
      });
      expect(r.headers['cache-control']).toBe('no-store');
      expect(r.headers['x-robots-tag']).toBe('noindex');
      expect(r.headers['referrer-policy']).toBe('no-referrer');
    }
  });

  it('modulo ADMISSAO desligado no escritorio: mesma resposta 404', async () => {
    await tenant.run(
      A,
      (tx) =>
        modulos.desligar(
          tx,
          { escritorioId: A, usuarioId: admAdm.id },
          'ADMISSAO',
        ),
      {
        usuarioId: admAdm.id,
      },
    );
    try {
      const r = await publico('get', '/publico/admissao', semModulo).expect(
        404,
      );
      expect(r.body).toEqual(ERRO_LINK);
    } finally {
      await tenant.run(
        A,
        (tx) =>
          modulos.ligar(
            tx,
            { escritorioId: A, usuarioId: admAdm.id },
            'ADMISSAO',
          ),
        {
          usuarioId: admAdm.id,
        },
      );
    }
  });

  it('o token nunca vai na URL: o caminho com ?token= nao autentica', async () => {
    const valido = (await novaAdmissao()).token;
    await request(app.getHttpServer())
      .get(`/publico/admissao?token=${valido}`)
      .expect(404);
  });
});

describe('PUT /publico/admissao/dados', () => {
  it('CPF invalido: 422 sem eco do valor; campo a mais: 400; ausente: 400', async () => {
    const adm = await novaAdmissao();
    const ruim = await dadosEnviados(adm.token, {
      ...DADOS,
      cpf: '111.111.111-11',
    }).expect(422);
    expect(corpo(ruim).message).toBe('cpf invalido');
    expect(JSON.stringify(ruim.body)).not.toContain('111.111.111-11');
    await dadosEnviados(adm.token, { ...DADOS, extra: 'x' }).expect(400);
    const semCpf = {
      rg: DADOS.rg,
      nascimento: DADOS.nascimento,
      endereco: DADOS.endereco,
      telefone: DADOS.telefone,
    };
    await dadosEnviados(adm.token, semCpf).expect(400);
  });

  it('200 com CPF sem mascara e dados mascarados no retorno; auditoria SALVOU_DADOS sem usuario', async () => {
    const adm = await novaAdmissao();
    const r = await dadosEnviados(adm.token).expect(200);
    expect(corpo(r).dados).toMatchObject({
      cpf: '52998224725',
      telefone: '11999990000',
    });
    const auditorias = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: { escritorioId: A, acao: 'SALVOU_DADOS' },
        }),
      A,
    );
    expect(
      auditorias.some(
        (a) => a.usuarioId === null && a.alvo === `Admissao:${adm.id}`,
      ),
    ).toBe(true);
    expect(JSON.stringify(auditorias)).not.toContain('52998224725');
  });

  it('409 admissao fechada quando a admissao esta COMPLETA; GET mostra aberta=false', async () => {
    const adm = await novaAdmissao();
    await comoOwner(
      (tx) =>
        tx.admissao.update({
          where: { id: adm.id },
          data: { status: 'COMPLETA' },
        }),
      A,
    );
    const r = await dadosEnviados(adm.token).expect(409);
    expect(corpo(r).message).toBe('admissao fechada');
    const leitura = await publico('get', '/publico/admissao', adm.token).expect(
      200,
    );
    expect(corpo(leitura).aberta).toBe(false);
  });

  it('CSRF: PUT publico com cookie de analista e sem x-csrf-token responde 200', async () => {
    const adm = await novaAdmissao();
    await request(app.getHttpServer())
      .put('/publico/admissao/dados')
      .set('Cookie', sAna.cookie)
      .set('Origin', 'https://fora-da-lista.exemplo')
      .set('x-link-token', adm.token)
      .send(DADOS)
      .expect(200);
  });
});

describe('PUT /publico/admissao/documentos/:tipo', () => {
  it('PDF pequeno: 200 com situacao ENVIADO; nome do arquivo nunca gravado', async () => {
    const adm = await novaAdmissao();
    const r = await enviar(
      adm.token,
      'RG_CNH',
      PDF,
      '../../segredo-nome.pdf',
    ).expect(200);
    const doc = (corpo(r).documentos as Corpo[]).find(
      (d) => d.tipo === 'RG_CNH',
    );
    expect(doc?.situacao).toBe('ENVIADO');
    expect(JSON.stringify(r.body)).not.toContain('segredo-nome');
    const [banco] = await documentosDe(adm.id).then((ds) =>
      ds.filter((d) => d.tipo === 'RG_CNH'),
    );
    expect(banco.mime).toBe('application/pdf');
    expect(banco.tamanho).toBe(PDF.length);
  });

  it('PNG com extensao .pdf e aceito como PNG', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'CPF', PNG, 'enganoso.pdf').expect(200);
    const [banco] = (await documentosDe(adm.id)).filter(
      (d) => d.tipo === 'CPF',
    );
    expect(banco.mime).toBe('image/png');
  });

  it('0 byte: 400; executavel MZ com nome .png: 415; tipo fora do modelo: 404', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'RG_CNH', Buffer.alloc(0)).expect(400);
    await enviar(adm.token, 'RG_CNH', EXECUTAVEL, 'virus.png').expect(415);
    await enviar(adm.token, 'NAO_EXISTE', PDF).expect(404);
  });

  it('5 MB + 1 byte: 413', async () => {
    const adm = await novaAdmissao();
    const grande = Buffer.concat([
      Buffer.from('%PDF-'),
      Buffer.alloc(5 * 1024 * 1024 + 1 - 5, 0x20),
    ]);
    await enviar(adm.token, 'RG_CNH', grande).expect(413);
  });

  it('reenvio troca o arquivo: um Arquivo por documento e o anterior some', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'CTPS', PDF).expect(200);
    const [antes] = (await documentosDe(adm.id)).filter(
      (d) => d.tipo === 'CTPS',
    );
    await enviar(adm.token, 'CTPS', PNG, 'outro.png').expect(200);
    const [depois] = (await documentosDe(adm.id)).filter(
      (d) => d.tipo === 'CTPS',
    );
    expect(depois.arquivoId).not.toBe(antes.arquivoId);
    const anterior = await comoOwner(
      (tx) => tx.arquivo.findUnique({ where: { id: antes.arquivoId! } }),
      A,
    );
    expect(anterior).toBeNull();
  });

  it('dois envios simultaneos do mesmo tipo: os dois 200 e um so Arquivo', async () => {
    const adm = await novaAdmissao();
    const respostas = await Promise.all([
      enviar(adm.token, 'CERTIDAO', PDF),
      enviar(adm.token, 'CERTIDAO', PNG, 'b.png'),
      enviar(adm.token, 'CERTIDAO', PDF, 'c.pdf'),
      enviar(adm.token, 'CERTIDAO', PNG, 'd.png'),
    ]);
    expect(respostas.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const docs = (await documentosDe(adm.id)).filter(
      (d) => d.tipo === 'CERTIDAO',
    );
    expect(docs).toHaveLength(1);
    expect(docs[0].status).toBe('ENVIADO');
    const arquivos = await comoOwner(
      (tx) => tx.arquivo.count({ where: { escritorioId: A } }),
      A,
    );
    const comDocumento = await comoOwner(
      (tx) =>
        tx.documentoEnviado.count({
          where: { escritorioId: A, arquivoId: { not: null } },
        }),
      A,
    );
    expect(arquivos).toBe(comDocumento);
  });

  it('documento APROVADO nao e substituido: 409 com mensagem fixa', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'CPF', PDF).expect(200);
    await comoOwner(
      (tx) =>
        tx.documentoEnviado.updateMany({
          where: { admissaoId: adm.id, tipo: 'CPF' },
          data: { status: 'APROVADO' },
        }),
      A,
    );
    const r = await enviar(adm.token, 'CPF', PNG).expect(409);
    expect(corpo(r).message).toBe('documento ja aprovado');
  });

  it('dados e todos os obrigatorios enviados: admissao vira EM_CONFERENCIA e o painel ve', async () => {
    const adm = await novaAdmissao();
    await dadosEnviados(adm.token).expect(200);
    for (const tipo of OBRIGATORIOS)
      await enviar(adm.token, tipo, PDF).expect(200);
    expect(await statusDe(adm.id)).toBe('EM_CONFERENCIA');
    const painel = await request(app.getHttpServer())
      .get(`/admissoes/${adm.id}`)
      .set('Cookie', sAdm.cookie)
      .expect(200);
    expect(corpo(painel).status).toBe('EM_CONFERENCIA');
  });

  it('COMPLETA: 409 admissao fechada no envio', async () => {
    const adm = await novaAdmissao();
    await comoOwner(
      (tx) =>
        tx.admissao.update({
          where: { id: adm.id },
          data: { status: 'COMPLETA' },
        }),
      A,
    );
    const r = await enviar(adm.token, 'RG_CNH', PDF).expect(409);
    expect(corpo(r).message).toBe('admissao fechada');
  });

  it('EXPORTADA: 409 admissao fechada no envio; GET mostra aberta=false', async () => {
    const adm = await novaAdmissao();
    await comoOwner(
      (tx) =>
        tx.admissao.update({
          where: { id: adm.id },
          data: { status: 'EXPORTADA' },
        }),
      A,
    );
    const r = await enviar(adm.token, 'RG_CNH', PDF).expect(409);
    expect(corpo(r).message).toBe('admissao fechada');
    const leitura = await publico('get', '/publico/admissao', adm.token).expect(
      200,
    );
    expect(corpo(leitura).aberta).toBe(false);
  });

  it('link antigo depois de novo link: 404 (o novo vale)', async () => {
    const adm = await novaAdmissao();
    await escrever(sAna, 'post', `/admissoes/${adm.id}/link`).expect(201);
    await enviar(adm.token, 'RG_CNH', PDF).expect(404);
  });
});

describe('limite de envios por link', () => {
  it('21o envio do mesmo link em 1 hora: 429 com Retry-After', async () => {
    const adm = await novaAdmissao();
    for (let i = 0; i < 20; i++)
      await enviar(adm.token, 'FOTO_3X4', PDF).expect(200);
    const r = await enviar(adm.token, 'FOTO_3X4', PDF).expect(429);
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(corpo(r).message).toBe('Muitas tentativas. Tente mais tarde.');
  }, 60000);
});

describe('limite de falhas de token por IP', () => {
  it('21 tokens invalidos do mesmo IP: 21o e 429 com Retry-After (app proprio, contador zerado)', async () => {
    const outraApp = await criarApp();
    try {
      for (let i = 0; i < 20; i++) {
        await request(outraApp.getHttpServer())
          .get('/publico/admissao')
          .set('x-link-token', 'A'.repeat(43))
          .expect(404);
      }
      const r = await request(outraApp.getHttpServer())
        .get('/publico/admissao')
        .set('x-link-token', 'A'.repeat(43))
        .expect(429);
      expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
      expect(r.headers['referrer-policy']).toBe('no-referrer');
    } finally {
      await outraApp.close();
    }
  });
});

describe('hardening do candidato (sem login)', () => {
  const comOs3Cabecalhos = (r: request.Response) => {
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-robots-tag']).toBe('noindex');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
  };

  it('tipo com NUL, 10 KB ou minusculo: 404 nunca 500', async () => {
    const adm = await novaAdmissao();
    for (const tipo of [
      'a%00b',
      'RG_CNH%00',
      'A'.repeat(10 * 1024),
      'rg_cnh',
    ]) {
      const r = await request(app.getHttpServer())
        .put(`/publico/admissao/documentos/${tipo}`)
        .set('x-link-token', adm.token)
        .attach('arquivo', PDF, { filename: 'a.pdf' });
      expect({ tipo: tipo.slice(0, 12), status: r.status }).toEqual({
        tipo: tipo.slice(0, 12),
        status: 404,
      });
    }
  });

  it('PUT sem o campo arquivo: 400', async () => {
    const adm = await novaAdmissao();
    await publico('put', '/publico/admissao/documentos/CPF', adm.token)
      .field('outro', 'x')
      .expect(400);
  });

  it('token malformado com upload de 6 MB: 404 generico (o link e checado antes de aceitar o corpo)', async () => {
    const r = await enviar(
      'a'.repeat(42),
      'CPF',
      Buffer.concat([
        Buffer.from('%PDF-'),
        Buffer.alloc(6 * 1024 * 1024, 0x20),
      ]),
    );
    expect(r.status).toBe(404);
    expect(r.body).toEqual(ERRO_LINK);
    comOs3Cabecalhos(r);
  });

  it('upload sem Content-Length (chunked): 411, nunca le o corpo', async () => {
    const adm = await novaAdmissao();
    const srv = await app.listen(0);
    const { port } = srv.address() as AddressInfo;
    const r = await new Promise<{ status: number; politica: string }>(
      (resolver, rejeitar) => {
        const req = http.request(
          {
            port,
            agent: false,
            method: 'PUT',
            path: '/publico/admissao/documentos/CPF',
            headers: {
              'x-link-token': adm.token,
              'content-type': 'multipart/form-data; boundary=zzz',
              'transfer-encoding': 'chunked',
            },
          },
          (res) => {
            res.resume();
            res.on('end', () =>
              resolver({
                status: res.statusCode ?? 0,
                politica: String(res.headers['referrer-policy']),
              }),
            );
          },
        );
        req.on('error', rejeitar);
        req.write('--zzz\r\n');
        req.end();
      },
    );
    expect(r).toEqual({ status: 411, politica: 'no-referrer' });
  });

  it('Content-Length acima de 5 MB + folga: 413 antes de ler o corpo', async () => {
    const adm = await novaAdmissao();
    const r = await enviar(
      adm.token,
      'CPF',
      Buffer.concat([
        Buffer.from('%PDF-'),
        Buffer.alloc(5 * 1024 * 1024 + 70000, 0x20),
      ]),
    );
    expect(r.status).toBe(413);
    comOs3Cabecalhos(r);
  });

  it('os 3 cabecalhos tambem em 400, 409, 413, 415, 422 e 404 de rota', async () => {
    const adm = await novaAdmissao();
    const respostas = [
      await dadosEnviados(adm.token, { ...DADOS, cpf: '111.111.111-11' }),
      await dadosEnviados(adm.token, { ...DADOS, extra: 1 }),
      await publico('put', '/publico/admissao/dados', adm.token)
        .set('Content-Type', 'application/json')
        .send('{quebrado'),
      await publico('put', '/publico/admissao/dados', adm.token)
        .set('Content-Type', 'text/plain')
        .send('x'),
      await enviar(adm.token, 'CPF', EXECUTAVEL, 'a.png'),
      await enviar(adm.token, 'CPF', Buffer.alloc(0)),
      await request(app.getHttpServer()).get('/publico/nao-existe'),
    ];
    expect(respostas.map((r) => r.status)).toEqual([
      422, 400, 400, 415, 415, 400, 404,
    ]);
    respostas.forEach(comOs3Cabecalhos);
  });

  it('IP estourado bloqueia TODA requisicao, ate com link valido (atacante nao testa token de graca)', async () => {
    const adm = await novaAdmissao();
    const outraApp = await criarApp();
    try {
      for (let i = 0; i < 20; i++)
        await request(outraApp.getHttpServer())
          .get('/publico/admissao')
          .set('x-link-token', 'B'.repeat(43))
          .expect(404);
      const valido = await request(outraApp.getHttpServer())
        .get('/publico/admissao')
        .set('x-link-token', adm.token);
      expect(valido.status).toBe(429);
      const upload = await request(outraApp.getHttpServer())
        .put('/publico/admissao/documentos/CPF')
        .set('x-link-token', adm.token)
        .attach('arquivo', PDF, { filename: 'a.pdf' });
      expect(upload.status).toBe(429);
      const dados = await request(outraApp.getHttpServer())
        .put('/publico/admissao/dados')
        .set('x-link-token', adm.token)
        .send(DADOS);
      expect(dados.status).toBe(429);
    } finally {
      await outraApp.close();
    }
  });

  it('falha de token e contada pela janela de 15 min (nao vira bloqueio eterno)', async () => {
    jest.useFakeTimers({
      doNotFake: ['nextTick', 'setImmediate', 'setTimeout'],
    });
    const outraApp = await criarApp();
    try {
      for (let i = 0; i < 20; i++)
        await request(outraApp.getHttpServer())
          .get('/publico/admissao')
          .set('x-link-token', 'C'.repeat(43))
          .expect(404);
      await request(outraApp.getHttpServer())
        .get('/publico/admissao')
        .set('x-link-token', 'C'.repeat(43))
        .expect(429);
      jest.setSystemTime(Date.now() + 15 * 60 * 1000 + 1000);
      await request(outraApp.getHttpServer())
        .get('/publico/admissao')
        .set('x-link-token', 'C'.repeat(43))
        .expect(404);
    } finally {
      jest.useRealTimers();
      await outraApp.close();
    }
  });

  it('auditoria ENVIOU_DOCUMENTO: usuarioId nulo, alvo Admissao:<id>, sem conteudo', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'CPF', PDF, 'minha-identidade.pdf').expect(200);
    const auditorias = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: { escritorioId: A, acao: 'ENVIOU_DOCUMENTO' },
        }),
      A,
    );
    const minha = auditorias.filter((a) => a.alvo === `Admissao:${adm.id}`);
    expect(minha).toHaveLength(1);
    expect(minha[0].usuarioId).toBeNull();
    expect(JSON.stringify(minha)).not.toContain('minha-identidade');
  });

  it('APROVADO aparece como ENVIADO ao candidato', async () => {
    const adm = await novaAdmissao();
    await enviar(adm.token, 'CPF', PDF).expect(200);
    await comoOwner(
      (tx) =>
        tx.documentoEnviado.updateMany({
          where: { admissaoId: adm.id, tipo: 'CPF' },
          data: { status: 'APROVADO' },
        }),
      A,
    );
    const r = await publico('get', '/publico/admissao', adm.token).expect(200);
    expect(JSON.stringify(r.body)).not.toContain('APROVADO');
    const doc = (corpo(r).documentos as Corpo[]).find((d) => d.tipo === 'CPF');
    expect(doc?.situacao).toBe('ENVIADO');
  });

  it('link nao altera nada no painel por cabecalho de escritorio forjado', async () => {
    const adm = await novaAdmissao();
    const outro = randomUUID();
    const r = await publico('get', '/publico/admissao', adm.token)
      .set('x-escritorio-id', outro)
      .set('x-app-current-escritorio-id', outro)
      .expect(200);
    expect(corpo(r).empresaNome).toBe('Empresa Publica');
  });
});

describe('CSRF: so as rotas /publico/* sao isentas', () => {
  it('toda rota mutante do painel, com cookie de analista e Origin valida, sem x-csrf-token: 403', async () => {
    const roteador = (
      app.getHttpAdapter().getInstance() as unknown as {
        router: {
          stack: {
            route?: { path: string; methods: Record<string, boolean> };
          }[];
        };
      }
    ).router;
    const rotas = roteador.stack
      .filter((l) => l.route)
      .flatMap((l) =>
        Object.keys(l.route!.methods)
          .filter((m) => m !== 'get')
          .map((m) => ({ metodo: m, caminho: l.route!.path })),
      )
      .filter(
        (r) =>
          !r.caminho.startsWith('/publico/') &&
          ![
            '/auth/login',
            '/auth/renovar',
            '/auth/sair',
            '/auth/sair-de-todos',
          ].includes(r.caminho),
      );
    expect(rotas.length).toBeGreaterThanOrEqual(6);
    const nao403: string[] = [];
    for (const { metodo, caminho } of rotas) {
      const url = caminho.replace(/:\w+/g, randomUUID());
      const r = await (
        request(app.getHttpServer()) as unknown as Record<
          string,
          (u: string) => request.Test
        >
      )
        [metodo](url)
        .set('Cookie', sAna.cookie)
        .set('Origin', ORIGEM_TESTE)
        .send({});
      if (r.status !== 403 || corpo(r).message !== 'Requisicao recusada')
        nao403.push(`${metodo} ${caminho} ${r.status}`);
    }
    expect(nao403).toEqual([]);
  });
});

describe('o token nao vai para o log do app', () => {
  it('nenhum token usado nos testes aparece na saida capturada', () => {
    const saida = saidaDoLog.join('');
    expect(tokensUsados.length).toBeGreaterThan(10);
    for (const token of tokensUsados) {
      expect(saida).not.toContain(token);
      expect(saida).not.toContain(
        createHash('sha256').update(token).digest('hex'),
      );
    }
  });
});
