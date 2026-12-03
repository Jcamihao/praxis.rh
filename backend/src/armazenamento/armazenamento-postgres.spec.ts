import { randomUUID } from 'node:crypto';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { ArmazenamentoPostgres } from './armazenamento-postgres';

// Chave de teste sem entrar na lista de segredos conhecidos (nao precisa de permissao de teste).
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const OUTRO = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const PDF = Buffer.from('%PDF-1.7 conteudo de teste do documento');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

type Linha = {
  id: string;
  escritorioId: string;
  conteudoCifrado: Buffer | null;
  local: string;
  criadoEm: Date;
};

// tx falso com tabela em memoria. findFirst e deleteMany HONRAM o where exatamente como recebido:
// se o codigo deixar escritorioId de fora, a linha de outro escritorio aparece e o teste cai.
function montarTx() {
  const linhas: Linha[] = [];
  const create = jest.fn(({ data }: { data: Omit<Linha, 'criadoEm'> }) => {
    const linha = { ...data, criadoEm: new Date() };
    linhas.push(linha);
    return Promise.resolve(linha);
  });
  const findFirst = jest.fn(
    ({ where }: { where: { id: string; escritorioId: string } }) =>
      Promise.resolve(
        linhas.find(
          (l) => l.id === where.id && l.escritorioId === where.escritorioId,
        ) ?? null,
      ),
  );
  const deleteMany = jest.fn(
    ({ where }: { where: { id: string; escritorioId: string } }) => {
      const antes = linhas.length;
      for (let i = linhas.length - 1; i >= 0; i--) {
        const l = linhas[i];
        if (l.id === where.id && l.escritorioId === where.escritorioId) {
          linhas.splice(i, 1);
        }
      }
      return Promise.resolve({ count: antes - linhas.length });
    },
  );
  const tx = { arquivo: { create, findFirst, deleteMany } };
  return { tx: tx as never, linhas, create, findFirst, deleteMany };
}

function montar() {
  const criptografia = new CriptografiaService();
  const armazenamento = new ArmazenamentoPostgres(criptografia);
  return { criptografia, armazenamento, ...montarTx() };
}

