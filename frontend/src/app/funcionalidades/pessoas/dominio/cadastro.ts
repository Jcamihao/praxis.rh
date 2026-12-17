import { formatarDataIso } from '../../../compartilhado/data-iso';
import type { ContagemVencimento } from './documentos-vencendo';

export const TAMANHO_NOME_PESSOA = 120;
export const TAMANHO_CARGO_VINCULO = 120;
export const TAMANHO_AREA_VINCULO = 60;

export type SituacaoVinculoPessoa = 'ATIVO' | 'DESLIGADO';

/** Vínculo de trabalho (CONTRATO-PESSOAS). Situação e datas vêm da API, sem recalcular aqui. */
export type VinculoPessoa = {
  id: string;
  pessoaId: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
  situacao: SituacaoVinculoPessoa;
  admissaoId: string | null;
  area: string | null;
  gestorVinculoId: string | null;
};

export type AdmissaoDaPessoa = {
  id: string;
  cargo: string;
  status: string;
  dataInicio: string;
};

/** Detalhe com dado pessoal decifrado pela API. Nunca logar. */
export type DadosPessoais = {
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  telefone: string | null;
};

/** Corpo do PATCH de dados: só os campos que mudaram; null explicito limpa o valor salvo (menos nome). */
export type EdicaoDadosPessoa = Partial<
  Record<keyof DadosPessoais, string | null>
>;

export type DetalhePessoa = DadosPessoais & {
  id: string;
  vinculos: VinculoPessoa[];
  admissoes: AdmissaoDaPessoa[];
  /** Contagem de documentos que vencem; ausente em respostas antigas (a tela não mostra nada). */
  documentosVencimento?: ContagemVencimento;
};

export type NovoVinculo = {
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  area: string | null;
  gestorVinculoId: string | null;
};

export type AlteracaoVinculo = {
  cargo?: string;
  area?: string | null;
  gestorVinculoId?: string | null;
  /** null reativa um vínculo desligado; ausente não mexe. */
  dataDesligamento?: string | null;
};

const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Confere formato. Data inexistente, CPF e datas cruzadas são do servidor (mensagem da API). */
export function validarNovaPessoa(dados: {
  nome: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  area: string | null;
}): string | null {
  const nome = dados.nome.trim();
  if (!nome) return 'Informe o nome da pessoa.';
  if (nome.length > TAMANHO_NOME_PESSOA) {
    return `Use até ${TAMANHO_NOME_PESSOA} caracteres no nome.`;
  }
  if (!dados.empresaClienteId) return 'Escolha a empresa.';
  if (!dados.cargo.trim()) return 'Informe o cargo.';
  if (dados.cargo.trim().length > TAMANHO_CARGO_VINCULO) {
    return `Use até ${TAMANHO_CARGO_VINCULO} caracteres no cargo.`;
  }
  if (!DATA_RE.test(dados.dataAdmissao)) return 'Informe a data de admissão.';
  return validarArea(dados.area);
}

export function validarArea(area: string | null): string | null {
  if (area !== null && area.trim().length > TAMANHO_AREA_VINCULO) {
    return `Use até ${TAMANHO_AREA_VINCULO} caracteres na área.`;
  }
  return null;
}

/** Texto curto da situação do vínculo para a tela. */
export function rotuloVinculo(vinculo: VinculoPessoa): string {
  if (vinculo.situacao === 'ATIVO') return 'Ativo';
  return `Desligado em ${formatarDataIso(vinculo.dataDesligamento)}`;
}

/** Converte "" em null para campos opcionais do formulário. */
export function vazioParaNulo(valor: string): string | null {
  const limpo = valor.trim();
  return limpo ? limpo : null;
}
