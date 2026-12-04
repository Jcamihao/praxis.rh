import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicoDownload } from './servico-download';

describe('ServicoDownload', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(URL, 'createObjectURL', { value: vi.fn(() => 'blob:teste'), configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true, writable: true });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('libera a URL só depois do clique, em um atraso curto', () => {
    new ServicoDownload().salvar(new Blob(['x']), 'arquivo.csv');

    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:teste');
  });
});
