import { describe, expect, it } from 'vitest';
import type {
  AdmissaoPublica,
  DadosPublicos,
  DocumentoPublico,
} from './admissao-publica';
import { etapaDaAdmissao } from './etapa';

const dadosCompletos: DadosPublicos = {
  nome: 'Lucas Ferreira',
  cpf: '52998224725',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100',
  telefone: '11999990000',
};
const dadosVazios: DadosPublicos = { ...dadosCompletos, cpf: '', rg: '' };

const admissao = (
  documentos: DocumentoPublico[],
  extra: Partial<AdmissaoPublica> = {},
): AdmissaoPublica => ({
  empresaNome: 'Padaria Trigo Bom Ltda.',
  cargo: 'Auxiliar de padeiro',
  diasAteInicio: 7,
  aberta: true,
  dados: dadosCompletos,
  documentos,
  ...extra,
});

describe('etapaDaAdmissao', () => {
  it('fechada quando a admissão não está aberta, mesmo com tudo certo', () => {
    const tudo = admissao(
      [{ tipo: 'CPF', obrigatorio: true, situacao: 'ENVIADO' }],
      { aberta: false },
    );
    expect(etapaDaAdmissao(tudo)).toBe('FECHADA');
  });

  it('dados em branco começam em dados pessoais', () => {
    expect(etapaDaAdmissao(admissao([], { dados: dadosVazios }))).toBe('DADOS');
  });

  it('dados completos e obrigatório faltando vão para documentos', () => {
    const falta = [
      { tipo: 'CPF', obrigatorio: true, situacao: 'FALTA' as const },
    ];
    expect(etapaDaAdmissao(admissao(falta))).toBe('DOCUMENTOS');
  });

  it('obrigatório ilegível continua em documentos', () => {
    const ilegivel = [
      { tipo: 'CPF', obrigatorio: true, situacao: 'ILEGIVEL' as const },
    ];
    expect(etapaDaAdmissao(admissao(ilegivel))).toBe('DOCUMENTOS');
  });

  it('sem nenhum documento na lista não vai para confirmação', () => {
    expect(etapaDaAdmissao(admissao([]))).toBe('DOCUMENTOS');
  });

  it('tudo certo vai para confirmação', () => {
    const enviado = [
      { tipo: 'CPF', obrigatorio: true, situacao: 'ENVIADO' as const },
    ];
    expect(etapaDaAdmissao(admissao(enviado))).toBe('CONFIRMACAO');
  });
});
