import { describe, expect, it } from 'vitest';
import { lerArquivoEmBase64 } from './ler-arquivo-base64';

describe('lerArquivoEmBase64', () => {
  it('devolve o base64 sem o prefixo data:', async () => {
    const arquivo = new File([new Uint8Array([37, 80, 68, 70])], 'a.pdf', {
      type: 'application/pdf',
    });
    const base64 = await lerArquivoEmBase64(arquivo);
    expect(base64).toBe('JVBERg==');
    expect(base64).not.toContain('data:');
  });
});
