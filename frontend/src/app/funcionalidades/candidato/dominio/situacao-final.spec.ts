import { describe, expect, it } from 'vitest';
import type { AdmissaoPublica, DocumentoPublico } from './admissao-publica';
import { normalizarDocumentos } from './documentos-publicos';
import { tudoCerto } from './situacao-final';

const dadosCompletos = {
  nome: 'Maria Teste',
  cpf: '52998224725',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100',
  telefone: '11999990000',
};

const admissao = (
  documentos: DocumentoPublico[],
  dados = dadosCompletos,
): AdmissaoPublica => ({
  empresaNome: 'Empresa Teste',
  cargo: 'Auxiliar',
  diasAteInicio: 7,
  aberta: true,
  perfil: 'PESSOA',
  dados,
  documentos,
});

describe('tudoCerto', () => {
  it('verdadeiro com dados completos e obrigatórios enviados (opcional faltando)', () => {
    const documentos: DocumentoPublico[] = [
      { tipo: 'RG_CNH', obrigatorio: true, situacao: 'ENVIADO' },
      { tipo: 'FOTO_3X4', obrigatorio: false, situacao: 'FALTA' },
    ];
    expect(tudoCerto(admissao(documentos))).toBe(true);
  });

  it('falso com obrigatório ilegível', () => {
    const documentos: DocumentoPublico[] = [
      { tipo: 'RG_CNH', obrigatorio: true, situacao: 'ILEGIVEL' },
    ];
    expect(tudoCerto(admissao(documentos))).toBe(false);
  });

  it('falso com obrigatório faltando ou dado pessoal vazio', () => {
    const faltando: DocumentoPublico[] = [
      { tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' },
    ];
    expect(tudoCerto(admissao(faltando))).toBe(false);

    const enviados: DocumentoPublico[] = [
      { tipo: 'CPF', obrigatorio: true, situacao: 'ENVIADO' },
    ];
    expect(tudoCerto(admissao(enviados, { ...dadosCompletos, rg: '  ' }))).toBe(
      false,
    );
  });
});

describe('situação desconhecida da API', () => {
  it('obrigatório com situação fora do conjunto conhecido não conta como enviado', () => {
    const documentos = normalizarDocumentos([
      { tipo: 'CPF', obrigatorio: true, situacao: 'APROVADO' },
    ]);
    expect(tudoCerto(admissao(documentos))).toBe(false);
  });
});
