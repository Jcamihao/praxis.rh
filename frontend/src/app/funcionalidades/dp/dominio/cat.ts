import { isoParaBrDataHora } from './data-dp';

export const TIPOS_CAT = ['TRABALHO', 'TRAJE', 'DOENCA_OCUPACIONAL'] as const;
export type TipoCat = (typeof TIPOS_CAT)[number];

export type EstadoCatFiltro = 'aberta' | 'enviada';

/** CAT como o DP a devolve. Natureza é dado de saúde. */
export type CatDto = {
  id: string;
  empresaClienteId: string;
  vinculoId: string;
  afastamentoId: string | null;
  ocorridoEm: string;
  tipo: TipoCat;
  natureza: string;
  prazoEnvio: string;
  enviadoEm: string | null;
};

export type ListaCats = {
  itens: CatDto[];
  ilegiveis: number;
};

export type NovaCat = {
  vinculoId: string;
  ocorridoEm: string;
  tipo: TipoCat;
  natureza: string;
  afastamentoId?: string;
};

export const ROTULOS_TIPO_CAT: Record<TipoCat, string> = {
  TRABALHO: 'Trabalho',
  TRAJE: 'Trajeto',
  DOENCA_OCUPACIONAL: 'Doença ocupacional',
};

/** O servidor devolve o relógio de parede como instante UTC (AAAA-MM-DDTHH:mm:ss.sssZ); a tela mostra dd/mm/aaaa hh:mm. */
export function ocorrenciaDaCat(ocorridoEm: string): string {
  return isoParaBrDataHora(ocorridoEm.slice(0, 16));
}

/** Em aberto enquanto não há data de envio; o pill do design diz Em aberto ou Enviada. */
export function rotuloEstadoCat(cat: Pick<CatDto, 'enviadoEm'>): string {
  return cat.enviadoEm === null ? 'Em aberto' : 'Enviada';
}
