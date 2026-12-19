import { Transform, Type } from 'class-transformer';
import { ehDiaCivil } from './regras';
import { SITUACOES_PAINEL, type SituacaoPainel } from './painel-regras';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  REDUCOES_AVISO_PREVIO,
  TIPOS_AVISO_PREVIO,
  type ReducaoAvisoPrevio,
  type TipoAvisoPrevio,
} from './aviso-previo-regras';

// Espacos nas pontas saem antes de validar: nome so com espacos vira vazio e e recusado.
const aparado = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const DATA_FORMATO = /^\d{4}-\d{2}-\d{2}$/;

// Campo opcional: so e validado quando veio no corpo (null vem e e recusado pelo tipo).
const Enviado = (campo: string) =>
  ValidateIf((o: Record<string, unknown>) => o[campo] !== undefined);

// PATCH de dados da pessoa: null explicito limpa o campo (passa sem validar e chega cru ao service);
// texto valida como antes; ausente nao mexe. Nome nunca usa isto: obrigatorio, null e recusado.
export const EnviadoOuNulo = (campo: string) =>
  ValidateIf(
    (o: Record<string, unknown>) => o[campo] !== undefined && o[campo] !== null,
  );

export class CriarPessoaDto {
  @Transform(aparado)
  @IsString()
  @Length(1, 120)
  nome!: string;
}

// Termo vazio e valido: devolve as pessoas mais recentes. O termo vai no corpo, nunca na URL.
export class BuscarPessoaDto {
  @Transform(aparado)
  @IsString()
  @MaxLength(120)
  termo!: string;
}

export const SITUACOES_PESSOA = ['ATIVO', 'DESLIGADO', 'TODOS'] as const;
export type SituacaoPessoa = (typeof SITUACOES_PESSOA)[number];

// GET /pessoas/:id/panorama: unica opcao e o mes do bloco de ponto (o resto e sempre "agora").
// Mesmo formato aceito pelo GET /ponto/:vinculoId.
export class PanoramaQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'mes invalido' })
  mes?: string;
}

// Painel de pessoas: filtros opcionais. Busca vai na query (texto curto, sem dado sensivel na URL de log: sem corpo).
export class PainelPessoasDto {
  @IsOptional()
  @IsIn(SITUACOES_PAINEL, { message: 'situacao invalida' })
  situacao?: SituacaoPainel;

  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'busca invalida' })
  @MaxLength(120, { message: 'busca invalida' })
  busca?: string;

  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;
}

// Pagina vem como texto na query: converte para numero antes de validar (so digitos).
export const numeroDaQuery = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

export class ListarPessoasDto {
  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'busca invalida' })
  @MaxLength(120, { message: 'busca invalida' })
  busca?: string;

  @IsOptional()
  @IsIn(SITUACOES_PESSOA, { message: 'situacao invalida' })
  situacao?: SituacaoPessoa;

  @IsOptional()
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId?: string;

  @IsOptional()
  @Transform(numeroDaQuery)
  @IsInt({ message: 'pagina invalida' })
  @Min(1, { message: 'pagina invalida' })
  pagina?: number;
}

// Pelo menos um campo: a checagem e do service (corpo vazio = 400). Campo a mais e recusado pelo pipe.
export class AtualizarPessoaDto {
  @Enviado('nome')
  @Transform(aparado)
  @IsString({ message: 'nome invalido' })
  nome?: string;

  @EnviadoOuNulo('cpf')
  @Transform(aparado)
  @IsString({ message: 'cpf invalido' })
  cpf?: string | null;

  @EnviadoOuNulo('rg')
  @Transform(aparado)
  @IsString({ message: 'rg invalido' })
  rg?: string | null;

  @EnviadoOuNulo('nascimento')
  @Transform(aparado)
  @IsString({ message: 'nascimento invalido' })
  nascimento?: string | null;

  @EnviadoOuNulo('endereco')
  @Transform(aparado)
  @IsString({ message: 'endereco invalido' })
  endereco?: string | null;

  @EnviadoOuNulo('telefone')
  @Transform(aparado)
  @IsString({ message: 'telefone invalido' })
  telefone?: string | null;
}

export class CriarVinculoDto {
  @IsUUID('all', { message: 'empresaClienteId invalido' })
  empresaClienteId!: string;