describe('ArmazenamentoPostgres', () => {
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

  it('gravar devolve um UUID gerado pelo app', async () => {
    const { armazenamento, tx } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  // M1: gravar sem cifrar. A coluna nao pode conter o texto nem o magic number.
  it('o que vai para a coluna é o texto v1 cifrado, sem texto original nem magic number', async () => {
    const { armazenamento, tx, create } = montar();
    for (const dados of [PDF, PNG, JPG]) {
      await armazenamento.gravar(tx, ESC, dados);
      const { data } = create.mock.lastCall![0] as {
        data: { conteudoCifrado: Buffer };
      };
      const coluna = data.conteudoCifrado;
      expect(coluna.toString('utf8').startsWith('v1.k1.')).toBe(true);
      expect(coluna.includes(dados)).toBe(false);
      expect(coluna.subarray(0, dados.length).equals(dados)).toBe(false);
    }
  });

  // M2 (id fora do AAD), M3 (escritorioId fora do AAD) e M10 (id gerado depois de cifrar):
  // o valor so decifra com o AAD canonico aadDe('Arquivo','conteudoCifrado',id,escritorioId).
  it('AAD exato: decifra com o id gravado e o escritorio; falha sem qualquer um dos dois', async () => {
    const { armazenamento, tx, criptografia, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    const valor = (linhas[0].conteudoCifrado as Buffer).toString('utf8');
    const canonico = aadDe('Arquivo', 'conteudoCifrado', id, ESC);
    expect(criptografia.decifrarBytes(ESC, valor, canonico).equals(PDF)).toBe(
      true,
    );
    // Sem escritorioId no AAD (M3) o canonico nao decifra.
    expect(() =>
      criptografia.decifrarBytes(
        ESC,
        valor,
        aadDe('Arquivo', 'conteudoCifrado', id),
      ),
    ).toThrow('falha ao decifrar');
    // Com outro id no AAD (M2 e M10) o canonico nao decifra.
    expect(() =>
      criptografia.decifrarBytes(
        ESC,
        valor,
        aadDe('Arquivo', 'conteudoCifrado', randomUUID(), ESC),
      ),
    ).toThrow('falha ao decifrar');
  });

  it('AAD passado ao cifrador é aadDe(Arquivo, conteudoCifrado, id, escritorioId)', async () => {
    const { armazenamento, tx, criptografia } = montar();
    const spy = jest.spyOn(criptografia, 'cifrarBytes');
    const id = await armazenamento.gravar(tx, ESC, PDF);
    expect(spy).toHaveBeenCalledWith(
      ESC,
      PDF,
      aadDe('Arquivo', 'conteudoCifrado', id, ESC),
    );
  });

  it('ler id de outro escritório devolve null, não lança', async () => {
    const { armazenamento, tx } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await expect(armazenamento.ler(tx, OUTRO, id)).resolves.toBeNull();
  });

  it('ler id inexistente devolve null', async () => {
    const { armazenamento, tx } = montar();
    await expect(armazenamento.ler(tx, ESC, randomUUID())).resolves.toBeNull();
  });

  // M4: ler sem escritorioId no WHERE. O fake devolveria a linha do outro escritorio.
  it('ler filtra por id e escritorioId no WHERE (defesa além do RLS)', async () => {
    const { armazenamento, tx, findFirst } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await armazenamento.ler(tx, ESC, id);
    expect(findFirst).toHaveBeenLastCalledWith({
      where: { id, escritorioId: ESC },
    });
  });

  // M2 no unit: copia o valor cifrado para outro id no mesmo escritorio.
  it('copiar o conteudoCifrado para outro id faz ler falhar', async () => {
    const { armazenamento, tx, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    const outroId = randomUUID();
    linhas.push({
      id: outroId,
      escritorioId: ESC,
      conteudoCifrado: Buffer.from(linhas[0].conteudoCifrado as Buffer),
      local: 'POSTGRES',
      criadoEm: new Date(),
    });
    expect(id).not.toBe(outroId);
    await expect(armazenamento.ler(tx, ESC, outroId)).rejects.toThrow(
      'falha ao decifrar',
    );
  });

  it('apagar remove e a segunda leitura devolve null', async () => {
    const { armazenamento, tx } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await expect(armazenamento.apagar(tx, ESC, id)).resolves.toBe(true);
    await expect(armazenamento.ler(tx, ESC, id)).resolves.toBeNull();
  });

  // M11: apagar devolve sempre true.
  it('apagar devolve false para id inexistente', async () => {
    const { armazenamento, tx } = montar();
    await expect(armazenamento.apagar(tx, ESC, randomUUID())).resolves.toBe(
      false,
    );
  });

  // M5: apagar sem escritorioId no WHERE. O fake apagaria a linha do outro escritorio.
  it('apagar devolve false para id de outro escritório e não apaga a linha', async () => {
    const { armazenamento, tx, deleteMany, linhas } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    await expect(armazenamento.apagar(tx, OUTRO, id)).resolves.toBe(false);
    expect(linhas).toHaveLength(1);
    expect(deleteMany).toHaveBeenLastCalledWith({
      where: { id, escritorioId: OUTRO },
    });
  });

  // M6: INSERT com escritorioId errado.
  it('INSERT leva o escritorioId informado e o id gerado', async () => {
    const { armazenamento, tx, create } = montar();
    const id = await armazenamento.gravar(tx, ESC, PDF);
    const { data } = create.mock.lastCall![0] as {
      data: { id: string; escritorioId: string; conteudoCifrado: unknown };
    };
    expect(data.id).toBe(id);
    expect(data.escritorioId).toBe(ESC);
    expect(data.conteudoCifrado).toBeInstanceOf(Buffer);
  });

  it('gravar marca a linha com local POSTGRES e conteudo cifrado', async () => {
    const { armazenamento, tx, create } = montar();
    await armazenamento.gravar(tx, ESC, PDF);
    const { data } = create.mock.lastCall![0] as {
      data: { local: string; conteudoCifrado: Buffer | null };
    };
    expect(data.local).toBe('POSTGRES');
    expect(data.conteudoCifrado).toBeInstanceOf(Buffer);
  });

  it('ler de linha com local MINIO lança erro fixo e nem tenta decifrar', async () => {
    const { armazenamento, tx, criptografia, linhas } = montar();
    const decifrar = jest.spyOn(criptografia, 'decifrarBytes');
    const id = randomUUID();
    linhas.push({
      id,
      escritorioId: ESC,
      conteudoCifrado: null,
      local: 'MINIO',
      criadoEm: new Date(),
    });
    await expect(armazenamento.ler(tx, ESC, id)).rejects.toThrow(
      /fora do Postgres/,
    );
    expect(decifrar).not.toHaveBeenCalled();
  });
});
