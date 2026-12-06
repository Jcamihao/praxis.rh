import { acoesPermitidas } from './acoes-permitidas';
import { describe, expect, it } from 'vitest';

describe('acoesPermitidas', () => {
  it('abertas permitem conferir, novo link e cancelar, sem exportar', () => {
    for (const status of ['AGUARDANDO_CANDIDATO', 'EM_CONFERENCIA'] as const) {
      expect(acoesPermitidas(status)).toEqual({
        conferir: true,
        novoLink: true,
        cancelar: true,
        exportar: 'nao',
      });
    }
  });

  it('COMPLETA é a primeira exportação', () => {
    expect(acoesPermitidas('COMPLETA').exportar).toBe('primeira');
  });

  it('EXPORTADA exporta de novo e fecha conferir e novo link', () => {
    const acoes = acoesPermitidas('EXPORTADA');
    expect(acoes.exportar).toBe('novamente');
    expect(acoes.conferir).toBe(false);
    expect(acoes.novoLink).toBe(false);
    expect(acoes.cancelar).toBe(false);
  });

  it('estados finais fecham tudo; CANCELADA não exporta', () => {
    expect(acoesPermitidas('CANCELADA')).toEqual({
      conferir: false,
      novoLink: false,
      cancelar: false,
      exportar: 'nao',
    });
  });
});
