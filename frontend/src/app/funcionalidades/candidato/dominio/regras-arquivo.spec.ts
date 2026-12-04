import { describe, expect, it } from 'vitest';
import { mensagemErroArquivo, validarArquivo } from './regras-arquivo';

describe('regras de arquivo do envio', () => {
  it('arquivo de 0 byte é vazio', () => {
    expect(validarArquivo({ type: 'application/pdf', size: 0 })).toBe('VAZIO');
  });

  it('5.242.880 bytes passa e 5.242.881 é grande', () => {
    expect(validarArquivo({ type: 'image/png', size: 5_242_880 })).toBeNull();
    expect(validarArquivo({ type: 'image/png', size: 5_242_881 })).toBe(
      'GRANDE',
    );
  });

  it('PDF, JPEG e PNG passam; outro tipo é formato inválido', () => {
    expect(validarArquivo({ type: 'application/pdf', size: 10 })).toBeNull();
    expect(validarArquivo({ type: 'image/jpeg', size: 10 })).toBeNull();
    expect(validarArquivo({ type: 'image/png', size: 10 })).toBeNull();
    expect(validarArquivo({ type: 'application/x-msdownload', size: 10 })).toBe(
      'FORMATO',
    );
  });

  it('tipo vazio não bloqueia no front: quem decide é a API (415)', () => {
    expect(validarArquivo({ type: '', size: 10 })).toBeNull();
    expect(validarArquivo({ type: '', size: 0 })).toBe('VAZIO');
    expect(validarArquivo({ type: '', size: 5_242_881 })).toBe('GRANDE');
  });

  it('mensagens de TELAS-R1 2.5', () => {
    expect(mensagemErroArquivo('VAZIO')).toBe('Arquivo vazio. Escolha outro.');
    expect(mensagemErroArquivo('GRANDE')).toBe(
      'Arquivo maior que 5 MB. Envie um arquivo menor.',
    );
    expect(mensagemErroArquivo('FORMATO')).toBe(
      'Formato não aceito. Envie PDF, JPG ou PNG.',
    );
  });
});
