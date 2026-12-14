import type { Escolaridade } from './escolaridade';
import type { ParentescoDependente, TipoConta } from './folha-opcoes';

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

export type PerfilCandidato = 'PESSOA' | 'PESSOA_FOLHA';

export type Banco = {
  banco: string;
  agencia: string;
  conta: string;
  tipo: TipoConta;
};

export type Dependente = {
  nome: string;
  cpf: string;
  nascimento: string;
  parentesco: ParentescoDependente;
};

export type DadosFolhaSalvos = {
  pis: string | null;
  banco: Banco | null;
  dependentes: Dependente[] | null;
  escolaridade: Escolaridade | null;
};

/** Campo ausente não muda; null limpa o que estava salvo. */
export type CorpoDadosFolha = {
  pis?: string | null;
  banco?: Banco | null;
  dependentes?: Dependente[] | null;
  escolaridade?: string | null;
};

export type AdmissaoPublica = {
  empresaNome: string;
  cargo: string;
  diasAteInicio: number;
  aberta: boolean;
  perfil: PerfilCandidato;
  dados: DadosPublicos;
  documentos: DocumentoPublico[];
  folha?: DadosFolhaSalvos;
};
