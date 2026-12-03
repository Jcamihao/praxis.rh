/**
 * E2E real do armazenamento de documentos no MinIO: bytes cifrados no bucket, ponteiro no Postgres.
 *
 * Variaveis que o teste espera (so nomes; os valores ficam no shell e sao gerados na hora):
 *   DATABASE_URL            papel praxis_rh_app (runtime, sujeito a RLS)
 *   DATABASE_URL_OWNER      papel praxis_rh_owner: checagem de linhas e limpeza (ver test/acesso-owner.ts)
 *   PRAXIS_RH_MASTER_KEY    chave mestra da cifra (hex de 32 bytes)
 *   PRAXIS_RH_ARMAZENAMENTO minio (o teste grava esse valor antes de carregar o AppModule)
 *   MINIO_ENDPOINT          127.0.0.1
 *   MINIO_PORT              9100
 *   MINIO_ACCESS_KEY        credencial do MinIO descartavel
 *   MINIO_SECRET_KEY        credencial do MinIO descartavel
 *   MINIO_BUCKET            bucket de teste: o teste cria se nao existir e remove o que criou no fim
 *   MINIO_USE_SSL           false
 *
 * Pre-requisito: npm run build (o teste de comando executa dist/ferramentas/limpar-orfaos.js).
 * Fica no grupo serial (test/jest-e2e-serial.json): lista e apaga o bucket inteiro e o banco.
 */
import { execFile } from 'node:child_process';
import './armazenamento-minio-ambiente';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Prisma } from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { Client } from 'minio';
import * as fixtures from './auth-fixtures';
import request from 'supertest';
import {
  ArmazenamentoMinio,
  chaveDoObjeto,
} from '../src/armazenamento/armazenamento-minio';
import { ArmazenamentoModule } from '../src/armazenamento/armazenamento.module';
import {
  type ConfigArmazenamentoMinio,
  lerConfigArmazenamento,
} from '../src/armazenamento/config-armazenamento';
import { criarObjetosMinio } from '../src/armazenamento/objetos-minio';
import type { ObjetoListado } from '../src/armazenamento/repositorio-objetos';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import {
  IDADE_MINIMA_MS,
  limparOrfaos,
} from '../src/ferramentas/limpar-orfaos';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';

const execFileAsync = promisify(execFile);
const BACKEND = join(__dirname, '..');
const CAMINHO_COMANDO = join(
  BACKEND,
  'dist',
  'ferramentas',
  'limpar-orfaos.js',
);
const DOIS_HORAS_MS = 2 * 60 * 60 * 1000;
const CINCO_MINUTOS_MS = 5 * 60 * 1000;
const TIMEOUT_TRANSACAO = { timeoutMs: 30000 };
const CNPJ = '11.222.333/0001-81';
const DADOS = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '(11) 99999-0000',
};
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 0x20)]);
const PDF_NOVO = Buffer.concat([
  Buffer.from('%PDF-1.4\n'),
  Buffer.alloc(200, 0x2e),
]);

function criarCincoMegas(): Buffer {
  const dados = Buffer.alloc(5 * 1024 * 1024);
  for (let i = 0; i < dados.length; i++) dados[i] = (i * 31 + 7) & 0xff;
  return dados;
}
const CINCO_MB = criarCincoMegas();

function configMinioDoAmbiente(): ConfigArmazenamentoMinio {
  const config = lerConfigArmazenamento({
    ...process.env,
    PRAXIS_RH_ARMAZENAMENTO: 'minio',
  });
  if (config.modo !== 'minio')
    throw new Error('configuracao do teste precisa ser minio');
  return config;
}

const CONFIG = configMinioDoAmbiente();
const cliente = new Client({
  endPoint: CONFIG.endpoint,
  port: CONFIG.porta,
  useSSL: CONFIG.ssl,
  accessKey: CONFIG.acessoChave,
  secretKey: CONFIG.segredoChave,
});
const objetos = criarObjetosMinio(CONFIG);
const armazenamento = new ArmazenamentoMinio(
  new CriptografiaService(),
  objetos,
);
const prismaApp = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
const tenant = new TenantPrismaService(prismaApp as unknown as PrismaService);

const ESCRITORIOS: string[] = [];
const sufixo = randomUUID().slice(0, 8);
let criouBucket = false;

beforeAll(async () => {
  if (!(await cliente.bucketExists(CONFIG.bucket))) {
    await cliente.makeBucket(CONFIG.bucket);
    criouBucket = true;
  }
});

