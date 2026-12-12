import { describe, expect, it } from 'vitest';
import { serializarJsonLd } from './serializar-json-ld';

describe('serializarJsonLd', () => {
  it('escapa < e separadores de linha, e o JSON continua igual ao parsear', () => {
    const dados = {
      texto: '</script><b>x</b>',
      linha: String.fromCharCode(0x2028),
    };
    const saida = serializarJsonLd(dados);
    expect(saida).not.toContain('<');
    expect(saida).not.toContain(String.fromCharCode(0x2028));
    expect(JSON.parse(saida)).toEqual(dados);
  });
});