  @Transform(aparado)
  @IsString({ message: 'cargo invalido' })
  cargo!: string;

  @IsString({ message: 'dataAdmissao invalido' })
  @Matches(DATA_FORMATO, { message: 'dataAdmissao invalido' })
  dataAdmissao!: string;

  @IsOptional()
  @IsUUID('all', { message: 'admissaoId invalido' })
  admissaoId?: string;

  // area: texto (1 a 60, validado no service). gestorVinculoId: outro vinculo da mesma empresa.
  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'area invalida' })
  area?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'gestorVinculoId invalido' })
  gestorVinculoId?: string | null;
}

// Leitura na data (GET na-data): data AAAA-MM-DD obrigatoria; validade de calendario no service.
// Calendario real: 2026-02-30 e recusado aqui, antes do service.
const DIA_CIVIL_REAL = ValidateBy({
  name: 'diaCivilReal',
  validator: {
    validate: (valor: unknown) => ehDiaCivil(valor),
    defaultMessage: () => 'data invalido',
  },
});

export class NaDataVinculoDto {
  @IsString({ message: 'data invalido' })
  @Matches(DATA_FORMATO, { message: 'data invalido' })
  @DIA_CIVIL_REAL
  data!: string;
}

// Aviso previo do desligamento (item 8a): tipo, periodo e reducao. So vale junto de dataDesligamento.
export class AvisoPrevioEntradaDto {
  @IsIn(TIPOS_AVISO_PREVIO, { message: 'tipo do aviso invalido' })
  tipo!: TipoAvisoPrevio;

  @IsString({ message: 'inicio do aviso invalido' })
  @Matches(DATA_FORMATO, { message: 'inicio do aviso invalido' })
  inicio!: string;

  @IsString({ message: 'fim do aviso invalido' })
  @Matches(DATA_FORMATO, { message: 'fim do aviso invalido' })
  fim!: string;

  @IsOptional()
  @IsIn(REDUCOES_AVISO_PREVIO, { message: 'reducao do aviso invalida' })
  reducao?: ReducaoAvisoPrevio;
}

// cargo e dataDesligamento. dataDesligamento null = reativar (desfaz o desligamento). Ausente = nao mexe.
// vigenteDesde (AAAA-MM-DD): vigencia da alteracao de cargo, area ou gestor. Ausente = hoje (Sao Paulo).
export class AtualizarVinculoDto {
  @Enviado('cargo')
  @Transform(aparado)
  @IsString({ message: 'cargo invalido' })
  cargo?: string;

  @ValidateIf(
    (o: AtualizarVinculoDto) =>
      o.dataDesligamento !== undefined && o.dataDesligamento !== null,
  )
  @IsString({ message: 'dataDesligamento invalido' })
  @Matches(DATA_FORMATO, { message: 'dataDesligamento invalido' })
  dataDesligamento?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => AvisoPrevioEntradaDto)
  avisoPrevio?: AvisoPrevioEntradaDto;

  // Justa causa (item 9): so vale dentro da janela de estabilidade e com motivo (10 a 500, validado no service).
  @IsOptional()
  @IsBoolean({ message: 'justaCausa invalida' })
  justaCausa?: boolean;

  @IsOptional()
  @IsString({ message: 'motivoJustaCausa invalido' })
  motivoJustaCausa?: string;

  // area null limpa; gestorVinculoId null tira o gestor. Ausente = nao mexe.
  @IsOptional()
  @Transform(aparado)
  @IsString({ message: 'area invalida' })
  area?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'gestorVinculoId invalido' })
  gestorVinculoId?: string | null;

  @Enviado('vigenteDesde')
  @IsString({ message: 'vigenteDesde invalido' })
  @Matches(DATA_FORMATO, { message: 'vigenteDesde invalido' })
  vigenteDesde?: string;
}

// Documentos que vencem: dias inteiro de 1 a 365 (texto da query vira numero antes de validar). Ausente = padrao do service.
export class VencendoDto {
  @IsOptional()
  @Transform(numeroDaQuery)
  @IsInt({ message: 'dias invalido' })
  @Min(1, { message: 'dias invalido' })
  @Max(365, { message: 'dias invalido' })
  dias?: number;
}
