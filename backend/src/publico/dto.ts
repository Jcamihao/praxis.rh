import { IsString } from 'class-validator';
import type { DadosCandidato } from '../pessoas/pessoas.service';

// ENVIADO e APROVADO viram ENVIADO para o candidato; PENDENTE vira FALTA. Nunca o status interno.
export type SituacaoDocumentoPublica = 'ENVIADO' | 'FALTA' | 'ILEGIVEL';

export type AdmissaoPublicaDto = {
  empresaNome: string;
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
