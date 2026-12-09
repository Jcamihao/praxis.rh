import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginacaoDto } from '../comum/paginacao';
import {
  STATUS_ADMISSAO,
  type StatusAdmissao,
  type StatusDocumento,
} from './estado-admissao';

// Espacos nas pontas saem antes de validar: cargo so com espacos vira vazio e e recusado.
const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CriarAdmissaoDto {
  @IsUUID()
  empresaClienteId!: string;

  @IsUUID()
  pessoaId!: string;

  @Transform(aparado)
  @IsString()
  @Length(1, 80)
  cargo!: string;

  // Formato AAAA-MM-DD (400). Data que nao existe, como 2026-02-30, e 422 no service.
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dataInicio!: string;
}

export const FILTROS_INICIO = [
  'abertas',
  'em7',
  'conferir',
  'atrasadas',
] as const;
export type FiltroInicio = (typeof FILTROS_INICIO)[number];

export class ListarAdmissoesDto extends PaginacaoDto {
  @IsOptional()
  @IsIn(FILTROS_INICIO)
  filtro?: FiltroInicio;

  @IsOptional()
  @IsIn(STATUS_ADMISSAO)
  status?: StatusAdmissao;
}

// Termo vazio e valido: a busca acha tudo, limitado pelo teto. O termo vai no corpo, nunca na URL.
export class BuscarAdmissoesDto extends PaginacaoDto {
  @Transform(aparado)
  @IsString()
  @MaxLength(120)
  termo!: string;

  @IsOptional()
  @IsIn(STATUS_ADMISSAO)
  status?: StatusAdmissao;
}

export type CriadaDto = {
  id: string;
  token: string;
  linkExpiraEm: string;
};

export type LinkDto = {
  token: string;
  linkExpiraEm: string;
};

export type AdmissaoPainelDto = {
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

export type PessoaDetalheDto = {
  id: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  telefone: string | null;
};

export type DocumentoDetalheDto = {
  id: string;
  tipo: string;
  obrigatorio: boolean;
  status: StatusDocumento;
  mime: string | null;
  tamanho: number | null;
  enviadoEm: string | null;
};

// Indicadores do topo do painel, sobre todas as linhas do escritorio (docs/CONTRATO-INDICADORES.md).
export type IndicadoresAdmissoesDto = {
  abertas: number;
  comecamEm7Dias: number;
  paraConferir: number;
};

// Campos de tempo do inicio (docs/CONTRATO-INDICADORES-TEMPO.md): mediana de 30 dias e links sem abertura.
export type IndicadoresTempoDto = {
  tempoMedianoDias: number | null;
  semAbrirLink: number;
};

export type ResultadoBuscaAdmissoesDto = {
  itens: AdmissaoPainelDto[];
  total: number;
  limitado: boolean;
};

export type AdmissaoDetalheDto = AdmissaoPainelDto & {
  empresaClienteId: string;
  linksGerados: number;
  exportadoEm: string | null;
  pessoa: PessoaDetalheDto;
  documentos: DocumentoDetalheDto[];
};
