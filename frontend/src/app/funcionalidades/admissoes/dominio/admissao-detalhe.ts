import type { StatusAdmissao } from './status-admissao';

/** GET /admissoes/:id (AdmissaoDetalheDto, CONTRATO-R1 §3.4 + R2 §5). */
export type PessoaDetalhe = {
  id: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  telefone: string | null;
};

export type StatusDocumento = 'PENDENTE' | 'ENVIADO' | 'APROVADO' | 'ILEGIVEL';

export type DocumentoAdmissao = {
  id: string;
  tipo: string;
  obrigatorio: boolean;
  status: StatusDocumento;
  mime: string | null;
  tamanho: number | null;
  enviadoEm: string | null;
  /** AAAA-MM-DD ou null. Ausente em respostas antigas: a tela trata como sem validade. */
  validade?: string | null;
};

export type AdmissaoDetalhe = {
  id: string;
  empresaNome: string;
  pessoaNome: string;
  cargo: string;
  dataInicio: string;
  status: StatusAdmissao;
  diasAteInicio: number;
  pendentes: number;
  paraConferir: number;
  empresaClienteId: string;
  pessoa: PessoaDetalhe;
  documentos: DocumentoAdmissao[];
  linksGerados: number;
  exportadoEm: string | null;
};

/** Campo vazio da pessoa aparece com o texto de TELAS-R1 1.4. */
export function valorOuPendente(valor: string | null): string {
  return valor?.trim() ? valor : 'Ainda não preenchido';
}
