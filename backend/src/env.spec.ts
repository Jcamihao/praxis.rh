import { validarEnv } from './env';

describe('validarEnv', () => {
  it('sem DATABASE_URL lanca citando o nome da variavel', () => {
    expect(() => validarEnv({})).toThrow(/DATABASE_URL/);
    expect(() => validarEnv({ DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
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

  it('com DATABASE_URL presente, nao lanca', () => {
    expect(() =>
      validarEnv({ DATABASE_URL: 'postgresql://x:y@h/db' }),
    ).not.toThrow();
  });
});
