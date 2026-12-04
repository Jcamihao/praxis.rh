import { describe, expect, it } from 'vitest';
import {
  acaoDoDocumento,
  normalizarDocumentos,
  situacaoDaApi,
  rotuloSituacaoDocumento,
  TEXTO_AVISO_ILEGIVEL,
} from './documentos-publicos';

describe('documentos do candidato', () => {
  it('rótulos de situação (TELAS-R1 2.5)', () => {
    expect(rotuloSituacaoDocumento('FALTA')).toBe('Falta');
    expect(rotuloSituacaoDocumento('ENVIADO')).toBe('Enviado');
    expect(rotuloSituacaoDocumento('ILEGIVEL')).toBe('Ilegível');
  });

  it('falta pede Enviar; enviado e ilegível pedem Reenviar', () => {
    expect(acaoDoDocumento('FALTA')).toBe('Enviar');
    expect(acaoDoDocumento('ENVIADO')).toBe('Reenviar');
    expect(acaoDoDocumento('ILEGIVEL')).toBe('Reenviar');
  });

  it('aviso de ilegível com o texto da tela', () => {
    expect(TEXTO_AVISO_ILEGIVEL).toBe(
      'Envie uma foto mais nítida ou um arquivo legível.',
    );
  });
});

describe('situação vinda da API', () => {
  it('situação conhecida passa como veio', () => {
    expect(situacaoDaApi('ENVIADO')).toBe('ENVIADO');
    expect(situacaoDaApi('ILEGIVEL')).toBe('ILEGIVEL');
  });

  it('situação desconhecida vira FALTA, nunca o valor cru', () => {
    expect(situacaoDaApi('APROVADO')).toBe('FALTA');
    expect(situacaoDaApi('')).toBe('FALTA');
  });

  it('normalizarDocumentos troca só a situação e mantém tipo e obrigatório', () => {
    expect(
      normalizarDocumentos([
        { tipo: 'CPF', obrigatorio: true, situacao: 'XYZ' },
      ]),
    ).toEqual([{ tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' }]);
  });
});
