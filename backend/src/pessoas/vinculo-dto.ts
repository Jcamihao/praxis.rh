import { diaCivil } from '../comum/datas';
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
