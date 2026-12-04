import type { StatusAdmissao } from './status-admissao';

/** Item da lista do painel (AdmissaoPainelDto, CONTRATO-R1 §3.3). */
export type AdmissaoPainel = {
  id: string;
  empresaNome: string;
  pessoaNome: string;
  cargo: string;
  dataInicio: string;
  status: StatusAdmissao;
  diasAteInicio: number;
  pendentes: number;
  paraConferir: number;
};

/** Corpo de POST /admissoes e resposta (token só aparece aqui, §5.8). */
export type NovaAdmissao = {
  empresaClienteId: string;
  pessoaId: string;
  cargo: string;
  dataInicio: string;
};

export type AdmissaoCriada = {
  id: string;
  token: string;
  linkExpiraEm: string;
};
