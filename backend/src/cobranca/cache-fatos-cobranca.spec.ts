import {
  CacheFatosCobranca,
  MAXIMO_REGISTROS_CACHE,
  VALIDADE_CACHE_FATOS_MS,
} from './cache-fatos-cobranca';

const AGORA = new Date('2026-12-13T15:00:00Z');
const depoisDe = (ms: number) => new Date(AGORA.getTime() + ms);

describe('CacheFatosCobranca', () => {
  it('guarda ate 60 s e expira exatamente em 60 s', () => {
    const cache = new CacheFatosCobranca();
    cache.guardar('a', null, AGORA);
    expect(cache.obter('a', depoisDe(VALIDADE_CACHE_FATOS_MS - 1))).toBeNull();
    expect(cache.obter('a', depoisDe(VALIDADE_CACHE_FATOS_MS))).toBeUndefined();
  });

  it('nao passa do teto: o mais antigo sai quando enche', () => {
    const cache = new CacheFatosCobranca();
    for (let i = 0; i < MAXIMO_REGISTROS_CACHE; i++) {
      cache.guardar(`e${i}`, null, AGORA);
    }
    cache.guardar('novo', null, AGORA);
    expect(cache.obter('e0', AGORA)).toBeUndefined();
    expect(cache.obter('e1', AGORA)).toBeNull();
    expect(cache.obter('novo', AGORA)).toBeNull();
  });

  it('cheio: vencidos saem antes de qualquer valido', () => {
    const cache = new CacheFatosCobranca();
    cache.guardar('velho', null, AGORA);
    const tarde = depoisDe(VALIDADE_CACHE_FATOS_MS - 1);
    for (let i = 1; i < MAXIMO_REGISTROS_CACHE; i++) {
      cache.guardar(`e${i}`, null, tarde);
    }
    cache.guardar('novo', null, depoisDe(VALIDADE_CACHE_FATOS_MS));
    expect(cache.obter('e1', tarde)).toBeNull();
    expect(cache.obter('novo', tarde)).toBeNull();
  });

  it('regravar a mesma chave cheio nao expulsa outra', () => {
    const cache = new CacheFatosCobranca();
    for (let i = 0; i < MAXIMO_REGISTROS_CACHE; i++) {
      cache.guardar(`e${i}`, null, AGORA);
    }
    cache.guardar('e5', null, AGORA);
    expect(cache.obter('e0', AGORA)).toBeNull();
  });
});