afterAll(async () => {
  await apagarEscritorios(ESCRITORIOS);
  for (const escritorioId of ESCRITORIOS) {
    for (const chave of await chavesDo(`${escritorioId}/`)) {
      await cliente.removeObject(CONFIG.bucket, chave);
    }
  }
  if (criouBucket) await cliente.removeBucket(CONFIG.bucket);
  await prismaApp.$disconnect();
});

async function novoEscritorio(): Promise<string> {
  const id = randomUUID();
  ESCRITORIOS.push(id);
  await tenant.run(id, (tx) =>
    tx.escritorio.create({ data: { id, nome: `MINIO-${id.slice(0, 8)}` } }),
  );
  return id;
}

const gravar = (escritorioId: string, dados: Buffer) =>
  tenant.run(
    escritorioId,
    (tx) => armazenamento.gravar(tx, escritorioId, dados),
    TIMEOUT_TRANSACAO,
  );

const ler = (escritorioId: string, id: string) =>
  tenant.run(
    escritorioId,
    (tx) => armazenamento.ler(tx, escritorioId, id),
    TIMEOUT_TRANSACAO,
  );

async function bytesDoObjeto(chave: string): Promise<Buffer> {
  const fluxo = await cliente.getObject(CONFIG.bucket, chave);
  const pedacos: Buffer[] = [];
  for await (const pedaco of fluxo) pedacos.push(pedaco as Buffer);
  return Buffer.concat(pedacos);
}

async function existeObjeto(chave: string): Promise<boolean> {
  try {
    await cliente.statObject(CONFIG.bucket, chave);
    return true;
  } catch {
    return false;
  }
}

async function itensDo(prefixo: string): Promise<ObjetoListado[]> {
  const itens: ObjetoListado[] = [];
  for await (const item of objetos.listar(prefixo)) itens.push(item);
  return itens;
}

async function chavesDo(prefixo: string): Promise<string[]> {
  return (await itensDo(prefixo)).map((item) => item.chave);
}

// Linha de Arquivo lida como papel owner, no contexto do escritorio (mesma checagem do comando).
function linhaDoArquivo(escritorioId: string, id: string) {
  return comoOwner(
    (tx) => tx.arquivo.findFirst({ where: { id, escritorioId } }),
    escritorioId,
  );
}

function limpezaComo(agora: Date) {
  return limparOrfaos({
    objetos,
    existeLinha: async (escritorioId, arquivoId) =>
      (await linhaDoArquivo(escritorioId, arquivoId)) !== null,
    agora: () => agora,
    idadeMinimaMs: IDADE_MINIMA_MS,
  });
}

async function chavesNovasDepois(escritorioId: string, antes: Set<string>) {
  return (await chavesDo(`${escritorioId}/`)).filter((c) => !antes.has(c));
}

