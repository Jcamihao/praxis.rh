import { diaCivil } from '../comum/datas';
import type { AvisoPrevioDto } from './aviso-previo.repositorio';
import type { CampoAlterado } from './vinculo-alteracao-regras';
import { situacaoDoVinculo, type SituacaoVinculo } from './regras';

export type VinculoDto = {
  id: string;
  pessoaId: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
  situacao: SituacaoVinculo;
  admissaoId: string | null;
  area: string | null;
  gestorVinculoId: string | null;
};

export const SELECAO_VINCULO = {
  id: true,
  pessoaId: true,
  empresaClienteId: true,
  cargo: true,
  dataAdmissao: true,
  dataDesligamento: true,
  admissaoId: true,
  area: true,
  gestorVinculoId: true,
} as const;

type LinhaVinculo = {
  id: string;
  pessoaId: string;
  empresaClienteId: string;
  cargo: string;
  dataAdmissao: Date;
  dataDesligamento: Date | null;
  admissaoId: string | null;
  area: string | null;
  gestorVinculoId: string | null;
};

export type AlteracaoDto = {
  id: string;
  campo: CampoAlterado;
  valorAnterior: string | null;
  valorNovo: string | null;
  vigenteDesde: string;
  criadoEm: string;
};

// PATCH devolve o vinculo relido e as alteracoes gravadas nesta chamada (recibo).
// Excecao de estabilidade (item 9): so no recibo do PATCH que desligou com justa causa. Sem o motivo.
export type ExcecaoReciboDto = { id: string; tipo: string; janelaFim: string };

export type VinculoAtualizadoDto = VinculoDto & {
  alteracoes: AlteracaoDto[];
  excecao?: ExcecaoReciboDto;
  avisoPrevio?: AvisoPrevioDto;
};

export const SELECAO_ALTERACAO = {
  id: true,
  sequencia: true,
  campo: true,
  valorAnterior: true,
  valorNovo: true,
  vigenteDesde: true,
  criadoEm: true,
} as const;

export type LinhaAlteracao = {
  id: string;
  sequencia: bigint;
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
  vigenteDesde: Date;
  criadoEm: Date;
};

export function alteracaoParaDto(linha: LinhaAlteracao): AlteracaoDto {
  return {
    id: linha.id,
    campo: linha.campo as CampoAlterado,
    valorAnterior: linha.valorAnterior,
    valorNovo: linha.valorNovo,
    vigenteDesde: diaCivil(linha.vigenteDesde),
    criadoEm: linha.criadoEm.toISOString(),
  };
}

// Datas de dia civil (AAAA-MM-DD). Situacao derivada na hora da leitura.
export function vinculoParaDto(linha: LinhaVinculo, agora: Date): VinculoDto {
  const dataDesligamento = linha.dataDesligamento
    ? diaCivil(linha.dataDesligamento)
    : null;
  return {
    id: linha.id,
    pessoaId: linha.pessoaId,
    empresaClienteId: linha.empresaClienteId,
    cargo: linha.cargo,
    dataAdmissao: diaCivil(linha.dataAdmissao),
    dataDesligamento,
    situacao: situacaoDoVinculo(dataDesligamento, agora),
    admissaoId: linha.admissaoId,
    area: linha.area,
    gestorVinculoId: linha.gestorVinculoId,
  };
}
