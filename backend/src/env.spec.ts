import { validarEnv } from './env';
import { origensPermitidas, validarOrigens } from './comum/origens';

const BASE = {
  DATABASE_URL: 'postgresql://x:y@h/db',
  PRAXIS_RH_ORIGENS: 'https://app.exemplo.com',
};

describe('validarEnv', () => {
  it('sem DATABASE_URL lanca citando o nome da variavel', () => {
    expect(() =>
      validarEnv({ PRAXIS_RH_ORIGENS: BASE.PRAXIS_RH_ORIGENS }),
    ).toThrow(/DATABASE_URL/);
    expect(() => validarEnv({ ...BASE, DATABASE_URL: '' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('a mensagem nao ecoa valor de nenhuma variavel', () => {
    const segredo = 'valor-secreto-que-nao-pode-vazar-123';
    let msg = '';
    try {
      validarEnv({ PRAXIS_RH_JWT_SECRET: segredo });
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toMatch(/DATABASE_URL/);
    expect(msg).not.toContain(segredo);
  });

  it('com DATABASE_URL e origens validas, nao lanca', () => {
    expect(() => validarEnv(BASE)).not.toThrow();
  });

  it('PRAXIS_RH_ORIGENS ausente ou vazia: lanca citando so o nome', () => {
    expect(() => validarEnv({ DATABASE_URL: BASE.DATABASE_URL })).toThrow(
      /PRAXIS_RH_ORIGENS/,
    );
    expect(() => validarEnv({ ...BASE, PRAXIS_RH_ORIGENS: ' , ' })).toThrow(
      /PRAXIS_RH_ORIGENS/,
    );
  });
});

describe('validarOrigens / origensPermitidas', () => {
  it('aceita lista separada por virgula, com espacos', () => {
    expect(
      origensPermitidas({
        PRAXIS_RH_ORIGENS: 'https://a.com, http://localhost:4200',
      }),
    ).toEqual(['https://a.com', 'http://localhost:4200']);
    expect(() =>
      validarOrigens('https://a.com,http://localhost:4200'),
    ).not.toThrow();
  });

  it.each([
    ['null', 'null'],
    ['curinga', '*'],
    ['caminho', 'https://a.com/app'],
    ['barra no fim', 'https://a.com/'],
    ['sem esquema', 'a.com'],
    ['maiusculas no host', 'https://A.com'],
  ])('recusa %s', (_nome, valor) => {
    expect(() => validarOrigens(valor)).toThrow(/PRAXIS_RH_ORIGENS/);
  });

  it('a mensagem nao ecoa a origem recusada', () => {
    let msg = '';
    try {
      validarOrigens('https://segredo-de-origem.com/caminho');
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).not.toContain('segredo-de-origem');
  });
});

describe('validarEnv com armazenamento MinIO', () => {
  const MINIO = {
    PRAXIS_RH_ARMAZENAMENTO: 'minio',
    MINIO_ENDPOINT: 'minio.interno',
    MINIO_PORT: '9000',
    MINIO_ACCESS_KEY: 'acesso-de-teste',
    MINIO_SECRET_KEY: 'segredo-de-teste',
    MINIO_BUCKET: 'praxis-documentos',
    MINIO_USE_SSL: 'false',
  };

  it('modo minio sem variavel do MinIO lanca citando o nome', () => {
    const env: Record<string, string> = { ...BASE, ...MINIO };
    delete env.MINIO_BUCKET;
    expect(() => validarEnv(env)).toThrow(/MINIO_BUCKET/);
  });

  it('modo minio completo nao lanca', () => {
    expect(() => validarEnv({ ...BASE, ...MINIO })).not.toThrow();
  });

  it('modo desconhecido lanca citando o nome da variavel', () => {
    expect(() =>
      validarEnv({ ...BASE, PRAXIS_RH_ARMAZENAMENTO: 'disco' }),
    ).toThrow(/PRAXIS_RH_ARMAZENAMENTO/);
  });
});
