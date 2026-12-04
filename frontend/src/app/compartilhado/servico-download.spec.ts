import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from './servico-download';

describe('ServicoDownload', () => {
  const revogarUrl = vi.fn();
  const clicar = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:teste'),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revogarUrl,
      configurable: true,
      writable: true,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(clicar);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    revogarUrl.mockClear();
    clicar.mockClear();
  });

  it('libera a URL só depois do clique, em um atraso curto', () => {
    new ServicoDownload().salvar(new Blob(['x']), 'arquivo.csv');

    expect(clicar).toHaveBeenCalledTimes(1);
    expect(revogarUrl).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(revogarUrl).toHaveBeenCalledWith('blob:teste');
  });
});
