import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { ArmazenamentoPostgres } from '../src/armazenamento/armazenamento-postgres';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';

// Chave de teste (nao e segredo): o .env local nao traz PRAXIS_RH_MASTER_KEY.
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';

const app = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
const tenant = new TenantPrismaService(app as unknown as PrismaService);
let armazenamento: ArmazenamentoPostgres;

const A = randomUUID();
const B = randomUUID();
const PDF = Buffer.from('%PDF-1.7 documento de teste com acento: José');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);

let original: string | undefined;

beforeAll(async () => {
  original = process.env.PRAXIS_RH_MASTER_KEY;
  process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  armazenamento = new ArmazenamentoPostgres(new CriptografiaService());
  await tenant.run(A, (tx) =>
    tx.escritorio.create({ data: { id: A, nome: `ARM-A-${A.slice(0, 8)}` } }),
  );
  await tenant.run(B, (tx) =>
    tx.escritorio.create({ data: { id: B, nome: `ARM-B-${B.slice(0, 8)}` } }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await app.$disconnect();
  if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
  else process.env.PRAXIS_RH_MASTER_KEY = original;
});

// Coluna crua da linha, lida sob o contexto do proprio escritorio.
async function colunaCrua(escritorioId: string, id: string): Promise<Buffer> {
  const [l] = await tenant.run(
    escritorioId,
    (tx) =>
      tx.$queryRaw<{ conteudoCifrado: Buffer }[]>`
      SELECT "conteudoCifrado" FROM "Arquivo" WHERE id = ${id}`,
  );
  return Buffer.from(l.conteudoCifrado);
}

describe('ArmazenamentoPostgres no banco real', () => {
  it('grava e lê de volta bytes idênticos (0 byte e 5 MB)', async () => {
    const cinco = Buffer.alloc(5 * 1024 * 1024);
    for (let i = 0; i < cinco.length; i++) cinco[i] = (i * 31 + 7) & 0xff;
    for (const dados of [Buffer.alloc(0), cinco]) {
      const id = await tenant.run(
        A,
        (tx) => armazenamento.gravar(tx, A, dados),
        {
          timeoutMs: 20000,
        },
      );
      const lido = await tenant.run(A, (tx) => armazenamento.ler(tx, A, id), {
        timeoutMs: 20000,
      });
      expect(lido).not.toBeNull();
      expect(Buffer.compare(lido as Buffer, dados)).toBe(0);
    }
  });

  it('o que está na coluna não contém o texto original nem magic number de PDF, PNG ou JPG', async () => {
    for (const dados of [PDF, PNG, JPG]) {
      const id = await tenant.run(A, (tx) =>
        armazenamento.gravar(tx, A, dados),
      );
      const crua = await colunaCrua(A, id);
      expect(crua.toString('utf8').startsWith('v1.k1.')).toBe(true);
      expect(crua.includes(dados)).toBe(false);
      expect(crua.subarray(0, 4).equals(dados.subarray(0, 4))).toBe(false);
    }
  });

  it('ler id de outro escritório devolve null, não lança', async () => {
    const id = await tenant.run(A, (tx) => armazenamento.gravar(tx, A, PDF));
    await expect(
      tenant.run(B, (tx) => armazenamento.ler(tx, B, id)),
    ).resolves.toBeNull();
  });

  it('ler id inexistente devolve null', async () => {
    await expect(
      tenant.run(A, (tx) => armazenamento.ler(tx, A, randomUUID())),
    ).resolves.toBeNull();
  });

  it('id malicioso ou mal formado vira parâmetro, não SQL: devolve null e a tabela segue de pé', async () => {
    for (const id of ["' OR '1'='1", 'x\'; DROP TABLE "Arquivo"; --', '']) {
      await expect(
        tenant.run(A, (tx) => armazenamento.ler(tx, A, id)),
      ).resolves.toBeNull();
      await expect(
        tenant.run(A, (tx) => armazenamento.apagar(tx, A, id)),
      ).resolves.toBe(false);
    }
    const id = await tenant.run(A, (tx) => armazenamento.gravar(tx, A, PDF));
    await expect(
      tenant.run(A, (tx) => armazenamento.ler(tx, A, id)),
    ).resolves.not.toBeNull();
  });

  it('copiar o conteudoCifrado para outro id faz ler falhar', async () => {
    const id = await tenant.run(A, (tx) => armazenamento.gravar(tx, A, PDF));
    const crua = await colunaCrua(A, id);
    const copia = randomUUID();
    await tenant.run(A, (tx) =>
      tx.arquivo.create({
        data: {
          id: copia,
          escritorioId: A,
          conteudoCifrado: new Uint8Array(crua),
        },
      }),
    );
    await expect(
      tenant.run(A, (tx) => armazenamento.ler(tx, A, copia)),
    ).rejects.toThrow('falha ao decifrar');
  });

  it('apagar remove e uma segunda leitura devolve null', async () => {
    const id = await tenant.run(A, (tx) => armazenamento.gravar(tx, A, PDF));
    await expect(
      tenant.run(A, (tx) => armazenamento.apagar(tx, A, id)),
    ).resolves.toBe(true);
    await expect(
      tenant.run(A, (tx) => armazenamento.ler(tx, A, id)),
    ).resolves.toBeNull();
  });

  it('apagar devolve false para id de outro escritório e a linha continua', async () => {
    const id = await tenant.run(A, (tx) => armazenamento.gravar(tx, A, PDF));
    await expect(
      tenant.run(B, (tx) => armazenamento.apagar(tx, B, id)),
    ).resolves.toBe(false);
    await expect(
      tenant.run(A, (tx) => armazenamento.ler(tx, A, id)),
    ).resolves.not.toBeNull();
  });
});

// Insert como dono (passa pelo FORCE RLS: contexto do escritorio). Migration 20261203200000.
function inserirArquivo(
  escritorioId: string,
  dados: { local?: string; conteudoCifrado: Buffer | null },
) {
  return comoOwner(
    (tx) => tx.arquivo.create({ data: { escritorioId, ...dados } }),
    escritorioId,
  );
}

describe('coluna local e conteudo opcional em Arquivo', () => {
  it('sem local informado, a linha nasce POSTGRES', async () => {
    const linha = await inserirArquivo(A, { conteudoCifrado: PDF });
    expect(linha.local).toBe('POSTGRES');
  });

  it('local MINIO sem conteudo cifrado e aceito', async () => {
    const linha = await inserirArquivo(A, {
      local: 'MINIO',
      conteudoCifrado: null,
    });
    expect(linha).toMatchObject({ local: 'MINIO', conteudoCifrado: null });
  });

  it('local MINIO com conteudo cifrado viola o CHECK de coerencia', async () => {
    await expect(
      inserirArquivo(A, { local: 'MINIO', conteudoCifrado: PDF }),
    ).rejects.toThrow(/Arquivo_conteudo_local_check/);
  });

  it('local POSTGRES sem conteudo cifrado viola o CHECK de coerencia', async () => {
    await expect(
      inserirArquivo(A, { local: 'POSTGRES', conteudoCifrado: null }),
    ).rejects.toThrow(/Arquivo_conteudo_local_check/);
  });

  // Postgres pode reportar qualquer um dos dois CHECKs: o valor OUTRO quebra os dois.
  it('local fora de POSTGRES e MINIO viola um dos CHECKs', async () => {
    await expect(
      inserirArquivo(A, { local: 'OUTRO', conteudoCifrado: null }),
    ).rejects.toThrow(/Arquivo_(conteudo_)?local_check/);
  });
});
