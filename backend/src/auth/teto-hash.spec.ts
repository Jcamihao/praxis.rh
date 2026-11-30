import { ServiceUnavailableException } from '@nestjs/common';
import { Observable } from 'rxjs';
import {
  TETO_HASH,
  TETO_HASH_POR_IP,
  TetoHashInterceptor,
  TetoHashService,
} from './teto-hash';

// Handler que nunca termina: a requisicao fica "em andamento" ate o teste soltar a vaga.
const travado = () => new Observable(() => undefined);

function ctxDe(ip: string) {
  const header = jest.fn();
  return {
    header,
    ctx: {
      switchToHttp: () => ({
        getRequest: () => ({ ip }),
        getResponse: () => ({ header }),
      }),
    } as never,
  };
}

describe('TetoHashService', () => {
  it('limita a 8 operacoes em andamento no total', () => {
    const teto = new TetoHashService();
    expect(TETO_HASH).toBe(8);
    for (let i = 0; i < 8; i++) {
      expect(teto.entrar(`10.0.${i}.1`)).toBe(true);
    }
    expect(teto.entrar('10.9.9.9')).toBe(false);
  });

  it('limita a 2 operacoes em andamento por IP, mesmo com o total livre', () => {
    const teto = new TetoHashService();
    expect(teto.entrar('10.0.0.1')).toBe(true);
    expect(teto.entrar('10.0.0.1')).toBe(true);
    expect(TETO_HASH_POR_IP).toBe(2);
    expect(teto.entrar('10.0.0.1')).toBe(false);
    expect(teto.entrar('10.0.0.2')).toBe(true);
  });

  it('libera a vaga ao sair, e o IP volta a caber', () => {
    const teto = new TetoHashService();
    teto.entrar('10.0.0.1');
    teto.entrar('10.0.0.1');
    teto.sair('10.0.0.1');
    expect(teto.entrar('10.0.0.1')).toBe(true);
  });
});

describe('TetoHashInterceptor', () => {
  it('responde 503 com Retry-After: 1 quando o IP ja usa as 2 vagas', () => {
    const teto = new TetoHashService();
    const interceptor = new TetoHashInterceptor(teto);
    const next = { handle: () => travado() };
    interceptor.intercept(ctxDe('10.1.1.1').ctx, next as never);
    interceptor.intercept(ctxDe('10.1.1.1').ctx, next as never);
    const terceira = ctxDe('10.1.1.1');
    expect(() => interceptor.intercept(terceira.ctx, next as never)).toThrow(
      ServiceUnavailableException,
    );
    expect(terceira.header).toHaveBeenCalledWith('Retry-After', '1');
  });

  it('responde 503 quando o total em andamento chega a 8, com IPs diferentes', () => {
    const teto = new TetoHashService();
    const interceptor = new TetoHashInterceptor(teto);
    const next = { handle: () => travado() };
    for (let i = 0; i < 8; i++) {
      interceptor.intercept(ctxDe(`10.2.${i}.1`).ctx, next as never);
    }
    const nona = ctxDe('10.3.0.1');
    expect(() => interceptor.intercept(nona.ctx, next as never)).toThrow(
      ServiceUnavailableException,
    );
    expect(nona.header).toHaveBeenCalledWith('Retry-After', '1');
  });
});
