import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { montarTxArquivo } from '../../test/fakes/tx-arquivo-falso';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { ArmazenamentoMinio, chaveDoObjeto } from './armazenamento-minio';
import type { RepositorioObjetos } from './repositorio-objetos';

// Chave de teste sem entrar na lista de segredos conhecidos (nao precisa de permissao de teste).
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const OUTRO = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const PDF = Buffer.from('%PDF-1.7 conteudo de teste do documento');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const VAZAMENTO = 'AKIA-credencial-vazada-10.0.0.5';

// Repositorio em memoria: guarda o que colocar recebe, e os jest.fn permitem espiar a ordem.
function montarObjetos() {
  const mapa = new Map<string, Buffer>();
  const colocar = jest.fn((chave: string, dados: Buffer) => {
    mapa.set(chave, dados);
    return Promise.resolve();
  });
  const obter = jest.fn((chave: string) =>
    Promise.resolve(mapa.get(chave) ?? null),
  );
  const remover = jest.fn((chave: string) => {
    mapa.delete(chave);
    return Promise.resolve();
  });
  const repositorio: RepositorioObjetos = {
    colocar,
    obter,
    remover,
    listar: () => Readable.from([]),
  };
  return { repositorio, mapa, colocar, obter, remover };
}

function montar() {
  const criptografia = new CriptografiaService();
  const objetos = montarObjetos();
  const tx = montarTxArquivo();
  const armazenamento = new ArmazenamentoMinio(
    criptografia,
    objetos.repositorio,
  );
  return { armazenamento, criptografia, ...objetos, ...tx };
}

function mensagemDe(promessa: Promise<unknown>): Promise<string> {
  return promessa.then(
    () => '',
    (e: Error) => e.message,
  );
}

