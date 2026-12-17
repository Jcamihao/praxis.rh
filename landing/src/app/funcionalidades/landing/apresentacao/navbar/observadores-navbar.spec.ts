import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observarSecaoAtiva } from './observadores-navbar';

function criarSecao(id: string, topo: number): HTMLElement {
  const secao = document.createElement('section');
  secao.id = id;
  secao.getBoundingClientRect = () => ({ top: topo }) as DOMRect;
  document.body.appendChild(secao);
  return secao;
}

describe('observarSecaoAtiva', () => {
  beforeEach(() => {
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(
      10000,
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('avalia na hora: null no topo, sem seção passada', () => {
    criarSecao('a', 900);
    const aoMudar = vi.fn();
    const parar = observarSecaoAtiva(document, ['a'], aoMudar);
    expect(aoMudar).toHaveBeenLastCalledWith(null);
    parar();
  });

  it('reavalia ao rolar (rAF) e escolhe a última seção passada', () => {
    let pendente: FrameRequestCallback | null = null;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      pendente = cb;
      return 1;
    });
    const quadro = () => {
      const cb = pendente;
      pendente = null;
      cb?.(0);
    };
    const a = criarSecao('a', 900);
    const b = criarSecao('b', 1900);
    const aoMudar = vi.fn();
    const parar = observarSecaoAtiva(document, ['a', 'b'], aoMudar);
    a.getBoundingClientRect = () => ({ top: -100 }) as DOMRect;
    b.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('scroll'));
    quadro();
    expect(aoMudar).toHaveBeenLastCalledWith('b');
    expect(aoMudar).toHaveBeenCalledTimes(2);
    a.getBoundingClientRect = () => ({ top: 900 }) as DOMRect;
    b.getBoundingClientRect = () => ({ top: 1900 }) as DOMRect;
    window.dispatchEvent(new Event('scroll'));
    quadro();
    expect(aoMudar).toHaveBeenLastCalledWith(null);
    parar();
  });

  it('para de escutar ao desinscrever', () => {
    const aoMudar = vi.fn();
    const parar = observarSecaoAtiva(document, [], aoMudar);
    parar();
    aoMudar.mockClear();
    window.dispatchEvent(new Event('scroll'));
    expect(aoMudar).not.toHaveBeenCalled();
  });
});
