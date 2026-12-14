import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { EnviadoOuNulo } from '../pessoas/dto';
import type { DadosFolha } from '../pessoas/folha-candidato.repositorio';
import type { DadosCandidato } from '../pessoas/pessoas.service';

// ENVIADO e APROVADO viram ENVIADO para o candidato; PENDENTE vira FALTA. Nunca o status interno.
export type SituacaoDocumentoPublica = 'ENVIADO' | 'FALTA' | 'ILEGIVEL';

// PESSOA_FOLHA: modulo FOLHA ligado no escritorio. So nesse perfil a resposta traz `folha`.
export type PerfilCandidato = 'PESSOA' | 'PESSOA_FOLHA';

export type AdmissaoPublicaDto = {
  empresaNome: string;
  perfil: PerfilCandidato;
  folha?: DadosFolha;
  cargo: string;
  diasAteInicio: number;
  aberta: boolean;
  dados: Partial<DadosCandidato> & { nome: string };
  documentos: {
    tipo: string;
    obrigatorio: boolean;
    situacao: SituacaoDocumentoPublica;
  }[];
};

// Corpo do PUT de dados. Campo a mais e recusado pelo ValidationPipe (whitelist + forbidNonWhitelisted).
// Formato, validade e limites ficam no service (pessoas), que responde 400 ou 422 sem eco do valor.
export class DadosCandidatoDto {
  @IsString()
  cpf!: string;

  @IsString()
  rg!: string;

  @IsString()
  nascimento!: string;

  @IsString()
  endereco!: string;

  @IsString()
  telefone!: string;
}

class BancoFolhaDto {
  @IsString({ message: 'banco invalido' })
  @MaxLength(10, { message: 'banco invalido' })
  banco!: string;

  @IsString({ message: 'agencia invalida' })
  @MaxLength(10, { message: 'agencia invalida' })
  agencia!: string;

  @IsString({ message: 'conta invalida' })
  @MaxLength(20, { message: 'conta invalida' })
  conta!: string;

  @IsString({ message: 'tipo de conta invalido' })
  @MaxLength(20, { message: 'tipo de conta invalido' })
  tipo!: string;
}

class DependenteFolhaDto {
  @IsString({ message: 'dependentes invalidos' })
  @MaxLength(120, { message: 'dependentes invalidos' })
  nome!: string;

  @IsString({ message: 'dependentes invalidos' })
  @MaxLength(20, { message: 'dependentes invalidos' })
  cpf!: string;

  @IsString({ message: 'dependentes invalidos' })
  @MaxLength(10, { message: 'dependentes invalidos' })
  nascimento!: string;

  @IsString({ message: 'dependentes invalidos' })
  @MaxLength(20, { message: 'dependentes invalidos' })
  parentesco!: string;
}

// Corpo do PUT de dados-folha. Campo ausente nao mexe; null limpa. Formato e regra ficam no repositorio/regras.
export class DadosFolhaCandidatoDto {
  @EnviadoOuNulo('pis')
  @IsString({ message: 'pis invalido' })
  @MaxLength(20, { message: 'pis invalido' })
  pis?: string | null;

  @EnviadoOuNulo('banco')
  @IsObject({ message: 'banco invalido' })
  @ValidateNested()
  @Type(() => BancoFolhaDto)
  banco?: BancoFolhaDto | null;

  @EnviadoOuNulo('dependentes')
  @IsArray({ message: 'dependentes invalidos' })
  @ArrayMaxSize(10, { message: 'dependentes invalidos' })
  @ValidateNested({ each: true })
  @Type(() => DependenteFolhaDto)
  dependentes?: DependenteFolhaDto[] | null;

  @EnviadoOuNulo('escolaridade')
  @IsString({ message: 'escolaridade invalida' })
  @MaxLength(40, { message: 'escolaridade invalida' })
  escolaridade?: string | null;
}
