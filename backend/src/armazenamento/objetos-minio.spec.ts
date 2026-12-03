import { Readable } from 'node:stream';
import type { ConfigArmazenamentoMinio } from './config-armazenamento';
import { ClienteMinio, criarObjetosMinio, ObjetosMinio } from './objetos-minio';

const BUCKET = 'praxis-documentos';
const CHAVE =
  '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const DADOS = Buffer.from('bytes cifrados de teste');
const VAZAMENTO = 'AKIA-credencial-vazada-10.0.0.5';

function montarCliente() {
  const mocks = {
    putObject: jest.fn().mockResolvedValue({ etag: 'x' }),
    getObject: jest.fn().mockResolvedValue(Readable.from([DADOS])),
    removeObject: jest.fn().mockResolvedValue(undefined),
    listObjectsV2: jest.fn().mockReturnValue(Readable.from([])),
    bucketExists: jest.fn().mockResolvedValue(true),
  };
  const cliente: ClienteMinio = mocks;
  return { cliente, mocks };
}

async function coletar<T>(itens: AsyncIterable<T>): Promise<T[]> {
  const lista: T[] = [];
  for await (const item of itens) {
    lista.push(item);
  }
  return lista;
}

function mensagemDe(promessa: Promise<unknown>): Promise<string> {
  return promessa.then(
    () => '',
    (e: Error) => e.message,
  );
}

function erroComCodigo(codigo: string): Error {
  return Object.assign(new Error('nao encontrado'), { code: codigo });
}

