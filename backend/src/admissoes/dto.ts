import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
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

// Corpo opcional da conferencia: validade do documento (AAAA-MM-DD). Ausente = nao mexe; null = limpa.
export class ConferirDocumentoDto {
  @ValidateIf(
    (o: ConferirDocumentoDto) =>
      o.validade !== undefined && o.validade !== null,
  )
  @IsString({ message: 'validade invalida' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validade invalida' })
  validade?: string | null;
}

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

  // E-mail do candidato para o link de admissao (mensageria). Texto simples como `telefone`.
  @Transform(aparado)
  @IsOptional()
  @IsEmail({}, { message: 'email invalido' })
  @Length(3, 120)
  email?: string;
}

// Body opcional de POST /admissoes/:id/link: { enviarEmail: true } manda o link por e-mail.
export class EnviarEmailLinkDto {
  @IsOptional()
  @IsBoolean()
  enviarEmail?: boolean;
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

// Resultado aparente do envio de e-mail ao candidato (o estado real da fila fica em /mensagens).
export type EstadoEmailLink = 'ENVIADO' | 'FILA' | 'FALHA' | 'SEM_EMAIL';
export type ResultadoLembreteEmail = EstadoEmailLink | 'JA_ENVIADO_HOJE';

export type CriadaDto = {
  id: string;
  token: string;
  linkExpiraEm: string;
  emailLink: EstadoEmailLink;
};

export type LinkDto = {
  token: string;
  linkExpiraEm: string;
  emailLink?: EstadoEmailLink;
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
  validade: string | null;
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

// Corpo da rota de validade: a chave 'validade' e obrigatoria (ausente = 400). null limpa.
export class DefinirValidadeDto {
  @ValidateIf((o: DefinirValidadeDto) => o.validade !== null)
  @IsString({ message: 'validade invalida' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'validade invalida' })
  validade!: string | null;
}
