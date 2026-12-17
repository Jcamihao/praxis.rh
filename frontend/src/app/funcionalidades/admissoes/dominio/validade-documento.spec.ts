import { describe, expect, it } from 'vitest';
import type { DocumentoAdmissao } from './admissao-detalhe';
import {
  podeEditarValidade,
  rotuloValidade,
  textoBotaoValidade,
  validadeParaEnvio,
} from './validade-documento';

const doc = (extra: Partial<DocumentoAdmissao> = {}): DocumentoAdmissao => ({
  id: 'd1',
  tipo: 'CNH',
  obrigatorio: true,
  status: 'APROVADO',
  mime: 'application/pdf',
  tamanho: 1000,
  enviadoEm: null,
  validade: '2026-12-18',
  ...extra,
});

describe('rotuloValidade', () => {
  it('data, "Sem validade" para aprovado sem data, travessão para o que não foi aprovado', () => {
    expect(rotuloValidade(doc())).toBe('18/12/2026');
    expect(rotuloValidade(doc({ validade: null }))).toBe('Sem validade');
    expect(rotuloValidade(doc({ status: 'ENVIADO', validade: null }))).toBe(
      '—',
    );
    expect(
      rotuloValidade(doc({ status: 'PENDENTE', validade: undefined })),
    ).toBe('—');
  });
});

describe('podeEditarValidade', () => {
  it('só documento aprovado, em admissão que não foi cancelada', () => {
    expect(podeEditarValidade(doc(), 'COMPLETA')).toBe(true);
    expect(podeEditarValidade(doc(), 'EXPORTADA')).toBe(true);
    expect(podeEditarValidade(doc({ status: 'ENVIADO' }), 'COMPLETA')).toBe(
      false,
    );
    expect(podeEditarValidade(doc(), 'CANCELADA')).toBe(false);
  });

  it('o botão diz Informar quando não há validade e Alterar quando há', () => {
    expect(textoBotaoValidade(doc())).toBe('Alterar validade');
    expect(textoBotaoValidade(doc({ validade: null }))).toBe(
      'Informar validade',
    );
  });
});

describe('validadeParaEnvio', () => {
  it('converte dd/mm/aaaa, manda null para vazio e recusa data que não existe', () => {
    expect(validadeParaEnvio('18/12/2026')).toEqual({
      invalida: false,
      valor: '2026-12-18',
    });
    expect(validadeParaEnvio('  ')).toEqual({ invalida: false, valor: null });
    expect(validadeParaEnvio('30/02/2026')).toEqual({ invalida: true });
  });
});
