import { lerConfigArmazenamento } from './config-armazenamento';

const MINIO = {
  MINIO_ENDPOINT: 'minio.interno',
  MINIO_PORT: '9000',
  MINIO_ACCESS_KEY: 'acesso-de-teste',
  MINIO_SECRET_KEY: 'segredo-de-teste',
  MINIO_BUCKET: 'praxis-documentos',
  MINIO_USE_SSL: 'false',
};
const COM_MINIO = { PRAXIS_RH_ARMAZENAMENTO: 'minio', ...MINIO };
const NOMES_MINIO = Object.keys(MINIO);

function erroDe(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  return '';
}

describe('lerConfigArmazenamento', () => {
  it('sem PRAXIS_RH_ARMAZENAMENTO o modo e postgres', () => {
    expect(lerConfigArmazenamento({})).toEqual({ modo: 'postgres' });
  });

  it('valor vazio conta como ausente', () => {
    expect(lerConfigArmazenamento({ PRAXIS_RH_ARMAZENAMENTO: '' })).toEqual({
      modo: 'postgres',
    });
  });

  it('modo postgres ignora as variaveis do MinIO', () => {
    expect(
      lerConfigArmazenamento({
        PRAXIS_RH_ARMAZENAMENTO: 'postgres',
        ...MINIO,
      }),
    ).toEqual({ modo: 'postgres' });
  });

  it('modo minio monta a configuracao com porta numerica e ssl booleano', () => {
    expect(lerConfigArmazenamento(COM_MINIO)).toEqual({
      modo: 'minio',
      endpoint: 'minio.interno',
      porta: 9000,
      acessoChave: 'acesso-de-teste',
      segredoChave: 'segredo-de-teste',
      bucket: 'praxis-documentos',
      ssl: false,
    });
  });

  it('MINIO_USE_SSL=true vira ssl true', () => {
    expect(
      lerConfigArmazenamento({ ...COM_MINIO, MINIO_USE_SSL: 'true' }),
    ).toMatchObject({ ssl: true });
  });

  it.each(['s3', 'MINIO', 'Postgres'])(
    'modo %s desconhecido lanca citando so o nome da variavel',
    (valor) => {
      const msg = erroDe(() =>
        lerConfigArmazenamento({ PRAXIS_RH_ARMAZENAMENTO: valor }),
      );
      expect(msg).toMatch(/PRAXIS_RH_ARMAZENAMENTO/);
      expect(msg).not.toContain(valor);
    },
  );

  it.each(NOMES_MINIO)(
    'modo minio sem %s lanca citando so o nome da variavel',
    (nome) => {
      const env: Record<string, string> = { ...COM_MINIO };
      delete env[nome];
      const msg = erroDe(() => lerConfigArmazenamento(env));
      expect(msg).toContain(nome);
      expect(msg).not.toContain('segredo-de-teste');
      expect(msg).not.toContain('acesso-de-teste');
    },
  );

  it('variavel MinIO vazia conta como ausente', () => {
    expect(() =>
      lerConfigArmazenamento({ ...COM_MINIO, MINIO_BUCKET: '' }),
    ).toThrow(/MINIO_BUCKET/);
  });

  it.each(['0', '65536', 'abc', '9000.5', '-1'])(
    'MINIO_PORT %s invalida lanca citando so o nome',
    (valor) => {
      const msg = erroDe(() =>
        lerConfigArmazenamento({ ...COM_MINIO, MINIO_PORT: valor }),
      );
      expect(msg).toMatch(/MINIO_PORT/);
      expect(msg).not.toContain(valor);
    },
  );

  it.each(['yes', '1', 'TRUE', ''])(
    'MINIO_USE_SSL %s invalido lanca citando so o nome',
    (valor) => {
      expect(() =>
        lerConfigArmazenamento({ ...COM_MINIO, MINIO_USE_SSL: valor }),
      ).toThrow(/MINIO_USE_SSL/);
    },
  );

  it('a mensagem nunca ecoa valor de nenhuma variavel', () => {
    const msg = erroDe(() =>
      lerConfigArmazenamento({
        ...COM_MINIO,
        MINIO_PORT: 'porta-invalida-123',
        MINIO_SECRET_KEY: 'segredo-que-nao-pode-vazar',
      }),
    );
    expect(msg).toMatch(/MINIO_PORT/);
    expect(msg).not.toContain('porta-invalida-123');
    expect(msg).not.toContain('segredo-que-nao-pode-vazar');
  });
});
