import { HttpException, PayloadTooLargeException } from '@nestjs/common';
import { TriagemUploadGuard } from './triagem-upload.guard';

const LIMITE = 5 * 1024 * 1024 + 64 * 1024;

function montar(headers: Record<string, string>) {
  const triar = jest.fn();
  const guard = new TriagemUploadGuard({ triar } as never);
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => ({ headers, ip: '10.0.0.1' }),
    }),
  };
  return { guard, triar, ctx: ctx as never };
}

describe('TriagemUploadGuard (antes do multer)', () => {
  it('tria token e IP com o cabecalho x-link-token', () => {
    const { guard, triar, ctx } = montar({
      'x-link-token': 'tok',
      'content-length': '100',
    });
    expect(guard.canActivate(ctx)).toBe(true);
    expect(triar).toHaveBeenCalledWith('tok', '10.0.0.1');
  });

  it('triagem que recusa (IP estourado, token ruim) impede a leitura do corpo', () => {
    const { guard, triar, ctx } = montar({ 'content-length': '100' });
    triar.mockImplementation(() => {
      throw new Error('recusado');
    });
    expect(() => guard.canActivate(ctx)).toThrow('recusado');
  });

  it('sem Content-Length: 411', () => {
    const { guard, ctx } = montar({});
    let erro: unknown;
    try {
      guard.canActivate(ctx);
    } catch (e) {
      erro = e;
    }
    expect((erro as HttpException).getStatus()).toBe(411);
  });

  it('no teto passa; um byte acima: 413', () => {
    expect(
      montar({ 'content-length': String(LIMITE) }).guard.canActivate(
        montar({ 'content-length': String(LIMITE) }).ctx,
      ),
    ).toBe(true);
    const { guard, ctx } = montar({ 'content-length': String(LIMITE + 1) });
    expect(() => guard.canActivate(ctx)).toThrow(PayloadTooLargeException);
  });
});
