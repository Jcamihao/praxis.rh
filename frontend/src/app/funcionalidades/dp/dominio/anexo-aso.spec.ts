import { describe, expect, it } from 'vitest';
import {
  extensaoDoAnexo,
  LIMITE_ANEXO_ASO_BYTES,
  validarAnexoAso,
} from './anexo-aso';

describe('validarAnexoAso', () => {
  it('aceita PDF, JPEG e PNG até 5 MB', () => {
    for (const tipo of ['application/pdf', 'image/jpeg', 'image/png']) {
      expect(validarAnexoAso({ tamanho: 1000, tipo })).toBeNull();
    }
    expect(
      validarAnexoAso({
        tamanho: LIMITE_ANEXO_ASO_BYTES,
        tipo: 'application/pdf',
      }),
    ).toBeNull();
  });

  it('barra arquivo vazio, acima de 5 MB e de outro tipo', () => {
    expect(validarAnexoAso({ tamanho: 0, tipo: 'application/pdf' })).toBe(
      'Arquivo vazio.',
    );
    expect(
      validarAnexoAso({
        tamanho: LIMITE_ANEXO_ASO_BYTES + 1,
        tipo: 'application/pdf',
      }),
    ).toBe('Arquivo acima de 5 MB.');
    expect(validarAnexoAso({ tamanho: 10, tipo: 'application/msword' })).toBe(
      'Tipo de arquivo não aceito.',
    );
  });

  it('vazio vence o tipo errado', () => {
    expect(validarAnexoAso({ tamanho: 0, tipo: '' })).toBe('Arquivo vazio.');
  });
});

describe('extensaoDoAnexo', () => {
  it('mapeia os tipos aceitos e cai em bin', () => {
    expect(extensaoDoAnexo('application/pdf')).toBe('pdf');
    expect(extensaoDoAnexo('image/jpeg')).toBe('jpg');
    expect(extensaoDoAnexo('image/png')).toBe('png');
    expect(extensaoDoAnexo('text/plain')).toBe('bin');
  });
});
