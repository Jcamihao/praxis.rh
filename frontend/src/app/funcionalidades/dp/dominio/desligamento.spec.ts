import { describe, expect, it } from 'vitest';
import {
  acoesDoDesligamento,
  motivoDoValor,
  nomeDoDossie,
  rotuloMotivo,
} from './desligamento';

describe('desligamento (domínio)', () => {
  it('rotulo do motivo vem da lista fixa e sem motivo vira "Sem motivo"', () => {
    expect(rotuloMotivo('RESCISAO_ACORDO')).toBe('Rescisão por acordo');
    expect(rotuloMotivo(null)).toBe('Sem motivo');
  });

  it('motivoDoValor aceita só os motivos da lista; vazio e desconhecido viram null', () => {
    expect(motivoDoValor('APOSENTADORIA')).toBe('APOSENTADORIA');
    expect(motivoDoValor('')).toBeNull();
    expect(motivoDoValor('XPTO')).toBeNull();
  });

  it('concluir só com o processo aberto', () => {
    expect(acoesDoDesligamento('ABERTO', false).concluir).toBe(true);
    expect(acoesDoDesligamento('CONCLUIDO', true).concluir).toBe(false);
  });

  it('reabrir só concluído e só para ADMIN', () => {
    expect(acoesDoDesligamento('CONCLUIDO', true).reabrir).toBe(true);
    expect(acoesDoDesligamento('CONCLUIDO', false).reabrir).toBe(false);
    expect(acoesDoDesligamento('ABERTO', true).reabrir).toBe(false);
  });

  it('nome do dossiê vindo do cabeçalho com caracteres seguros', () => {
    expect(nomeDoDossie('attachment; filename="dossie-abc_1.csv"', 'v1')).toBe(
      'dossie-abc_1.csv',
    );
  });

  it('nome com caractere fora do conjunto seguro cai no padrão', () => {
    expect(nomeDoDossie('attachment; filename="../x.csv"', 'v1')).toBe(
      'dossie-v1.csv',
    );
    expect(nomeDoDossie('attachment; filename="a b.csv"', 'v1')).toBe(
      'dossie-v1.csv',
    );
  });

  it('sem cabeçalho usa o padrão dossie-<id>.csv', () => {
    expect(nomeDoDossie(null, 'v1')).toBe('dossie-v1.csv');
  });
});