describe('armazenamento no MinIO real (sem HTTP)', () => {
  it('ida e volta de 0 byte, PDF e 5 MB com o adaptador real', async () => {
    const escritorio = await novoEscritorio();
    for (const dados of [Buffer.alloc(0), PDF, CINCO_MB]) {
      const id = await gravar(escritorio, dados);
      const lido = await ler(escritorio, id);
      expect(lido?.equals(dados)).toBe(true);
    }
  }, 120000);

  it('o objeto no bucket, lido pelo cliente minio, comeca com v1. e nao contem o PDF', async () => {
    const escritorio = await novoEscritorio();
    const id = await gravar(escritorio, PDF);
    const bruto = await bytesDoObjeto(chaveDoObjeto(escritorio, id));
    expect(bruto.subarray(0, 3).toString('utf8')).toBe('v1.');
    expect(bruto.includes(PDF)).toBe(false);
    expect(bruto.includes(Buffer.from('%PDF'))).toBe(false);
    const linha = await linhaDoArquivo(escritorio, id);
    expect(linha?.local).toBe('MINIO');
    expect(linha?.conteudoCifrado).toBeNull();
  });

  it('isolamento: B recebe null pelo id de A, e o objeto de A copiado para a chave de B nao decifra', async () => {
    const a = await novoEscritorio();
    const b = await novoEscritorio();
    const idA = await gravar(a, PDF);
    expect(await ler(b, idA)).toBeNull();
    const idB = randomUUID();
    await tenant.run(b, (tx) =>
      tx.arquivo.create({ data: { id: idB, escritorioId: b, local: 'MINIO' } }),
    );
    await cliente.putObject(
      CONFIG.bucket,
      chaveDoObjeto(b, idB),
      await bytesDoObjeto(chaveDoObjeto(a, idA)),
    );
    await expect(ler(b, idB)).rejects.toThrow();
  });

  it('getObject de chave inexistente: codigo real do MinIO, e o adaptador devolve null', async () => {
    const chave = chaveDoObjeto(await novoEscritorio(), randomUUID());
    const codigo = await cliente.getObject(CONFIG.bucket, chave).then(
      () => undefined,
      (erro: unknown) => (erro as { code?: string }).code,
    );
    console.info(`codigo do MinIO para chave inexistente: ${codigo}`);
    expect(['NoSuchKey', 'NotFound']).toContain(codigo);
    expect(await objetos.obter(chave)).toBeNull();
  });

  it('falha entre o envio do objeto e o insert: sem linha, objeto orfao, e a limpeza so o leva depois da idade minima', async () => {
    const escritorio = await novoEscritorio();
    const antes = new Set(await chavesDo(`${escritorio}/`));
    const insertQueFalha = {
      arquivo: {
        create: () => Promise.reject(new Error('falha injetada no insert')),
      },
    } as unknown as Prisma.TransactionClient;
    await expect(
      armazenamento.gravar(insertQueFalha, escritorio, PDF),
    ).rejects.toThrow('falha injetada no insert');
    const novas = await chavesNovasDepois(escritorio, antes);
    expect(novas).toHaveLength(1);
    const [orfao] = novas;
    const idOrfao = orfao.split('/')[1];
    expect(await linhaDoArquivo(escritorio, idOrfao)).toBeNull();
    await limpezaComo(new Date());
    expect(await existeObjeto(orfao)).toBe(true);
    await limpezaComo(new Date(Date.now() + DOIS_HORAS_MS));
    expect(await existeObjeto(orfao)).toBe(false);
  }, 120000);

  it('falha depois do insert: a transacao e desfeita, sem linha, e o objeto orfao sai na limpeza', async () => {
    const escritorio = await novoEscritorio();
    const antes = new Set(await chavesDo(`${escritorio}/`));
    await expect(
      tenant.run(
        escritorio,
        async (tx) => {
          await armazenamento.gravar(tx, escritorio, PDF);
          throw new Error('falha depois do insert');
        },
        TIMEOUT_TRANSACAO,
      ),
    ).rejects.toThrow('falha depois do insert');
    const linhas = await comoOwner(
      (tx) => tx.arquivo.count({ where: { escritorioId: escritorio } }),
      escritorio,
    );
    expect(linhas).toBe(0);
    const [orfao] = await chavesNovasDepois(escritorio, antes);
    expect(orfao).toBeDefined();
    await limpezaComo(new Date(Date.now() + DOIS_HORAS_MS));
    expect(await existeObjeto(orfao)).toBe(false);
  }, 120000);

  it('listar devolve lastModified real do MinIO', async () => {
    const escritorio = await novoEscritorio();
    const chave = chaveDoObjeto(escritorio, randomUUID());
    await cliente.putObject(CONFIG.bucket, chave, Buffer.from('x'));
    const item = (await itensDo(`${escritorio}/`)).find(
      (i) => i.chave === chave,
    );
    expect(item?.modificadoEm).toBeInstanceOf(Date);
    const diferenca = Math.abs(
      (item?.modificadoEm.getTime() ?? 0) - Date.now(),
    );
    expect(diferenca).toBeLessThan(CINCO_MINUTOS_MS);
  });

  it('comando armazenamento:limpar-orfaos: executa o build contra o bucket e o banco reais', async () => {
    const escritorio = await novoEscritorio();
    const orfao = chaveDoObjeto(escritorio, randomUUID());
    await cliente.putObject(CONFIG.bucket, orfao, Buffer.from('sem linha'));
    const idComLinha = await gravar(escritorio, PDF);
    const { stdout } = await execFileAsync('node', [CAMINHO_COMANDO], {
      cwd: BACKEND,
      env: { ...process.env, PRAXIS_RH_ARMAZENAMENTO: 'minio' },
      timeout: 120000,
    });
    expect(stdout.trim()).toMatch(/^apagados=\d+ mantidos=\d+$/);
    for (const segredo of [
      CONFIG.segredoChave,
      CONFIG.acessoChave,
      process.env.PRAXIS_RH_MASTER_KEY ?? '',
    ]) {
      if (segredo) expect(stdout).not.toContain(segredo);
    }
    expect(await existeObjeto(orfao)).toBe(true);
    expect(await existeObjeto(chaveDoObjeto(escritorio, idComLinha))).toBe(
      true,
    );
    await limpezaComo(new Date(Date.now() + DOIS_HORAS_MS));
    expect(await existeObjeto(orfao)).toBe(false);
    expect(await existeObjeto(chaveDoObjeto(escritorio, idComLinha))).toBe(
      true,
    );
  }, 180000);
});

