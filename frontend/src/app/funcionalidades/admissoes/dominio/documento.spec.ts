import { describe, expect, it } from 'vitest';
import type { DocumentoAdmissao } from './admissao-detalhe';
import {
  nomeArquivoDocumento,
  podeAprovar,
  podeMarcarIlegivel,
  rotuloStatusDocumento,
  rotuloTipo,
  tamanhoTexto,
} from './documento';

const doc = (status: DocumentoAdmissao['status']): DocumentoAdmissao => ({
  id: 'd1',
  tipo: 'CPF',
  obrigatorio: true,
  status,
  mime: status === 'PENDENTE' ? null : 'application/pdf',
  tamanho: status === 'PENDENTE' ? null : 183042,
  enviadoEm: status === 'PENDENTE' ? null : '2026-12-02T10:00:00.000Z',
});

describe('documento de admissão', () => {
  it('rótulos dos tipos padrão (CONTRATO-R1 2.3) e código cru nos demais', () => {
    expect(rotuloTipo('COMPROVANTE_RESIDENCIA')).toBe(
      'Comprovante de residência',
    );
    expect(rotuloTipo('CTPS')).toBe('Carteira de trabalho (CTPS)');
    expect(rotuloTipo('CONTRATO_ASSINADO')).toBe('Contrato_assinado');
    expect(rotuloTipo('COMPROVANTE_ENDERECO')).toBe('Comprovante_endereco');
    expect(rotuloTipo('')).toBe('');
  });

  it('PENDENTE vira "Falta" (TELAS-R1 1.4)', () => {
    expect(rotuloStatusDocumento('PENDENTE')).toBe('Falta');
  });

  it('tamanho em KB, nunca vazio confuso', () => {
    expect(tamanhoTexto(183042)).toBe('179 KB');
    expect(tamanhoTexto(300)).toBe('1 KB');
    expect(tamanhoTexto(null)).toBe('');
  });

  it('aprovar só em ENVIADO com conferência aberta', () => {
    expect(podeAprovar(doc('ENVIADO'), true)).toBe(true);
    expect(podeAprovar(doc('ENVIADO'), false)).toBe(false);
    expect(podeAprovar(doc('APROVADO'), true)).toBe(false);
    expect(podeAprovar(doc('PENDENTE'), true)).toBe(false);
  });

  it('ilegível em ENVIADO ou APROVADO, com conferência aberta', () => {
    expect(podeMarcarIlegivel(doc('ENVIADO'), true)).toBe(true);
    expect(podeMarcarIlegivel(doc('APROVADO'), true)).toBe(true);
    expect(podeMarcarIlegivel(doc('APROVADO'), false)).toBe(false);
    expect(podeMarcarIlegivel(doc('ILEGIVEL'), true)).toBe(false);
    expect(podeMarcarIlegivel(doc('PENDENTE'), true)).toBe(false);
  });

  it('nome do arquivo baixado: tipo minúsculo e extensão do mime', () => {
    expect(
      nomeArquivoDocumento({
        ...doc('ENVIADO'),
        tipo: 'RG_CNH',
        mime: 'image/jpeg',
      }),
    ).toBe('rg_cnh.jpg');
    expect(
      nomeArquivoDocumento({ ...doc('ENVIADO'), mime: 'application/pdf' }),
    ).toBe('cpf.pdf');
    expect(nomeArquivoDocumento({ ...doc('ENVIADO'), mime: 'image/png' })).toBe(
      'cpf.png',
    );
    expect(nomeArquivoDocumento({ ...doc('ENVIADO'), mime: null })).toBe(
      'cpf.bin',
    );
  });
});
