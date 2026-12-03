import { cabecalhosPublicos } from './cabecalhos';

describe('cabecalhosPublicos', () => {
  it('põe no-store, noindex e no-referrer e segue a cadeia', () => {
    const cabecalhos = new Map<string, string>();
    const res = { setHeader: (n: string, v: string) => cabecalhos.set(n, v) };
    const next = jest.fn();
    cabecalhosPublicos({} as never, res as never, next);
    expect(Object.fromEntries(cabecalhos)).toEqual({
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
    });
    expect(next).toHaveBeenCalledTimes(1);
  });
});