async function subirModulo(config: ConfigArmazenamentoMinio): Promise<void> {
  const modulo = await Test.createTestingModule({
    imports: [ArmazenamentoModule.register(config)],
  }).compile();
  await modulo.init();
  await modulo.close();
}

function semCredencial(mensagem: string): void {
  expect(mensagem).not.toContain(CONFIG.segredoChave);
  expect(mensagem).not.toContain(CONFIG.acessoChave);
  expect(mensagem).not.toContain(CONFIG.endpoint);
}

async function erroDoBoot(
  config: ConfigArmazenamentoMinio,
): Promise<Error | null> {
  return subirModulo(config).then(
    () => null,
    (erro: unknown) => erro as Error,
  );
}

describe('boot com MinIO', () => {
  it('bucket existente: o modulo sobe', async () => {
    await expect(subirModulo(CONFIG)).resolves.toBeUndefined();
  });

  it('bucket inexistente: o boot falha com mensagem sem credencial', async () => {
    const erro = await erroDoBoot({
      ...CONFIG,
      bucket: `inexistente-${randomUUID()}`,
    });
    expect(erro).toBeInstanceOf(Error);
    expect(erro?.message).toContain('MINIO_BUCKET');
    semCredencial(erro?.message ?? '');
  });

  it('endpoint invalido: o boot falha com mensagem fixa e sem credencial', async () => {
    const erro = await erroDoBoot({ ...CONFIG, endpoint: 'endereco invalido' });
    expect([
      'MINIO_ENDPOINT invalida: confira host e porta',
      'falha ao verificar o bucket do armazenamento (MINIO_BUCKET)',
    ]).toContain(erro?.message);
    semCredencial(erro?.message ?? '');
  });
});