describe('ObjetosMinio', () => {
  describe('colocar', () => {
    it('envia os bytes ao bucket sob a chave', async () => {
      const { cliente, mocks } = montarCliente();
      await new ObjetosMinio(cliente, BUCKET).colocar(CHAVE, DADOS);
      expect(mocks.putObject).toHaveBeenCalledWith(BUCKET, CHAVE, DADOS);
    });

    it('falha do cliente vira erro generico sem credencial nem endpoint', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.putObject.mockRejectedValue(new Error(VAZAMENTO));
      const msg = await mensagemDe(
        new ObjetosMinio(cliente, BUCKET).colocar(CHAVE, DADOS),
      );
      expect(msg).toMatch(/gravar/);
      expect(msg).not.toContain(VAZAMENTO);
    });
  });

  describe('obter', () => {
    it('devolve os bytes do objeto', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.getObject.mockResolvedValue(
        Readable.from([Buffer.from('ab'), Buffer.from('cd')]),
      );
      const dados = await new ObjetosMinio(cliente, BUCKET).obter(CHAVE);
      expect(mocks.getObject).toHaveBeenCalledWith(BUCKET, CHAVE);
      expect(dados?.toString()).toBe('abcd');
    });

    it('NoSuchKey devolve null', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.getObject.mockRejectedValue(erroComCodigo('NoSuchKey'));
      await expect(
        new ObjetosMinio(cliente, BUCKET).obter(CHAVE),
      ).resolves.toBeNull();
    });

    it('outra falha vira erro generico sem credencial nem endpoint', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.getObject.mockRejectedValue(new Error(VAZAMENTO));
      const msg = await mensagemDe(
        new ObjetosMinio(cliente, BUCKET).obter(CHAVE),
      );
      expect(msg).toMatch(/ler/);
      expect(msg).not.toContain(VAZAMENTO);
    });
  });

  describe('codigos de nao encontrado', () => {
    it.each(['NoSuchKey', 'NotFound'])('%s devolve null', async (codigo) => {
      const { cliente, mocks } = montarCliente();
      mocks.getObject.mockRejectedValue(erroComCodigo(codigo));
      await expect(
        new ObjetosMinio(cliente, BUCKET).obter(CHAVE),
      ).resolves.toBeNull();
    });

    it('outro codigo de erro vira erro fixo, sem o codigo nem a credencial', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.getObject.mockRejectedValue(erroComCodigo('AccessDenied'));
      const msg = await mensagemDe(
        new ObjetosMinio(cliente, BUCKET).obter(CHAVE),
      );
      expect(msg).toBe('falha ao ler objeto no armazenamento');
    });
  });

  describe('remover', () => {
    it('remove o objeto do bucket', async () => {
      const { cliente, mocks } = montarCliente();
      await new ObjetosMinio(cliente, BUCKET).remover(CHAVE);
      expect(mocks.removeObject).toHaveBeenCalledWith(BUCKET, CHAVE);
    });
  });

  describe('listar', () => {
    it('itera os objetos recursivamente sob o prefixo', async () => {
      const { cliente, mocks } = montarCliente();
      const data = new Date('2026-12-01T10:00:00Z');
      mocks.listObjectsV2.mockReturnValue(
        Readable.from([
          { name: 'esc/a', lastModified: data },
          { name: 'esc/b', lastModified: data },
        ]),
      );
      const itens = await coletar(
        new ObjetosMinio(cliente, BUCKET).listar('esc/'),
      );
      expect(mocks.listObjectsV2).toHaveBeenCalledWith(BUCKET, 'esc/', true);
      expect(itens).toEqual([
        { chave: 'esc/a', modificadoEm: data },
        { chave: 'esc/b', modificadoEm: data },
      ]);
    });

    it('sem prefixo lista o bucket inteiro', async () => {
      const { cliente, mocks } = montarCliente();
      await coletar(new ObjetosMinio(cliente, BUCKET).listar());
      expect(mocks.listObjectsV2).toHaveBeenCalledWith(BUCKET, '', true);
    });
  });

  describe('onModuleInit', () => {
    it('bucket existente: sobe sem erro', async () => {
      const { cliente, mocks } = montarCliente();
      await expect(
        new ObjetosMinio(cliente, BUCKET).onModuleInit(),
      ).resolves.toBeUndefined();
      expect(mocks.bucketExists).toHaveBeenCalledWith(BUCKET);
    });

    it('bucket inexistente lanca citando so o nome da variavel', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.bucketExists.mockResolvedValue(false);
      const msg = await mensagemDe(
        new ObjetosMinio(cliente, BUCKET).onModuleInit(),
      );
      expect(msg).toContain('MINIO_BUCKET');
      expect(msg).not.toContain(BUCKET);
    });

    it('falha ao checar o bucket lanca erro generico sem credencial', async () => {
      const { cliente, mocks } = montarCliente();
      mocks.bucketExists.mockRejectedValue(new Error(VAZAMENTO));
      const msg = await mensagemDe(
        new ObjetosMinio(cliente, BUCKET).onModuleInit(),
      );
      expect(msg).toContain('MINIO_BUCKET');
      expect(msg).not.toContain(VAZAMENTO);
    });
  });
});

function configCom(endpoint: string): ConfigArmazenamentoMinio {
  return {
    modo: 'minio',
    endpoint,
    porta: 9000,
    acessoChave: 'acesso-de-teste',
    segredoChave: 'segredo-de-teste',
    bucket: BUCKET,
    ssl: false,
  };
}

function capturarErro(fn: () => unknown): Error {
  try {
    fn();
  } catch (e) {
    return e as Error;
  }
  throw new Error('esperava erro e nao houve');
}

describe('criarObjetosMinio', () => {
  it.each([
    ['com usuario e senha na URL', 'http://usuario:segredo@host'],
    ['com caractere invalido', 'a_b.local/caminho'],
  ])(
    'endpoint invalido %s lanca mensagem fixa sem o valor',
    (_nome, endpoint) => {
      const erro = capturarErro(() => criarObjetosMinio(configCom(endpoint)));
      expect(erro.message).toBe(
        'MINIO_ENDPOINT invalida: confira host e porta',
      );
      expect(erro.message).not.toContain('usuario');
      expect(erro.message).not.toContain('segredo');
      expect(erro.message).not.toContain(endpoint);
      expect((erro as Error & { cause?: unknown }).cause).toBeUndefined();
    },
  );

  it('endpoint valido devolve o adaptador sem conectar', () => {
    expect(criarObjetosMinio(configCom('minio.interno'))).toBeInstanceOf(
      ObjetosMinio,
    );
  });
});
