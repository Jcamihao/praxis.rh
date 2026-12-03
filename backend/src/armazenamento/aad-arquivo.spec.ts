import { aadDoArquivo } from './aad-arquivo';

describe('aadDoArquivo', () => {
  it('monta o AAD canonico Arquivo|conteudoCifrado|id|escritorioId', () => {
    expect(aadDoArquivo('arq-1', 'esc-1')).toBe(
      'Arquivo|conteudoCifrado|arq-1|esc-1',
    );
  });

  it('id vazio é recusado pelo AAD canonico', () => {
    expect(() => aadDoArquivo('', 'esc-1')).toThrow('aad invalido');
  });
});