describe('ArmazenamentoMinio', () => {
  const original = process.env.PRAXIS_RH_MASTER_KEY;
  beforeAll(() => {
    process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
    else process.env.PRAXIS_RH_MASTER_KEY = original;
  });

  it('grava e lê de volta bytes idênticos (0 byte, PDF e 5 MB)', async () => {
    const { armazenamento, tx } = montar();
    const cinco = Buffer.alloc(5 * 1024 * 1024, 0xab);
    for (const dados of [Buffer.alloc(0), PDF, cinco]) {
      const id = await armazenamento.gravar(tx, ESC, dados);
      const lido = await armazenamento.ler(tx, ESC, id);
      expect(lido).not.toBeNull();
      expect(Buffer.compare(lido as Buffer, dados)).toBe(0);
    }
  });

  it('o objeto guardado é o texto v1 cifrado, sem texto original nem magic number', async () => {
    const { armazenamento, tx, mapa } = montar();
    for (const dados of [PDF, PNG, JPG]) {
      const id = await armazenamento.gravar(tx, ESC, dados);
      const guardado = mapa.get(chaveDoObjeto(ESC, id)) as Buffer;
      expect(guardado.toString('utf8').startsWith('v1.k1.')).toBe(true);
      expect(guardado.includes(dados)).toBe(false);
      expect(guardado.subarray(0, dados.length).equals(dados)).toBe(false);
    }
  });

  it('gravar cria a linha com local MINIO e sem conteudoCifrado', async () => {
    const { armazenamento, tx, create, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    expect(create).toHaveBeenCalledWith({
      data: { id, escritorioId: ESC, local: 'MINIO' },
    });
    expect(linhas[0].conteudoCifrado).toBeNull();
  });

  it('chave do objeto é <escritorioId>/<arquivoId>', async () => {
    const { armazenamento, tx, colocar, linhas } = montar();
    await armazenamento.gravar(tx, ESC, PDF);
    expect(colocar.mock.calls[0][0]).toBe(`${ESC}/${linhas[0].id}`);
  });

  it('ordem: cifrar, enviar o objeto e só então inserir a linha', async () => {
    const { armazenamento, tx, criptografia, colocar, create } = montar();
    const cifrar = jest.spyOn(criptografia, 'cifrarBytes');
    await armazenamento.gravar(tx, ESC, PDF);
    expect(cifrar.mock.invocationCallOrder[0]).toBeLessThan(
      colocar.mock.invocationCallOrder[0],
    );
    expect(colocar.mock.invocationCallOrder[0]).toBeLessThan(
      create.mock.invocationCallOrder[0],
    );
  });

  it('AAD exato: aadDe(Arquivo, conteudoCifrado, id, escritorioId)', async () => {
    const { armazenamento, tx, criptografia, linhas } = montar();
    const spy = jest.spyOn(criptografia, 'cifrarBytes');
    const id = await armazenamento.gravar(tx, ESC, PDF);
    expect(linhas[0].id).toBe(id);
    expect(spy).toHaveBeenCalledWith(
      ESC,
      PDF,
      aadDe('Arquivo', 'conteudoCifrado', id, ESC),
    );
  });

  it('colocar falhando não cria linha e devolve erro fixo sem credencial', async () => {
    const { armazenamento, tx, create, colocar } = montar();
    colocar.mockRejectedValueOnce(new Error(VAZAMENTO));
    const msg = await mensagemDe(armazenamento.gravar(tx, ESC, PDF));
    expect(msg).toBe('falha ao gravar documento no armazenamento');
    expect(msg).not.toContain(VAZAMENTO);
    expect(create).not.toHaveBeenCalled();
  });

  it('falha ao ler o objeto devolve erro fixo sem credencial', async () => {
    const { armazenamento, tx, obter } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    obter.mockRejectedValueOnce(new Error(VAZAMENTO));
    const msg = await mensagemDe(armazenamento.ler(tx, ESC, id));
    expect(msg).toBe('falha ao ler documento no armazenamento');
    expect(msg).not.toContain(VAZAMENTO);
  });

  it('ler id de outro escritório devolve null sem chamar obter', async () => {
    const { armazenamento, tx, obter } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    obter.mockClear();
    await expect(armazenamento.ler(tx, OUTRO, id)).resolves.toBeNull();
    expect(obter).not.toHaveBeenCalled();
  });

  it('ler id inexistente devolve null sem chamar obter', async () => {
    const { armazenamento, tx, obter } = montar();
    await expect(armazenamento.ler(tx, ESC, randomUUID())).resolves.toBeNull();
    expect(obter).not.toHaveBeenCalled();
  });

  it('ler filtra por id e escritorioId no WHERE', async () => {
    const { armazenamento, tx, findFirst } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await armazenamento.ler(tx, ESC, id);
    expect(findFirst).toHaveBeenLastCalledWith({
      where: { id, escritorioId: ESC },
    });
  });

  it('linha com objeto ausente lança erro explícito, nunca null', async () => {
    const { armazenamento, tx, mapa } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    mapa.clear();
    await expect(armazenamento.ler(tx, ESC, id)).rejects.toThrow(
      'objeto do documento nao encontrado no armazenamento',
    );
  });

  it('linha com local POSTGRES lança erro fixo e não busca objeto', async () => {
    const { armazenamento, tx, linhas, obter } = montar();
    const id = randomUUID();
    linhas.push({
      id,
      escritorioId: ESC,
      conteudoCifrado: Buffer.from('v1.k1.x'),
      local: 'POSTGRES',
      criadoEm: new Date(),
    });
    await expect(armazenamento.ler(tx, ESC, id)).rejects.toThrow(
      /fora do MinIO/,
    );
    expect(obter).not.toHaveBeenCalled();
  });

  it('linha MINIO com conteudo cifrado preenchido lança erro fixo e não busca objeto', async () => {
    const { armazenamento, tx, linhas, obter } = montar();
    const id = randomUUID();
    linhas.push({
      id,
      escritorioId: ESC,
      conteudoCifrado: Buffer.from('v1.k1.x'),
      local: 'MINIO',
      criadoEm: new Date(),
    });
    await expect(armazenamento.ler(tx, ESC, id)).rejects.toThrow(
      /fora do MinIO/,
    );
    expect(obter).not.toHaveBeenCalled();
  });

  it('objeto copiado para outro id do mesmo escritório não decifra', async () => {
    const { armazenamento, tx, mapa, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    const copia = randomUUID();
    mapa.set(
      chaveDoObjeto(ESC, copia),
      mapa.get(chaveDoObjeto(ESC, id)) as Buffer,
    );
    linhas.push({
      id: copia,
      escritorioId: ESC,
      conteudoCifrado: null,
      local: 'MINIO',
      criadoEm: new Date(),
    });
    await expect(armazenamento.ler(tx, ESC, copia)).rejects.toThrow(
      'falha ao decifrar',
    );
  });

  it('objeto copiado para a chave de outro escritório não decifra', async () => {
    const { armazenamento, tx, mapa, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    mapa.set(
      chaveDoObjeto(OUTRO, id),
      mapa.get(chaveDoObjeto(ESC, id)) as Buffer,
    );
    linhas.push({
      id,
      escritorioId: OUTRO,
      conteudoCifrado: null,
      local: 'MINIO',
      criadoEm: new Date(),
    });
    await expect(armazenamento.ler(tx, OUTRO, id)).rejects.toThrow(
      'falha ao decifrar',
    );
  });

  it('apagar remove só a linha e nunca chama remover no repositório', async () => {
    const { armazenamento, tx, remover, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await expect(armazenamento.apagar(tx, ESC, id)).resolves.toBe(true);
    expect(linhas).toHaveLength(0);
    expect(remover).not.toHaveBeenCalled();
  });

  it('apagar devolve false para outro escritório e para id inexistente', async () => {
    const { armazenamento, tx, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await expect(armazenamento.apagar(tx, OUTRO, id)).resolves.toBe(false);
    await expect(armazenamento.apagar(tx, ESC, randomUUID())).resolves.toBe(
      false,
    );
    expect(linhas).toHaveLength(1);
  });
});