describe('HTTP: candidato envia e analista le com PRAXIS_RH_ARMAZENAMENTO=minio', () => {
  let app: NestExpressApplication;
  let escritorio: string;
  let empresaId: string;
  let sAdm: { cookie: string; csrf: string };
  let sAna: { cookie: string; csrf: string };

  type Corpo = Record<string, unknown>;
  const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

  const binario = (
    res: NodeJS.ReadableStream,
    callback: (erro: Error | null, dados: Buffer) => void,
  ) => {
    const pedacos: Buffer[] = [];
    res.on('data', (pedaco: Buffer) => pedacos.push(pedaco));
    res.on('end', () => callback(null, Buffer.concat(pedacos)));
  };

  beforeAll(async () => {
    const modulos = new ModulosService(new AuditoriaService());
    escritorio = await fixtures.criarEscritorio(`MINIO-HTTP-${sufixo}`);
    ESCRITORIOS.push(escritorio);
    const admin = await fixtures.criarUsuario(escritorio, {
      nome: 'Adm',
      email: `minio-adm-${sufixo}@escritorio.com`,
      papel: 'ADMIN',
    });
    const analista = await fixtures.criarUsuario(escritorio, {
      nome: 'Ana',
      email: `minio-ana-${sufixo}@escritorio.com`,
    });
    for (const nome of ['PESSOAS', 'ADMISSAO'] as const) {
      await fixtures.tenant.run(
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
    app = await fixtures.criarApp();
    sAdm = await sessaoDe(admin.email);
    sAna = await sessaoDe(analista.email);
    empresaId = corpo(
      await escrever(sAdm, '/empresas', {
        nome: 'Empresa MinIO',
        cnpj: CNPJ,
      }).expect(201),
    ).id as string;
  });

  afterAll(async () => {
    await app?.close();
    await fixtures.prisma.$disconnect();
  });

  async function sessaoDe(email: string) {
    const res = await fixtures.login(app, email).expect(200);
    return { cookie: fixtures.cookiesSessao(res), csrf: fixtures.csrfDe(res) };
  }

  function escrever(
    s: { cookie: string; csrf: string },
    caminho: string,
    enviado: unknown,
  ) {
    return request(app.getHttpServer())
      .post(caminho)
      .set('Cookie', s.cookie)
      .set('Origin', fixtures.ORIGEM_TESTE)
      .set('x-csrf-token', s.csrf)
      .send(enviado as object);
  }

  async function novaAdmissao(): Promise<{ id: string; token: string }> {
    const pessoa = corpo(
      await escrever(sAna, '/pessoas', {
        nome: `Candidato ${randomUUID().slice(0, 6)}`,
      }).expect(201),
    );
    const criada = corpo(
      await escrever(sAna, '/admissoes', {
        empresaClienteId: empresaId,
        pessoaId: pessoa.id,
        cargo: 'Auxiliar administrativo',
        dataInicio: '2026-12-15',
      }).expect(201),
    );
    return { id: criada.id as string, token: criada.token as string };
  }

  async function enviarDadosEDocumento(token: string, conteudo: Buffer) {
    await request(app.getHttpServer())
      .put('/publico/admissao/dados')
      .set('x-link-token', token)
      .send(DADOS)
      .expect(200);
    return request(app.getHttpServer())
      .put('/publico/admissao/documentos/RG_CNH')
      .set('x-link-token', token)
      .attach('arquivo', conteudo, {
        filename: 'documento.pdf',
        contentType: 'application/pdf',
      })
      .expect(200);
  }

  async function docDe(admissaoId: string): Promise<{ id: string }> {
    const admissao = corpo(
      await request(app.getHttpServer())
        .get(`/admissoes/${admissaoId}`)
        .set('Cookie', sAna.cookie)
        .expect(200),
    );
    const documentos = admissao.documentos as { id: string; tipo: string }[];
    return documentos.find((d) => d.tipo === 'RG_CNH') as { id: string };
  }

  function lerArquivoDoAnalista(
    admissaoId: string,
    docId: string,
  ): Promise<Buffer> {
    return request(app.getHttpServer())
      .get(`/admissoes/${admissaoId}/documentos/${docId}/arquivo`)
      .set('Cookie', sAna.cookie)
      .buffer(true)
      .parse(binario)
      .expect(200)
      .then((r) => r.body as Buffer);
  }

  async function arquivoIdDo(docId: string): Promise<string | null> {
    const documento = await comoOwner(
      (tx) =>
        tx.documentoEnviado.findFirst({
          where: { id: docId, escritorioId: escritorio },
          select: { arquivoId: true },
        }),
      escritorio,
    );
    return documento?.arquivoId ?? null;
  }

  it('candidato envia PDF, analista le o mesmo PDF, e o objeto no bucket comeca com v1.', async () => {
    const adm = await novaAdmissao();
    await enviarDadosEDocumento(adm.token, PDF);
    const doc = await docDe(adm.id);
    const lido = await lerArquivoDoAnalista(adm.id, doc.id);
    expect(lido.equals(PDF)).toBe(true);
    const arquivoId = await arquivoIdDo(doc.id);
    expect(arquivoId).not.toBeNull();
    const linha = await linhaDoArquivo(escritorio, arquivoId as string);
    expect(linha?.local).toBe('MINIO');
    const bruto = await bytesDoObjeto(
      chaveDoObjeto(escritorio, arquivoId as string),
    );
    expect(bruto.subarray(0, 3).toString('utf8')).toBe('v1.');
    expect(bruto.includes(PDF)).toBe(false);
  });

  it('reenvio troca o arquivo e deixa o antigo como objeto orfao no bucket', async () => {
    const adm = await novaAdmissao();
    await enviarDadosEDocumento(adm.token, PDF);
    const doc = await docDe(adm.id);
    const antigo = await arquivoIdDo(doc.id);
    expect(antigo).not.toBeNull();
    await request(app.getHttpServer())
      .put('/publico/admissao/documentos/RG_CNH')
      .set('x-link-token', adm.token)
      .attach('arquivo', PDF_NOVO, {
        filename: 'documento.pdf',
        contentType: 'application/pdf',
      })
      .expect(200);
    const lido = await lerArquivoDoAnalista(adm.id, doc.id);
    expect(lido.equals(PDF_NOVO)).toBe(true);
    expect(await arquivoIdDo(doc.id)).not.toBe(antigo);
    expect(await linhaDoArquivo(escritorio, antigo as string)).toBeNull();
    expect(
      await existeObjeto(chaveDoObjeto(escritorio, antigo as string)),
    ).toBe(true);
  });
});
