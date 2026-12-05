import type {
  AcaoDecisao,
  AusenciaDto,
  ItemCalendario,
  NovoPedido,
  PeriodoSaldo,
  PedidoDto,
  ResumoAusencias,
  SaldoFerias,
} from '../dominio/ausencias';

/** Porta de Ausências: o front fala com o backend só por aqui. */
export abstract class RepositorioAusencias {
  abstract resumo(): Promise<ResumoAusencias>;
  abstract pedidos(situacao: 'PEDIDA' | 'TODAS'): Promise<PedidoDto[]>;
  abstract calendario(de: string, ate: string): Promise<ItemCalendario[]>;
  abstract saldos(limite: number): Promise<SaldoFerias[]>;
  abstract saldoFerias(vinculoId: string): Promise<PeriodoSaldo[]>;
  abstract criarPedido(pedido: NovoPedido): Promise<AusenciaDto>;
  abstract decidir(id: string, acao: AcaoDecisao): Promise<AusenciaDto>;
}
