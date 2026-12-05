import type { Lembrete } from '../dominio/lembrete';

export type SituacaoListaLembretes = 'ABERTOS' | 'CONCLUIDOS';

export type NovoLembrete = { titulo: string; venceEm: string };

/** Porta dos Lembretes (CONTRATO-LEMBRETES). O front fala com o backend só por aqui. */
export abstract class RepositorioLembretes {
  abstract listar(situacao: SituacaoListaLembretes): Promise<Lembrete[]>;
  abstract criar(novo: NovoLembrete): Promise<Lembrete>;
  abstract concluir(id: string): Promise<Lembrete>;
  abstract reabrir(id: string): Promise<Lembrete>;
  abstract apagar(id: string): Promise<void>;
}
