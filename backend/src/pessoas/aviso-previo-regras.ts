import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { numeroDoDia } from '../comum/datas';
import { diasDoAvisoPrevio } from '../folha/regras/rescisao';
import { anosCompletosDe } from '../folha/meses-folha';

export const TIPOS_AVISO_PREVIO = ['TRABALHADO', 'INDENIZADO'] as const;
export type TipoAvisoPrevio = (typeof TIPOS_AVISO_PREVIO)[number];

export const REDUCOES_AVISO_PREVIO = [
  'NENHUMA',
  'DUAS_HORAS_POR_DIA',
  'SETE_DIAS_CORRIDOS',
] as const;
export type ReducaoAvisoPrevio = (typeof REDUCOES_AVISO_PREVIO)[number];

export type DadosAvisoPrevio = {
  tipo: TipoAvisoPrevio;
  inicio: string;
  fim: string;
  reducao: ReducaoAvisoPrevio;
};

export type DatasDoVinculo = { dataAdmissao: string; dataDesligamento: string };

// Mensagens fixas: nunca ecoam a data digitada.
const MSG_FIM_ANTES = 'fim do aviso anterior ao inicio';
const MSG_INICIO_ANTES_ADMISSAO = 'inicio do aviso anterior a admissao';
const MSG_REDUCAO = 'reducao so vale no aviso trabalhado';
const MSG_LIMITE = 'aviso previo acima do limite legal';

// Duracao em dias corridos, inclusive. Limite: 30 dias + 3 por ano completo de casa, maximo 90
// (a mesma funcao do calculo da rescisao, Lei 12.506/2011). Regra legal a validar com o contador.
export function exigirAvisoCoerente(
  aviso: DadosAvisoPrevio,
  vinculo: DatasDoVinculo,
): void {
  if (aviso.fim < aviso.inicio) throw new BadRequestException(MSG_FIM_ANTES);
  if (aviso.inicio < vinculo.dataAdmissao) {
    throw new BadRequestException(MSG_INICIO_ANTES_ADMISSAO);
  }
  if (aviso.tipo === 'INDENIZADO' && aviso.reducao !== 'NENHUMA') {
    throw new BadRequestException(MSG_REDUCAO);
  }
  const duracao = numeroDoDia(aviso.fim) - numeroDoDia(aviso.inicio) + 1;
  const anos = anosCompletosDe(vinculo.dataAdmissao, vinculo.dataDesligamento);
  if (duracao > diasDoAvisoPrevio(anos)) {
    throw new UnprocessableEntityException(MSG_LIMITE);
  }
}
