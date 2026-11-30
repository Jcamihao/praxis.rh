import { JwtService } from '@nestjs/jwt';
import { opcoesJwt } from './jwt.config';

// Segredos de teste: prefixo da lista de teste + sufixo aleatorio (>= 32 caracteres, 16+ distintos).
const DE_TESTE = 'segredo-jwt-de-teste-unitario-Xk9Lm2Qp7Rt4Vw8Z';
const PERMITE = { PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE: '1' };

function servico(env: NodeJS.ProcessEnv) {
  return new JwtService(opcoesJwt(env));
}

// Token com cabecalho alg=none, montado a mao (sem assinatura).
function tokenAlgNone(payload: object) {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(payload)}.`;
}

describe('opcoesJwt: validacao do segredo', () => {
  it('aceita segredo forte', () => {
    expect(() =>
      opcoesJwt({
        PRAXIS_RH_JWT_SECRET: 'Qw8rT2mZ5xL0pV7nB3kH9sD4fG6jA1cE',
      }),
    ).not.toThrow();
  });

  it('recusa segredo ausente', () => {
    expect(() => opcoesJwt({})).toThrow(/PRAXIS_RH_JWT_SECRET/);
  });

  it('recusa segredo curto (31 caracteres) sem ecoar o valor', () => {
    const curto = 'Qw8rT2mZ5xL0pV7nB3kH9sD4fG6jA1c';
    let msg = '';
    try {
      opcoesJwt({ PRAXIS_RH_JWT_SECRET: curto });
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toMatch(/PRAXIS_RH_JWT_SECRET/);
    expect(msg).not.toContain(curto);
  });

  it('recusa segredo com menos de 16 caracteres distintos', () => {
    const poucos = 'ab'.repeat(20);
    expect(() => opcoesJwt({ PRAXIS_RH_JWT_SECRET: poucos })).toThrow(
      /PRAXIS_RH_JWT_SECRET/,
    );
  });

  it('recusa o valor de exemplo publicado, mesmo com sufixo', () => {
    const exemplo =
      'troque-isto-por-um-segredo-longo-e-aleatorio-fake-Qw8rT2mZ5xL0pV7n';
    let msg = '';
    try {
      opcoesJwt({ PRAXIS_RH_JWT_SECRET: exemplo });
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toMatch(/PRAXIS_RH_JWT_SECRET/);
    expect(msg).not.toContain('troque-isto');
  });

  it('recusa segredo de teste fora do modo de teste', () => {
    expect(() => opcoesJwt({ PRAXIS_RH_JWT_SECRET: DE_TESTE })).toThrow(
      /PRAXIS_RH_JWT_SECRET/,
    );
  });

  it('aceita segredo de teste quando o modo de teste esta ligado', () => {
    expect(() =>
      opcoesJwt({ PRAXIS_RH_JWT_SECRET: DE_TESTE, ...PERMITE }),
    ).not.toThrow();
  });
});

describe('opcoesJwt: algoritmo', () => {
  const env = { PRAXIS_RH_JWT_SECRET: DE_TESTE, ...PERMITE };

  it('assina e verifica com HS256 (token com 15 minutos)', async () => {
    const svc = servico(env);
    const token = await svc.signAsync({ sub: 'x' });
    const cabecalho = JSON.parse(
      Buffer.from(token.split('.')[0], 'base64url').toString(),
    ) as { alg: string };
    expect(cabecalho.alg).toBe('HS256');
    const p = await svc.verifyAsync<{ exp: number; iat: number }>(token);
    expect(p.exp - p.iat).toBe(15 * 60);
  });

  it('recusa token HS384 assinado com o mesmo segredo', async () => {
    const token = new JwtService({ secret: DE_TESTE }).sign(
      { sub: 'x' },
      { algorithm: 'HS384', expiresIn: 900 },
    );
    await expect(servico(env).verifyAsync(token)).rejects.toThrow();
  });

  it('recusa token com alg=none', async () => {
    const token = tokenAlgNone({
      sub: 'x',
      exp: Math.floor(Date.now() / 1000) + 900,
    });
    await expect(servico(env).verifyAsync(token)).rejects.toThrow();
  });
});
