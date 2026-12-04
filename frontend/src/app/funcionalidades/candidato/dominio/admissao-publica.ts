export type SituacaoDocumentoPublico = 'FALTA' | 'ENVIADO' | 'ILEGIVEL';

export type DocumentoPublico = {
  tipo: string;
  obrigatorio: boolean;
  situacao: SituacaoDocumentoPublico;
};

export type DadosPessoais = {
  cpf: string;
  rg: string;
  nascimento: string;
  endereco: string;
  telefone: string;
};

export type DadosPublicos = DadosPessoais & { nome: string };

export type AdmissaoPublica = {
  empresaNome: string;
  cargo: string;
  diasAteInicio: number;
  aberta: boolean;
  dados: DadosPublicos;
  documentos: DocumentoPublico[];
};
