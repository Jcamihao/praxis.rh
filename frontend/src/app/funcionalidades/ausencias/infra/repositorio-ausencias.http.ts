import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioAusencias } from '../aplicacao/repositorio-ausencias';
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

/** Adaptador HTTP do contrato CONTRATO-PEDIDOS-AUSENCIA e CONTRATO-FERIAS. */
@Injectable()
export class RepositorioAusenciasHttp extends RepositorioAusencias {
  private readonly http = inject(HttpClient);

  resumo(): Promise<ResumoAusencias> {
    return firstValueFrom(this.http.get<ResumoAusencias>('/ausencias/resumo'));
  }

  async pedidos(situacao: 'PEDIDA' | 'TODAS'): Promise<PedidoDto[]> {
    const params = new HttpParams().set('situacao', situacao);
    const resposta = await firstValueFrom(
      this.http.get<{ itens: PedidoDto[] }>('/ausencias/pedidos', { params }),
    );
    return resposta.itens;
  }

  async calendario(de: string, ate: string): Promise<ItemCalendario[]> {
    const params = new HttpParams().set('de', de).set('ate', ate);
    const resposta = await firstValueFrom(
      this.http.get<{ itens: ItemCalendario[] }>('/ausencias/calendario', {
        params,
      }),
    );
    return resposta.itens;
  }

  async saldos(limite: number): Promise<SaldoFerias[]> {
    const params = new HttpParams().set('limite', limite);
    const resposta = await firstValueFrom(
      this.http.get<{ itens: SaldoFerias[] }>('/ausencias/saldos', { params }),
    );
    return resposta.itens;
  }

  async saldoFerias(vinculoId: string): Promise<PeriodoSaldo[]> {
    const resposta = await firstValueFrom(
      this.http.get<{ periodos: PeriodoSaldo[] }>(
        `/vinculos/${vinculoId}/saldo-ferias`,
      ),
    );
    return resposta.periodos;
  }

  criarPedido(pedido: NovoPedido): Promise<AusenciaDto> {
    return firstValueFrom(
      this.http.post<AusenciaDto>('/ausencias/pedidos', pedido),
    );
  }

  decidir(id: string, acao: AcaoDecisao): Promise<AusenciaDto> {
    const corpo = acao === 'recusar' ? {} : null;
    return firstValueFrom(
      this.http.post<AusenciaDto>(`/ausencias/${id}/${acao}`, corpo),
    );
  }
}
